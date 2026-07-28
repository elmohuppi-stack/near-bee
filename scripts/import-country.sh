#!/usr/bin/env bash
#
# Repère — Länderimport aus einem Geofabrik-Auszug.
#
#   scripts/import-country.sh austria [europe]
#
# Ablauf: herunterladen → Prüfsumme → auf unsere Tags filtern → Rohdatei löschen.
#
# Ergebnis ist das **Länderarchiv** — klein (Österreich: 23 MB) und dauerhaft
# nutzbar. Der Ausschnitt für ein Gebiet kommt aus `extract-region.sh`.
#
# Bewusst KEIN GeoJSON-Export für ganze Länder: Österreich ergab 336 102 Objekte
# und 160 MB, weil `natural=peak,spring`, `leisure=playground` und
# `amenity=toilets,fuel` im Alpenraum zehntausendfach treffen. Auf Europa
# hochgerechnet wären das zweistellige Millionen. Exportiert wird deshalb erst
# der Gebietsausschnitt.
#
# Die Rohdatei wird sofort nach dem Filtern gelöscht. Damit braucht es nie Platz
# für alle Länder gleichzeitig, nur für das größte einzeln — Spitzenbedarf ~5 GB
# statt ~12 GB (docs/PLAN.md 6.2).
set -euo pipefail

COUNTRY="${1:?Land fehlt. Beispiel: scripts/import-country.sh austria}"
REGION="${2:-europe}"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RAW_DIR="${OSM_RAW_DIR:-${TMPDIR:-/tmp}}"
OUT_DIR="$ROOT/data/osm"
STATUS_FILE="$ROOT/public/data/status.json"

RAW="$RAW_DIR/${COUNTRY}-latest.osm.pbf"
FILTERED="$OUT_DIR/${COUNTRY}-poi.osm.pbf"
BASE_URL="https://download.geofabrik.de/${REGION}/${COUNTRY}-latest.osm.pbf"

mkdir -p "$OUT_DIR" "$(dirname "$STATUS_FILE")"

command -v osmium >/dev/null || {
  echo "osmium fehlt. Installation: brew install osmium-tool  (macOS) / apt install osmium-tool" >&2
  exit 127
}

started_at="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

fail() {
  echo "✗ $1" >&2
  node "$ROOT/scripts/write-status.mjs" "$COUNTRY" --error "$1" --started "$started_at" || true
  exit 1
}

echo "▪ $COUNTRY — herunterladen"
echo "  $BASE_URL"
# Mehrere Gigabyte über eine Haushaltsleitung brechen zuverlässig irgendwann ab
# (beobachtet: Timeout bei 13 % von 4,8 GB). Deshalb fortsetzen statt neu
# beginnen, und mehrfach versuchen.
curl --fail --location --progress-bar \
  --continue-at - \
  --retry 8 --retry-delay 5 --retry-all-errors \
  --speed-limit 10240 --speed-time 60 \
  --output "$RAW" "$BASE_URL" || fail "Download fehlgeschlagen"

echo "▪ Prüfsumme"
# Eine abgebrochene 4,5-GB-Übertragung erzeugt sonst stillschweigend Teildaten.
if curl --fail --silent --location --output "$RAW.md5" "$BASE_URL.md5"; then
  expected="$(awk '{print $1}' "$RAW.md5")"
  actual="$(md5 -q "$RAW" 2>/dev/null || md5sum "$RAW" | awk '{print $1}')"
  if [ "$expected" != "$actual" ]; then
    # Häufigste Ursache ist kein Übertragungsfehler: Geofabrik baut die
    # `-latest`-Dateien täglich neu. Wird die Datei mitten im Transfer ersetzt,
    # passt die frisch geholte Prüfsumme nicht zu den geladenen Bytes. Die
    # Teildatei muss weg, sonst setzt `--continue-at` auf gemischten Bytes auf.
    rm -f "$RAW" "$RAW.md5"
    fail "Prüfsumme falsch (erwartet $expected, erhalten $actual) — erneut versuchen"
  fi
  echo "  ok"
  rm -f "$RAW.md5"
else
  echo "  (keine .md5 verfügbar, übersprungen)"
fi

raw_bytes="$(wc -c <"$RAW" | tr -d ' ')"

echo "▪ Auf unsere Tags filtern"
# Die Ausdrücke stammen aus pipeline/sources/osm-tags.ts — dieselbe Definition,
# die auch die Overpass-Abfragen erzeugt. Keine zweite Tag-Liste.
FILTERS="$(cd "$ROOT" && pnpm exec tsx pipeline/probes/osmium-filters.ts)"
[ -n "$FILTERS" ] || fail "Tag-Filter konnten nicht erzeugt werden"

# shellcheck disable=SC2086
osmium tags-filter --overwrite --progress "$RAW" $FILTERS -o "$FILTERED" \
  || fail "osmium tags-filter fehlgeschlagen"

echo "▪ Rohdatei löschen"
rm -f "$RAW"

filtered_bytes="$(wc -c <"$FILTERED" | tr -d ' ')"
objects="$(osmium fileinfo -e -g data.count.nodes,data.count.ways,data.count.relations "$FILTERED" 2>/dev/null | paste -sd+ - | bc 2>/dev/null || echo 0)"

node "$ROOT/scripts/write-status.mjs" "$COUNTRY" \
  --started "$started_at" \
  --raw-bytes "$raw_bytes" \
  --filtered-bytes "$filtered_bytes" \
  --objects "$objects"

printf '\n✓ %s\n' "$COUNTRY"
printf '  Rohdatei   %6.2f GB (gelöscht)\n' "$(echo "$raw_bytes" | awk '{print $1/1073741824}')"
printf '  Archiv     %6.1f MB · %s Objekte\n' \
  "$(echo "$filtered_bytes" | awk '{print $1/1048576}')" "$objects"
printf '  %s\n' "$FILTERED"
printf '\n  Gebietsausschnitt: scripts/extract-region.sh <gebiet>\n\n'
