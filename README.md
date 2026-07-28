# Repère

Web-App zum **Entdecken interessanter Orte in Europa** — mit Geschichte, Kontext und der
Möglichkeit, tiefer zu fragen. Dazu ein praktischer Modus für den Urlaubsalltag.

Vollständige Spezifikation und Begründung aller Entscheidungen: **[`docs/PLAN.md`](docs/PLAN.md)**.
Gestaltungsreferenz: **[`docs/mockup.html`](docs/mockup.html)**.

---

## Schnellstart

```bash
make install                        # Abhängigkeiten
cp .env.example .env                # Betreiberangaben und Schlüssel eintragen
make dev                            # http://localhost:3000
```

Ohne Ortsdaten zeigt die App einen Hinweis. Daten erzeugen:

```bash
brew install osmium-tool            # einmalig (Linux: apt install osmium-tool)
make import COUNTRY=france          # Länderarchiv holen (~5 Min + Download)
make extract REGION=valmeinier      # Gebietsausschnitt
make pipeline REGION=valmeinier     # POIs erzeugen und validieren
```

`make help` listet alle Ziele.

## Stand

| | |
|---|---|
| **Läuft** | Ergebnisraum mit Filterschiene · Karte (MapLibre) und Liste als Linsen · Ortspanel · Suche · Standortfreigabe · Rechtsseiten · Pipeline über osmium **oder** Overpass |
| **Datenbestand** | 790 POIs im Referenzgebiet Maurienne, aus OpenStreetMap. 474 kB roh, **31 kB gzip** |
| **Fehlt noch** | Beschreibungen, Bilder und Baujahre (Wikidata/Wikipedia/Commons) · Marker-Clustering · Galerie- und Zeitleisten-Linse · Konten, KI-Chat, Admin-Seite |

Gemessen: 31 kB übertragen, 1,6 ms parsen, 0,08 ms filtern — die Zielmarke von 1–2 Sekunden
wird um mehr als Faktor 10 unterschritten.

## Architektur

```
app/          Nuxt 4 Frontend
  components/   FilterRail · PoiPanel · PoiCard · lenses/{LensMap,LensList}
  composables/  useDataSource · useFilters · usePois · useUserLocation · useLegal
  utils/        openingHours (fünf Zustände)
  pages/        index (Ergebnisraum) · impressum · datenschutz · datenquellen
shared/       schema.ts — Datenmodell für Pipeline UND Frontend
server/       Nitro-Endpunkte (ab v2: Auth, Chat)
pipeline/     ETL: sources/{osm,osmium} → steps/{normalize,emit}
scripts/      import-country.sh · extract-region.sh
data/osm/     Länderarchive (nicht im Repo)
public/data/  erzeugte Ortsdaten je Gebiet
```

**Zwei Adapter halten Austauschbares austauschbar:**

- `app/composables/useDataSource.ts` — statische Dateien (v1) oder Bbox-API (v3), gleicher Rückgabetyp
- `pipeline/lib/raw.ts` — Overpass oder osmium, gleiche Zwischenform

### Datenbeschaffung: osmium, nicht Overpass

Gemessen: ein Overpass-Lauf über 10 km Radius brauchte **11 Minuten** mit Fallback über drei
Instanzen, bei häufigen 504/429. Als Laufzeitabhängigkeit unbrauchbar. Deshalb:

| | Wofür | Aufruf |
|---|---|---|
| **osmium + Geofabrik** | alles Echte, ganze Länder | `make import` → `make extract` → `make pipeline` |
| **Overpass** | Entwicklung, eine Tag-Idee prüfen | `make pipeline-overpass` |

Die Tag-Definition steht **einmal** in `pipeline/sources/osm-tags.ts` als strukturierte
Selektoren; zwei Renderer erzeugen daraus Overpass-Filter bzw. osmium-Ausdrücke.

Der Import löscht die Rohdatei direkt nach dem Filtern — Spitzenbedarf ist damit ein Land
(~5 GB), nicht alle (~12 GB). Archiv danach ~23 MB für Österreich.

## Prüfen

```bash
make typecheck    # TypeScript: App + Pipeline
make lint         # ESLint
make test         # Vitest (Einheitentests)
pnpm test:e2e     # Playwright (Browser, gegen laufenden Dev-Server)
```

Der Browser-Test ist nicht optional. Ein fehlgeschlagener Client-Import ließ das
Server-Rendering unberührt: `curl` bekam HTTP 200 mit korrekten Treffern, während der Browser
bei der Hydration mit 500 abstürzte. Der Test prüft **Konsolenfehler genauso hart wie
sichtbaren Inhalt**.

## Recht

Die App ist öffentlich erreichbar, daraus folgt:

- `/impressum`, `/datenschutz`, `/datenquellen` sind von jeder Seite erreichbar
- Betreiberangaben kommen aus `NUXT_PUBLIC_LEGAL_*`; solange Platzhalter aktiv sind, zeigen
  die Seiten einen **Entwurfshinweis** und erfüllen die Anforderungen nicht
- Die Datenschutzerklärung nennt nur Empfänger, die tatsächlich aufgerufen werden — der
  Abschnitt zu KI-Antworten hängt an `NUXT_PUBLIC_FEATURES_CHAT`
- Bei ODbL greift für abgeleitete Datenbanken Share-alike: Code MIT, `public/data/` ODbL

Der Standort verlässt den Browser nicht: `useUserLocation` hält ihn ausschließlich in einer
Vue-Referenz — keine Ablage, keine Übertragung. Ein Test prüft, dass `localStorage` und
`sessionStorage` leer bleiben.

## Bekannte offene Punkte

1. **Kein Inhalt** — 0 von 790 Orten haben Text, Bild oder Baujahr. Damit fehlen auch
   Epochenfilter und Zeitleiste.
2. **Marker überdecken sich** — bei 400 Markern in dichten Gebieten ist der gewünschte Ort
   nicht zuverlässig anklickbar. Braucht Clustering.
3. **Länderarchive Frankreich und Deutschland fehlen** — beide Downloads gescheitert
   (Netz-Timeout bzw. Prüfsumme, weil Geofabrik täglich neu baut). Download setzt jetzt fort
   und wiederholt; erneut aufrufen.
4. **Referenzgebiet mit 10 km Radius** statt 45, weil die Daten noch über Overpass kamen.

## Deployment

Muster wie in den Partner-Projekten: `./deploy.sh [branch] [host]` → SSH, `git pull`,
`docker compose up -d --build`, Ablage unter `/var/www/repere`. Docker wird erst ab v2
gebraucht (Postgres für Konten, Zugangsdaten und Antwort-Cache).
