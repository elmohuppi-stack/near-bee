#!/usr/bin/env bash
#
# Repère — Gebietsausschnitt aus einem Länderarchiv.
#
#   scripts/extract-region.sh valmeinier
#
# Schneidet mit `osmium extract` die BBOX des Gebiets aus dem Archiv, das
# `import-country.sh` erzeugt hat, und exportiert sie nach GeoJSON-Seq. Aus 336
# 102 Landesobjekten werden so einige Tausend im gebrauchten Ausschnitt.
#
# BBOX und Land kommen aus der Gebietskonfiguration in pipeline/regions/ —
# die Skripte kennen keine Koordinaten.
set -euo pipefail

REGION_ARG="${1:?Gebiet fehlt. Beispiel: scripts/extract-region.sh valmeinier}"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

command -v osmium >/dev/null || {
  echo "osmium fehlt. Installation: brew install osmium-tool" >&2
  exit 127
}

# Gebietsdaten laden (setzt REGION_ID, OSM_COUNTRY, BBOX_OSMIUM …)
eval "$(pnpm exec tsx pipeline/probes/region-info.ts "$REGION_ARG")"

ARCHIVE="data/osm/${OSM_COUNTRY}-poi.osm.pbf"
OUT_DIR="data/osm/regions"
CUT="$OUT_DIR/${REGION_ID}.osm.pbf"
GEOJSON="$OUT_DIR/${REGION_ID}.geojsonseq"

if [ ! -f "$ARCHIVE" ]; then
  echo "Archiv fehlt: $ARCHIVE" >&2
  echo "Zuerst holen:  scripts/import-country.sh $OSM_COUNTRY" >&2
  exit 1
fi

mkdir -p "$OUT_DIR"

echo "▪ $REGION_LABEL ($REGION_ID) aus $OSM_COUNTRY"
echo "  BBOX $BBOX_OSMIUM"

echo "▪ Ausschneiden"
osmium extract --overwrite --bbox "$BBOX_OSMIUM" --strategy=smart "$ARCHIVE" -o "$CUT"

echo "▪ Nach GeoJSON exportieren"
# --add-unique-id sorgt dafür, dass Typ und ID im GeoJSON landen; ohne das
# fehlt die stabile Objekt-Identität, aus der die POI-ID gebildet wird.
osmium export --overwrite "$CUT" \
  --add-unique-id=type_id \
  --output-format=geojsonseq --output "$GEOJSON"

cut_bytes="$(wc -c <"$CUT" | tr -d ' ')"
geojson_bytes="$(wc -c <"$GEOJSON" | tr -d ' ')"
objects="$(wc -l <"$GEOJSON" | tr -d ' ')"

printf '\n✓ %s\n' "$REGION_ID"
printf '  Ausschnitt %6.1f MB\n' "$(echo "$cut_bytes" | awk '{print $1/1048576}')"
printf '  GeoJSON    %6.1f MB · %s Objekte mit Tags\n' \
  "$(echo "$geojson_bytes" | awk '{print $1/1048576}')" "$objects"
printf '  %s\n' "$GEOJSON"
printf '\n  Weiter:  pnpm pipeline --region=%s --source=osmium\n\n' "$REGION_ID"
