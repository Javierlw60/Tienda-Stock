#!/usr/bin/env python3
"""Prepara las fotos reales para evaluación: decodifica a RGBA crudo.

Genera:
  tests/fotos/raw/<nombre>.raw   (RGBA, lado mayor <= 512)
  tests/fotos/manifest.json      (grupos de verdad, procedencia)

La decodificación se hace con PIL para no agregar dependencias al motor.
Los .raw NO se suben a Git (ver .gitignore); se regeneran con este script.
"""
import json
import os
from PIL import Image

BASE = os.path.dirname(os.path.abspath(__file__))
FOTOS = os.path.join(BASE, "fotos")
RAW = os.path.join(FOTOS, "raw")
os.makedirs(RAW, exist_ok=True)

# Verdad de terreno: grupos = misma prenda física.
# Procedencia documentada en tests/fotos/PRESENCIA.md
GRUPOS = {
    "05-sujetador-completo.jpg": "sujetador-negro",
    "06-sujetador-detalle.jpg": "sujetador-negro",
    "07-jeans-vista1.jpg": "jeans-tommy",
    "08-jeans-vista2.jpg": "jeans-tommy",
    "09-remera-producto.jpg": "remera-freeknowledge",
    "10-poncho.jpg": "poncho-sanmartin",
    "11-refajo.jpg": "refajo-1900",
    "12-campera-negra.jpg": "campera-negra",
    # Posibles incorporaciones (descarga diferida):
    "01-buzo-frente.jpg": "buzo-andino",
    "02-buzo-dorso.jpg": "buzo-andino",
    "03-camiseta-frente.jpg": "camiseta-andino",
    "04-camiseta-dorso.jpg": "camiseta-andino",
}

manifest = []
for nombre, grupo in sorted(GRUPOS.items()):
    ruta = os.path.join(FOTOS, nombre)
    if not os.path.exists(ruta):
        continue
    try:
        im = Image.open(ruta)
        im.load()
        if im.mode != "RGBA":
            im = im.convert("RGBA")
    except Exception as e:
        print(f"SALTADA {nombre}: imagen inválida ({e})")
        continue

    lado = 512
    escala = min(1.0, lado / max(im.size))
    if escala < 1.0:
        im = im.resize((max(1, int(im.width * escala)), max(1, int(im.height * escala))),
                       Image.BILINEAR)

    raw_path = os.path.join(RAW, nombre.rsplit(".", 1)[0] + ".raw")
    with open(raw_path, "wb") as f:
        f.write(im.tobytes())

    manifest.append({
        "nombre": nombre,
        "grupo": grupo,
        "raw": os.path.relpath(raw_path, BASE).replace(os.sep, "/"),
        "width": im.width,
        "height": im.height,
    })
    print(f"OK {nombre} -> {im.width}x{im.height} grupo={grupo}")

with open(os.path.join(FOTOS, "manifest.json"), "w", encoding="utf-8") as f:
    json.dump(manifest, f, indent=2, ensure_ascii=False)

print(f"\n{len(manifest)} fotos preparadas. Manifest: tests/fotos/manifest.json")
