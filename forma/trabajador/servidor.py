# Trabajador local de Forma. Reutiliza el cargador ya probado de BiRefNet Lite.
# Escucha solo en este equipo, no publica archivos y no se puede apagar por la red.
import hashlib
import io
import os
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOST = "127.0.0.1"
PUERTO = int(os.environ["FORMA_PUERTO"])
SECRETO = os.environ["FORMA_SECRETO"].encode()
RAIZ = os.environ["FORMA_RAIZ"]
EXTRA = os.environ.get("FORMA_EXTRA", RAIZ)
LADO = 1024
MAXIMO = 24_000_000
ESPERA = 120
CUPO = 6
modelo = None
candado = threading.Lock()
cupo = threading.BoundedSemaphore(CUPO)


def cargar():
    global modelo
    os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1")
    sys.path[:0] = [
        os.path.join(EXTRA, "seg-libs"),
        os.path.join(EXTRA, "marqo-libs"),
        os.path.join(RAIZ, "seg-libs"),
        RAIZ,
    ]
    carpeta = os.path.join(RAIZ, "seg105")
    esperados = {
        "model.safetensors": "4417d89795250e698c3cb0ae8df15743810065f646f48a694fdfa7ca052d0815",
        "birefnet.py": "af8568b5be406bf4d2a68a7ed6d72e40f73b37a1fb6fc9ebd71b5b3cbcd069c9",
        "BiRefNet_config.py": "e7b8c2a74f6cea6a59553d517f71d47f2c1d90e670a13416af17c25fe2f3dc52",
    }
    for nombre, resumen in esperados.items():
        with open(os.path.join(carpeta, nombre), "rb") as archivo:
            if hashlib.file_digest(archivo, "sha256").hexdigest() != resumen:
                raise SystemExit("el modelo local no coincide con el respaldo")
    import torch
    from safetensors.torch import load_model
    from torchvision import transforms

    torch.set_num_threads(4)
    codigo = open(os.path.join(carpeta, "birefnet.py"), encoding="utf-8").read()
    codigo = codigo.replace("from kornia.filters import laplacian", "").replace(
        "features.append(laplacian",
        "from kornia.filters import laplacian\n            features.append(laplacian",
    )
    espacio = {"__name__": "seg105.birefnet", "__package__": "seg105"}
    exec(compile(codigo, os.path.join(carpeta, "birefnet.py"), "exec"), espacio)
    red = espacio["BiRefNet"](bb_pretrained=False)
    load_model(red, os.path.join(carpeta, "model.safetensors"), strict=True)
    preparacion = transforms.Compose(
        [
            transforms.Resize((LADO, LADO)),
            transforms.ToTensor(),
            transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
        ]
    )
    modelo = (red.float().eval(), preparacion, torch)


def segmentar(datos: bytes) -> bytes:
    from PIL import Image

    with Image.open(io.BytesIO(datos)) as imagen:
        if imagen.width * imagen.height > 20_000_000 or imagen.format not in ("JPEG", "PNG", "WEBP"):
            raise ValueError("imagen")
        rgb = imagen.convert("RGB")
    red, preparacion, torch = modelo
    with torch.inference_mode():
        opacidad = red(preparacion(rgb).unsqueeze(0))[-1].sigmoid().squeeze()
        cuerpo = (opacidad * 255).round().byte().numpy().tobytes()
    if len(cuerpo) != LADO * LADO:
        raise RuntimeError("mascara")
    return cuerpo


class Servicio(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, formato, *args):
        return

    def responder(self, codigo, cuerpo=b"", mime="text/plain; charset=utf-8", reintento=None):
        self.send_response(codigo)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(cuerpo)))
        if reintento:
            self.send_header("Retry-After", str(reintento))
        self.end_headers()
        self.wfile.write(cuerpo)

    def do_GET(self):
        if self.path != "/estado":
            self.responder(404, b"no encontrado")
            return
        self.responder(200, b'{"listo":true}', "application/json")

    def do_POST(self):
        if self.headers.get("Host", "").split(":")[0] != HOST:
            self.responder(403, b"origen no admitido")
            return
        if self.headers.get("X-Forma-Secreto", "").encode() != SECRETO:
            self.responder(401, b"no autorizado")
            return
        if self.path != "/segmentar":
            self.responder(404, b"no encontrado")
            return
        largo = int(self.headers.get("Content-Length", "0") or "0")
        if largo < 1 or largo > MAXIMO:
            self.responder(413, b"tamano no admitido")
            return
        if not cupo.acquire(blocking=False):
            self.responder(429, b"procesador ocupado", reintento=8)
            return
        try:
            if not candado.acquire(timeout=ESPERA):
                self.responder(429, b"espera agotada", reintento=8)
                return
            try:
                cuerpo = segmentar(self.rfile.read(largo))
                self.responder(200, cuerpo, "application/octet-stream")
            except ValueError:
                self.responder(400, b"imagen no admitida")
            except Exception:
                self.responder(500, b"no se pudo segmentar")
            finally:
                candado.release()
        finally:
            cupo.release()


if __name__ == "__main__":
    cargar()
    print("forma-listo", flush=True)
    ThreadingHTTPServer((HOST, PUERTO), Servicio).serve_forever()
