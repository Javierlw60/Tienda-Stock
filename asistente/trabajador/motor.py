# Motor local del asistente. Reutiliza el contrato de la Fase 2A.13.
# No abre la base comercial, no guarda fotos y no descarga pesos.
import hashlib
import io
import json
import os
import sys
import threading
import time
from pathlib import Path

os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1")

RAIZ = Path(os.environ["ASISTENTE_RAIZ"])
PESOS = Path(os.environ["ASISTENTE_PESOS"])
LIBS = Path(os.environ["ASISTENTE_LIBS"])
sys.path.insert(0, str(LIBS))

import numpy as np
import torch
import timm
from PIL import Image, ImageOps
from safetensors.torch import load_file


def sha(archivo: Path) -> str:
    with archivo.open("rb") as lector:
        return hashlib.file_digest(lector, "sha256").hexdigest()


class Asistente:
    def __init__(self):
        self.lock = threading.Lock()
        indice = json.loads((RAIZ / "indice.json").read_text(encoding="utf-8"))
        catalogo = RAIZ / "catalogo-1.0.0.json"
        vectores = RAIZ / "conceptos.npy"
        esperados = {
            "catalogo": (catalogo, indice["catalogo"]),
            "vectores": (vectores, indice["vectores"]),
            "pesos": (PESOS, indice["pesos"]),
        }
        for clave, (archivo, resumen) in esperados.items():
            if not archivo.is_file() or sha(archivo) != resumen:
                raise ValueError(clave)
        datos = json.loads(catalogo.read_text(encoding="utf-8"))
        if datos.get("version") != "1.0.0":
            raise ValueError("version")
        self.version = datos["version"]
        self.items = [
            dict(
                id=fila["id"],
                variante=None if variante is fila else variante["id"],
                nombre=variante["nombre"],
                categoria=fila["categoria"],
                subcategoria=fila["subcategoria"],
            )
            for fila in datos["tipos"]
            for variante in [fila] + fila["variantes"]
        ]
        self.mat = torch.from_numpy(np.load(vectores, allow_pickle=False))
        ids = [item["variante"] or item["id"] for item in self.items]
        if ids != indice["ids"] or self.mat.shape != (len(self.items), 768):
            raise ValueError("indice")
        if len(datos["tipos"]) != 61 or len(self.items) != 65:
            raise ValueError("catalogo")
        self.net = timm.create_model(
            "vit_base_patch16_siglip_224",
            pretrained=False,
            num_classes=0,
            global_pool="map",
        ).eval()
        estado = load_file(str(PESOS))
        self.net.load_state_dict(
            {clave[13:]: valor for clave, valor in estado.items() if clave.startswith("visual.trunk.")},
            strict=True,
            assign=True,
        )

    @torch.inference_mode()
    def sugerir(self, foto: bytes, limite_ms: int = 1500):
        inicio = time.perf_counter()
        metricas = {"imagen_ms": 0.0, "inferencia_ms": 0.0}

        def fin(estado, items=None):
            return {
                "version": self.version,
                "estado": estado,
                "sugerencias": items or [],
                "metricas": metricas,
            }

        if not self.lock.acquire(False):
            return fin("ocupado")
        try:
            if not isinstance(foto, bytes) or not 0 < len(foto) <= 8_388_608:
                return fin("foto_invalida")
            imagen_inicio = time.perf_counter()
            try:
                with Image.open(io.BytesIO(foto), formats=["JPEG", "PNG", "WEBP"]) as imagen:
                    if imagen.width * imagen.height > 20_000_000 or getattr(imagen, "n_frames", 1) != 1:
                        return fin("foto_invalida")
                    imagen = ImageOps.exif_transpose(imagen)
                    if "A" in imagen.getbands() or "transparency" in imagen.info:
                        rgba = imagen.convert("RGBA")
                        imagen = Image.new("RGB", imagen.size, "white")
                        imagen.paste(rgba, mask=rgba.getchannel("A"))
                    preparada = imagen.convert("RGB").resize((224, 224), Image.Resampling.BICUBIC)
            except Exception:
                return fin("foto_invalida")
            metricas["imagen_ms"] = (time.perf_counter() - imagen_inicio) * 1000
            inferencia_inicio = time.perf_counter()
            tensor = torch.from_numpy(np.array(preparada)).permute(2, 0, 1).float() / 255
            vector = self.net(((tensor - 0.5) / 0.5)[None])[0]
            puntajes = self.mat @ torch.nn.functional.normalize(vector, dim=0)
            if not torch.isfinite(puntajes).all():
                return fin("no_disponible")
            resultado = []
            vistos = set()
            for indice in puntajes.argsort(descending=True).tolist():
                item = self.items[indice]
                if item["id"] not in vistos:
                    resultado.append(
                        {
                            "id": item["id"],
                            "variante": item["variante"],
                            "nombre": item["nombre"],
                            "categoria": item["categoria"],
                            "subcategoria": item["subcategoria"],
                        }
                    )
                    vistos.add(item["id"])
                if len(resultado) == 3:
                    break
            metricas["inferencia_ms"] = (time.perf_counter() - inferencia_inicio) * 1000
            if (time.perf_counter() - inicio) * 1000 >= limite_ms:
                return fin("tiempo_agotado")
            return fin("ok", resultado)
        except Exception:
            return fin("no_disponible")
        finally:
            self.lock.release()
