#!/bin/bash
# Re-descarga el dataset de evaluación desde Wikimedia Commons.
# Procedencia y licencias: PRESENCIA.md (en este mismo directorio).
# Uso: bash descargar.sh   (desde este directorio)
UA="TiendaStockEval/1.0 (educational evaluation)"
BASE_URL="https://upload.wikimedia.org/wikipedia/commons"
declare -A F=(
  ["05-sujetador-completo.jpg"]="thumb/4/4e/Seamless_black_T-shirt_bra.jpg/960px-Seamless_black_T-shirt_bra.jpg"
  ["06-sujetador-detalle.jpg"]="thumb/a/ad/Seamless_black_T-shirt_bra%2C_close-up.jpg/960px-Seamless_black_T-shirt_bra%2C_close-up.jpg"
  ["07-jeans-vista1.jpg"]="thumb/3/30/Blauwe_jeans%2C_merk_Tommy_Hilfiger%2C_maat_3334%2C_objectnr_86975-2%281%29.JPG/960px-Blauwe_jeans%2C_merk_Tommy_Hilfiger%2C_maat_3334%2C_objectnr_86975-2%281%29.JPG"
  ["08-jeans-vista2.jpg"]="thumb/4/45/Blauwe_jeans%2C_merk_Tommy_Hilfiger%2C_maat_3334%2C_objectnr_86975-2%282%29.JPG/960px-Blauwe_jeans%2C_merk_Tommy_Hilfiger%2C_maat_3334%2C_objectnr_86975-2%282%29.JPG"
  ["09-remera-producto.jpg"]="thumb/2/2c/Free_knowledge_t-shirt_product_photo.jpg/960px-Free_knowledge_t-shirt_product_photo.jpg"
  ["10-poncho.jpg"]="thumb/5/54/R%C3%A9plica_Poncho_de_San_Mart%C3%ADn_%28M.H.F.S.C%29.JPG/960px-R%C3%A9plica_Poncho_de_San_Mart%C3%ADn_%28M.H.F.S.C%29.JPG"
  ["11-refajo.jpg"]="thumb/1/1d/Refaixo_ou_zagal%2C_prenda_interior_feminina_de_abrigo%2C_1900_ca.jpg/960px-Refaixo_ou_zagal%2C_prenda_interior_feminina_de_abrigo%2C_1900_ca.jpg"
  ["12-campera-negra.jpg"]="thumb/2/2c/A_Black_Rabbit_fur_jacket.jpg/960px-A_Black_Rabbit_fur_jacket.jpg"
  ["01-buzo-frente.jpg"]="7/72/Buzo_Andino.JPG"
  ["02-buzo-dorso.jpg"]="b/bb/Buzo_Andino_reves.JPG"
  ["03-camiseta-frente.jpg"]="b/be/Camiseta_Andino.JPG"
  ["04-camiseta-dorso.jpg"]="d/d8/Camiseta_Andino_reves.JPG"
)
for n in "${!F[@]}"; do
  [ -s "$n" ] && { echo "ya existe: $n"; continue; }
  curl -sL -A "$UA" "$BASE_URL/${F[$n]}" -o "$n"
  sz=$(stat -c %s "$n" 2>/dev/null || echo 0)
  if [ "$sz" -lt 5000 ]; then rm -f "$n"; echo "FALLA $n (rate-limit? reintentar luego)"; else echo "OK $n ($sz bytes)"; fi
  sleep 3
done
echo "Listo. Ahora: python3 ../preparar_fotos.py"
