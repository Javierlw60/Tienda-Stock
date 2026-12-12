#!/bin/bash
# Re-descarga el dataset de evaluación desde Wikimedia Commons.
# Procedencia y licencias: PRESENCIA.md (en este mismo directorio).
# Usa Special:FilePath (commons.wikimedia.org) porque la ruta directa a
# upload.wikimedia.org suele responder HTTP 429 desde IPs de nube.
# Uso: bash descargar.sh   (desde este directorio)
UA="TiendaStockEval/1.0 (educational evaluation)"
FILES=(
  "05-sujetador-completo.jpg|Seamless black T-shirt bra.jpg"
  "06-sujetador-detalle.jpg|Seamless black T-shirt bra, close-up.jpg"
  "07-jeans-vista1.jpg|Blauwe jeans, merk Tommy Hilfiger, maat 3334, objectnr 86975-2(1).JPG"
  "08-jeans-vista2.jpg|Blauwe jeans, merk Tommy Hilfiger, maat 3334, objectnr 86975-2(2).JPG"
  "09-remera-producto.jpg|Free knowledge t-shirt product photo.jpg"
  "10-poncho.jpg|Réplica Poncho de San Martín (M.H.F.S.C).JPG"
  "11-refajo.jpg|Refaixo ou zagal, prenda interior feminina de abrigo, 1900 ca.jpg"
  "12-campera-negra.jpg|A Black Rabbit fur jacket.jpg"
  "01-buzo-frente.jpg|Buzo Andino.JPG"
  "02-buzo-dorso.jpg|Buzo Andino reves.JPG"
  "03-camiseta-frente.jpg|Camiseta Andino.JPG"
  "04-camiseta-dorso.jpg|Camiseta Andino reves.JPG"
)
for entrada in "${FILES[@]}"; do
  n="${entrada%%|*}"
  archivo="${entrada#*|}"
  [ -s "$n" ] && { echo "ya existe: $n"; continue; }
  # codificar la ruta completa para la URL (espacios, comas, acentos)
  url_name=$(python3 -c "import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1]))" "$archivo")
  curl -sL --compressed -A "$UA" \
    "https://commons.wikimedia.org/wiki/Special:FilePath/${url_name}?width=960" \
    -o "$n"
  sz=$(stat -c %s "$n" 2>/dev/null || echo 0)
  if [ "$sz" -lt 5000 ]; then rm -f "$n"; echo "FALLA $n (rate-limit? reintentar luego)"; else echo "OK $n ($sz bytes)"; fi
  sleep 3
done
echo "Listo. Ahora: python3 ../preparar_fotos.py"
