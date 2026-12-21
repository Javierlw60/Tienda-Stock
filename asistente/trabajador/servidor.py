# Trabajador local del asistente. Escucha solo en este equipo.
# Una inferencia a la vez. No registra fotos, cuerpos ni secretos.
import json
import os
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import torch

HOST = "127.0.0.1"
PUERTO = int(os.environ["ASISTENTE_PUERTO"])
SECRETO = os.environ["ASISTENTE_SECRETO"].encode()
MAXIMO = 8_388_608
DEMORA_MS = int(os.environ.get("ASISTENTE_DEMORA_MS", "0") or "0")
motor = None
ocupado_prueba = False


class Servicio(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, formato, *args):
        return

    def responder(self, codigo, cuerpo, mime="application/json; charset=utf-8"):
        datos = cuerpo if isinstance(cuerpo, bytes) else json.dumps(cuerpo, ensure_ascii=False).encode("utf-8")
        self.send_response(codigo)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(datos)))
        self.end_headers()
        self.wfile.write(datos)

    def origen_local(self):
        return self.headers.get("Host", "").split(":")[0] == HOST

    def estado_actual(self):
        if motor is None:
            return "inicializando"
        if ocupado_prueba or motor.lock.locked():
            return "ocupado"
        return "disponible"

    def do_GET(self):
        if not self.origen_local() or self.path != "/estado":
            self.responder(404, {"estado": "no_disponible", "listo": False})
            return
        estado = self.estado_actual()
        self.responder(
            200,
            {
                "estado": estado,
                "listo": estado == "disponible",
                "version": getattr(motor, "version", None),
                "ocupado": estado == "ocupado",
            },
        )

    def do_POST(self):
        if not self.origen_local():
            self.responder(403, {"estado": "no_disponible", "sugerencias": []})
            return
        if self.headers.get("X-Asistente-Secreto", "").encode() != SECRETO:
            self.responder(401, {"estado": "no_disponible", "sugerencias": []})
            return
        if self.path != "/sugerir":
            self.responder(404, {"estado": "no_disponible", "sugerencias": []})
            return
        largo = int(self.headers.get("Content-Length", "0") or "0")
        if largo < 1 or largo > MAXIMO:
            self.responder(200, {"version": motor.version, "estado": "foto_invalida", "sugerencias": []})
            return
        partes = []
        leido = 0
        while leido < largo:
            bloque = self.rfile.read(min(65536, largo - leido))
            if not bloque:
                break
            partes.append(bloque)
            leido += len(bloque)
            if leido > MAXIMO:
                self.responder(200, {"version": motor.version, "estado": "foto_invalida", "sugerencias": []})
                return
        foto = b"".join(partes)
        global ocupado_prueba
        if DEMORA_MS > 0:
            if ocupado_prueba or motor.lock.locked():
                self.responder(200, {"version": motor.version, "estado": "ocupado", "sugerencias": []})
                return
            ocupado_prueba = True
            try:
                time.sleep(DEMORA_MS / 1000)
            finally:
                ocupado_prueba = False
        resultado = motor.sugerir(foto, 1500)
        if self.headers.get("X-Asistente-Medicion") != "1":
            resultado.pop("metricas", None)
        self.responder(200, resultado)


def imagen_neutra():
    import io

    from PIL import Image

    imagen = Image.new("RGB", (224, 224), (240, 240, 240))
    salida = io.BytesIO()
    imagen.save(salida, format="JPEG", quality=90)
    return salida.getvalue()


if __name__ == "__main__":
    torch.set_num_threads(4)
    from motor import Asistente

    print("asistente-inicializando", flush=True)
    motor = Asistente()
    inicio = time.perf_counter()
    calentado = motor.sugerir(imagen_neutra(), 10000)
    if calentado.get("estado") != "ok":
        raise SystemExit("el calentamiento no quedó disponible")
    print("asistente-calentado", round((time.perf_counter() - inicio) * 1000), flush=True)
    servidor = ThreadingHTTPServer((HOST, PUERTO), Servicio)
    print("asistente-listo", flush=True)
    servidor.serve_forever()
