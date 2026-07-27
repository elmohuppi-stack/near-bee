# Repère · Maurienne — Spezifikation & Umsetzungsplan

> Offline-fähige Web-App zum Filtern lokaler Sehenswürdigkeiten, Hütten, Restaurants und
> Alltagsorte rund um Valmeinier (Savoie, FR).
> Dieses Dokument ist die Arbeitsgrundlage für die Umsetzung mit Claude Code in VS Code.
>
> **Design-Referenz:** `docs/mockup.html` (funktionierendes Mockup, Laptop/Tablet/Handy umschaltbar)
> **Stand:** 2026-07-27 · **Status:** Spezifikation, noch kein Code

---

## 1. Ziel

Eine App, die im Urlaub die Frage „Was machen wir jetzt, hier, bei diesem Wetter?" in unter
zehn Sekunden beantwortet — auch ohne Netz, weil im Tal oft keins ist.

**Kernnutzen, in dieser Reihenfolge:**

1. Filtern statt suchen: Fahrzeit, Höhe, Anspruch, Öffnungszeiten, Wetter, Andrang
2. Offline verfügbar: alle Orte und die Basiskarte liegen lokal
3. Teilbar: der Filterzustand steckt in der URL, ein Link ersetzt die Diskussion am Frühstückstisch

### Nicht-Ziele für v1

- Kein Login, keine Nutzerkonten, kein Backend mit Datenbank
- Keine Buchungen, keine Bewertungen von Nutzern, keine Kommentare
- Keine Live-Abfragen gegen POI-APIs im Browser (siehe Entscheidung D1)
- Keine Routennavigation Turn-by-Turn — nur „Route ab Chalet" als Deeplink in eine Karten-App

---

## 2. Grundsatzentscheidungen

| #  | Entscheidung | Begründung |
|----|--------------|------------|
| D1 | **Build-Time-ETL statt Runtime-APIs.** Eine Pipeline sammelt nächtlich ein, das Frontend liest nur statische Artefakte. | Gebiet ist klein (~3 000 POIs), Offline ist Pflicht, keine API-Keys im Client, keine Rate Limits im Betrieb. |
| D2 | **Nuxt 4 mit `nuxt generate`**, komplett statisch ausgeliefert. | Kein Server nötig, deploybar auf Hetzner-Box oder CDN, passt zum bestehenden Stack. |
| D3 | **Alle POIs in einer JSON-Datei**, clientseitig gefiltert. | Bei ~3 000 POIs sind das ~500 kB gzip. Filtern in <5 ms, kein Suchserver, offline trivial. Meilisearch erst wenn Volltext über >20 000 POIs nötig wird (siehe Ausbaustufe A2). |
| D4 | **MapLibre GL + PMTiles**, Basemap als eine Datei im Cache Storage. | Einzige Offline-taugliche Vektorkarten-Option ohne eigenen Tile-Server. |
| D5 | **Fahrzeit statt Luftlinie** als primäre Distanzmetrik, einmalig vorberechnet. | In Alpentälern ist Luftlinie irreführend: 8 km Luftlinie können 45 min Serpentinen sein. |
| D6 | **Keine Google-Places-Daten.** | Deren Nutzungsbedingungen verbieten dauerhaftes Speichern und Anzeigen auf Nicht-Google-Karten — unvereinbar mit D1. |
| D7 | **Quellen pro POI mitführen** (`sources[]`), Attribution im UI. | Lizenzpflicht bei ODbL und CC-BY-SA, und die Quellenüberdeckung ist gleichzeitig das Signal für den Andrang-Score (siehe 5.4). |

---

## 3. Repo-Struktur

```
repere/
├── app/                        # Nuxt 4 App-Verzeichnis
│   ├── components/
│   │   ├── AppHeader.vue
│   │   ├── FilterRail.vue      # Filterschiene / Sheet
│   │   ├── QuickChips.vue      # Schnellfilter für Tablet + Handy
│   │   ├── PoiList.vue
│   │   ├── PoiCard.vue
│   │   ├── PoiDetail.vue
│   │   ├── MapCanvas.vue       # MapLibre
│   │   ├── ElevationBand.vue   # Signature-Element, Höhenfilter
│   │   └── ui/                 # Chip, Switch, RangeSlider, Sheet
│   ├── composables/
│   │   ├── usePois.ts          # Laden + Filtern
│   │   ├── useFilters.ts       # State ⇄ URL
│   │   ├── useOpeningHours.ts  # opening_hours-Auswertung
│   │   └── useWeather.ts       # Open-Meteo, nur online
│   ├── assets/css/tokens.css   # Design-Tokens aus dem Mockup
│   └── pages/index.vue
├── pipeline/                   # ETL, läuft nicht im Browser
│   ├── sources/
│   │   ├── osm.ts
│   │   ├── datatourisme.ts
│   │   ├── refuges.ts
│   │   ├── wikidata.ts
│   │   └── datagouv.ts
│   ├── steps/
│   │   ├── normalize.ts
│   │   ├── dedupe.ts
│   │   ├── enrich.ts           # Höhe, Wiki-Text, Bild, Tags
│   │   ├── drivetime.ts        # Isochronen / Matrix
│   │   └── score.ts            # Andrang, Regenfestigkeit
│   ├── schema.ts               # Zod-Schema, single source of truth
│   └── run.ts                  # CLI: pnpm pipeline
├── public/data/
│   ├── pois.json               # Ergebnis der Pipeline
│   └── meta.json               # Stand, Zähler, Attribution
├── public/tiles/basemap.pmtiles
├── docs/
│   ├── PLAN.md                 # dieses Dokument
│   └── mockup.html
└── .github/workflows/pipeline.yml
```

---

## 4. Datenmodell

`pipeline/schema.ts` — dieses Schema gilt für Pipeline **und** Frontend.

```ts
import { z } from 'zod'

export const Category = z.enum([
  'aussicht',   // Gipfel, Cols, Panoramen
  'natur',      // Seen, Wasserfälle, Schluchten, Schutzgebiete
  'kultur',     // Forts, Kirchen, Museen, Dörfer
  'essen',      // Restaurants, Bäckereien, Bars
  'huette',     // Refuges, Cabanes, Gîtes
  'alltag'      // Märkte, Trinkwasser, Spielplätze, Apotheken, Parkplätze
])

export const Effort = z.enum(['green', 'blue', 'red', 'black'])
// green = fahren + <15 min gehen · blue = Wanderung bis 400 hm
// red = >400 hm oder ausgesetzt · black = alpines Gelände

export const Poi = z.object({
  id: z.string(),                       // stabil: "osm:node/123456" oder "dt:<uuid>"
  name: z.string(),
  cat: Category,
  lat: z.number(), lng: z.number(),
  elevation: z.number().nullable(),      // Meter
  driveMinutes: z.number().nullable(),   // ab Basispunkt, aus Routing
  walkMinutes: z.number().nullable(),    // Zustieg zu Fuß
  ascent: z.number().nullable(),         // Höhenmeter Zustieg
  effort: Effort,
  openingHours: z.string().nullable(),   // OSM-Syntax, roh
  seasonMonths: z.array(z.number().int().min(1).max(12)), // [6,7,8,9,10]
  indoor: z.boolean(),                   // regenfest
  crowdScore: z.number().min(0).max(100),// 0 = Geheimtipp, 100 = Postkarte
  aspect: z.enum(['N','NE','E','SE','S','SW','W','NW']).nullable(), // für Lichtfenster
  summary: z.string().nullable(),        // 1–2 Sätze, aus Quelle oder generiert
  image: z.string().url().nullable(),
  tags: z.array(z.string()),             // "mit Kindern", "kinderwagentauglich", "4x4", …
  url: z.string().url().nullable(),
  phone: z.string().nullable(),
  wikidataId: z.string().nullable(),
  sources: z.array(z.object({
    id: z.string(),                      // "osm" | "datatourisme" | "refuges" | "wikidata" | "datagouv"
    ref: z.string(),                     // Original-ID
    license: z.string()                  // "ODbL-1.0" | "LO-2.0" | "CC-BY-SA-2.0" | …
  })).min(1)
})

export type Poi = z.infer<typeof Poi>
```

**Basispunkt** (konfigurierbar in `pipeline/config.ts`):

```ts
export const BASE = { lat: 45.1832, lng: 6.4823, label: 'Valmeinier 1800' }
export const BBOX = { south: 45.00, west: 6.10, north: 45.60, east: 6.90 } // ~60 km
```

---

## 5. Datenquellen

### 5.1 OpenStreetMap (Overpass) — Basis, kein Key

Endpoint: `https://overpass-api.de/api/interpreter` (POST, `data=`)
Lizenz: **ODbL-1.0**, Attribution „© OpenStreetMap-Mitwirkende" ist Pflicht.

Beispielabfrage (Bounding Box in Overpass-Reihenfolge `south,west,north,east`):

```
[out:json][timeout:120];
(
  node["tourism"~"^(viewpoint|attraction|museum|artwork|picnic_site|alpine_hut|wilderness_hut)$"](45.00,6.10,45.60,6.90);
  node["historic"](45.00,6.10,45.60,6.90);
  node["natural"~"^(peak|saddle|waterfall|spring|cave_entrance|glacier)$"](45.00,6.10,45.60,6.90);
  node["amenity"~"^(restaurant|cafe|bar|marketplace|drinking_water|toilets|pharmacy|fuel)$"](45.00,6.10,45.60,6.90);
  node["shop"~"^(bakery|cheese|greengrocer|supermarket)$"](45.00,6.10,45.60,6.90);
  node["leisure"~"^(playground|swimming_pool|nature_reserve)$"](45.00,6.10,45.60,6.90);
  way["tourism"="attraction"](45.00,6.10,45.60,6.90);
  way["historic"](45.00,6.10,45.60,6.90);
);
out center tags;
```

Gebraucht werden: `name`, `name:de`, `ele`, `opening_hours`, `website`, `phone`, `wheelchair`,
`seasonal`, `wikidata`, `wikipedia`, `indoor`/`building`, `access`.

> **Regeln:** `out center` liefert für Ways einen Mittelpunkt, damit alles Punktgeometrie wird.
> Overpass ist eine Gemeinschaftsressource: maximal ein Lauf pro Nacht, Ergebnis unter
> `pipeline/.cache/` zwischenspeichern und bei Entwicklungsläufen von dort lesen.

### 5.2 DATAtourisme — redaktionelle Sehenswürdigkeiten

Basis: `https://api.datatourisme.fr/v1` · Doku: `/v1/docs`, Swagger: `/v1/swagger`
Auth: Header `X-API-Key` (kostenloser Key über datatourisme.fr/utiliser-les-donnees)
Lizenz: je Produzent, meist **Licence Ouverte 2.0**; `hasBeenCreatedBy` pro POI mitführen.

**Quoten:** ~1 000 Requests/Stunde, max. 10 req/s, `page_size` max. 250.

```http
GET /v1/placeOfInterest
  ?geo_bounding=45.60,6.10,45.00,6.90      # top_left_lat,top_left_lon,bottom_right_lat,bottom_right_lon
  &lang=fr,de,en
  &page_size=250
  &fields=uuid,label,type,isLocatedAt.geo,isLocatedAt.address,hasDescription,
          hasBeenCreatedBy,hasContact,hasMainRepresentation,lastUpdate,
          openingHoursSpecification,isAccessibleForFree,hasTheme
X-API-Key: $DATATOURISME_KEY
```

Alternativ punktbasiert: `geo_distance=45.1832,6.4823,60km`.

Paginierung **immer** über `meta.next` durchlaufen, nicht über `page` — der direkte
Seitenzugriff endet bei 10 000 Ergebnissen.

Kontrolliertes Vokabular für die Kategoriezuordnung über
`GET /v1/thesaurus/{code}` mit `code` ∈ `Theme`, `Amenity`, `PointOfInterestClass`,
`DifficultyLevel`, `PeopleAudience`, `LocomotionMode`, `Rating`.
Diese Thesauri einmal ziehen und als Mapping-Tabelle nach `Category` ins Repo legen.

> DATAtourisme liefert Beschreibungen automatisch auch auf Deutsch — `lang=fr,de,en`
> anfragen und im Frontend in dieser Reihenfolge auf den ersten vorhandenen Text zurückfallen.

### 5.3 refuges.info — Hütten, Quellen, Biwaks

Basis: `https://www.refuges.info/api` · Doku: `/api/doc/` · **kein Key, read-only**
Lizenz: **CC-BY-SA-2.0** (eigene Daten); die Such-Endpunkte können zusätzlich OSM-Daten
unter ODbL zurückgeben — Herkunft pro Datensatz prüfen und in `sources` unterscheiden.

```
GET /api/bbox?bbox=6.10,45.00,6.90,45.60&format=geojson&nb_points=all&detail=complet
GET /api/massif?massif=<id>&format=geojson&nb_points=all
```

Typen: cabane non gardée, refuge gardé, gîte d'étape, point d'eau, grotte,
passage délicat, bâtiment en montagne. Parameternamen gegen `/api/doc/` verifizieren.

### 5.4 Wikidata + Wikipedia — Kontext, Bilder, Andrang-Signal

SPARQL: `https://query.wikidata.org/sparql` (`Accept: application/sparql-results+json`,
eigener User-Agent mit Kontaktadresse).

```sparql
SELECT ?item ?itemLabel ?coord ?ele ?image ?article WHERE {
  SERVICE wikibase:around {
    ?item wdt:P625 ?coord .
    bd:serviceParam wikibase:center "Point(6.4823 45.1832)"^^geo:wktLiteral .
    bd:serviceParam wikibase:radius "60" .
  }
  OPTIONAL { ?item wdt:P2044 ?ele }
  OPTIONAL { ?item wdt:P18 ?image }
  OPTIONAL { ?article schema:about ?item ; schema:isPartOf <https://fr.wikipedia.org/> }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "de,fr,en" }
}
```

Kurztext je Artikel: `https://fr.wikipedia.org/api/rest_v1/page/summary/{titel}` →
`extract` auf 1–2 Sätze kürzen. Bild aus `P18` über Wikimedia Commons,
Urheber und Lizenz mitspeichern.

### 5.5 data.gouv.fr / IGN — Ergänzungen

- Wochenmärkte Frankreich (Datensatz „marchés"), auf Departement 73 filtern
- Höhen: `https://api.open-meteo.com/v1/elevation?latitude=…&longitude=…` (bis 100 Punkte
  pro Anfrage) als einfache Variante; IGN-Höhenmodell über die Géoplateforme als genauere
  Alternative — Endpunkt vor der Umsetzung verifizieren, die IGN-Dienste sind auf
  `data.geopf.fr` migriert
- Overture Places (GeoParquet auf S3) nur als Lückenfüller, wenn OSM und DATAtourisme
  gemeinsam dünn sind. Achtung: kein Web-Endpoint, muss lokal indiziert werden, und die
  Qualität ist im ländlichen Frankreich schwankend. **In v1 weglassen.**

### 5.6 Laufzeit-Quellen (nur online, nie in `pois.json`)

- Wetter: `https://api.open-meteo.com/v1/forecast?latitude=…&longitude=…&hourly=temperature_2m,precipitation_probability,weather_code&timezone=Europe%2FParis`
  Pro Höhenlage getrennt abfragen, nicht pro Ort — 500 Höhenmeter sind ein anderes Wetter.
- Sonnenstand: `suncalc` lokal rechnen, keine API.

---

## 6. Pipeline

`pnpm pipeline` → `pipeline/run.ts`, Schritte strikt sequenziell, jeder Schritt schreibt
sein Zwischenergebnis nach `pipeline/.cache/<step>.json` und ist einzeln wiederholbar
(`pnpm pipeline --from=dedupe`).

### 6.1 Ablauf

```
fetch (parallel je Quelle)
  └─ normalize   → Rohdaten je Quelle auf das Poi-Schema abbilden
      └─ dedupe  → quellenübergreifend zusammenführen
          └─ enrich   → Höhe, Wiki-Text, Bild, Tags, Aspekt
              └─ drivetime → Fahrzeit + Zustieg
                  └─ score → crowdScore, indoor, effort
                      └─ emit → public/data/pois.json + meta.json
```

### 6.2 Dedupe-Regeln

Reihenfolge der Prüfung, erster Treffer gewinnt:

1. **Harte Identität:** gleiche `wikidataId` oder gleiche `ref:FR:SIRET` → zusammenführen
2. **Räumlich + Name:** gleiche H3-Zelle (Auflösung 10, ~65 m Kantenlänge) inklusive
   Nachbarzellen **und** normalisierter Name mit Jaro-Winkler ≥ 0.88 → zusammenführen
3. Sonst: getrennte POIs

Namensnormalisierung: Kleinschreibung, Akzente entfernen, führende Artikel und
Gattungswörter strippen (`le`, `la`, `les`, `restaurant`, `hôtel`, `chalet`, `refuge de`),
Mehrfach-Leerzeichen kollabieren.

Feldpriorität beim Zusammenführen — nicht „letzte Quelle gewinnt", sondern pro Feld:

| Feld | Priorität |
|------|-----------|
| `name` | DATAtourisme → OSM → Wikidata |
| `openingHours` | OSM → DATAtourisme |
| `elevation` | OSM `ele` → Höhenmodell → Wikidata |
| `summary` | Wikipedia → DATAtourisme → generiert |
| `lat`/`lng` | OSM → refuges.info → DATAtourisme |
| `image` | Wikimedia Commons → DATAtourisme |

`sources[]` sammelt **alle** beteiligten Quellen — das ist die Grundlage für `crowdScore`.

### 6.3 Enrichment

- **Höhe** ergänzen, wo `ele` fehlt (gebündelt, 100 Punkte pro Anfrage)
- **`summary`** kürzen auf max. 180 Zeichen, keine Marketingfloskeln. Wo keine Quelle
  existiert, aus den Tags generieren (Muster: „Trinkwasserbrunnen am Weiler, 1 490 m").
- **`tags`** halbautomatisch: Regelwerk zuerst (aus OSM-Tags ableitbar:
  `wheelchair=yes` → „barrierefrei", `amenity=drinking_water` → „Trinkwasser"),
  Rest per Embedding-Klassifikation über den `summary`-Text gegen eine feste Tag-Liste.
  Freies LLM-Tagging vermeiden, sonst driftet das Vokabular.
- **`aspect`** aus dem Höhenmodell: Gefällerichtung im 200-m-Umfeld → Himmelsrichtung.
  Nur für `cat === 'aussicht'` nötig, treibt das Lichtfenster im UI.

### 6.4 Fahrzeit

Einmalig pro POI ab `BASE`. Optionen:

- **Klein:** OpenRouteService Matrix-API, kostenloser Key, `driving-car`, in Blöcken
- **Autark:** Valhalla im Docker-Container mit einem OSM-Auszug der Region, `sources_to_targets`

`walkMinutes` und `ascent` nur für POIs ohne Straßenanbindung; wenn kein Routing-Profil
vorliegt, aus Luftlinie und Höhendifferenz nach der DAV-Formel schätzen und das Feld als
geschätzt markieren.

### 6.5 Scores

```
crowdScore  = 40 · (Quellenanzahl / max. Quellenanzahl)
            + 30 · (hat Wikipedia-Artikel ? 1 : 0)
            + 30 · (Anzahl Sprachversionen des Wikipedia-Artikels, normiert)
indoor      = true bei Kategorie Museum/Kirche/Restaurant, OSM `building`,
              DATAtourisme-Typ mit Innenraum
effort      = Regelwerk aus walkMinutes + ascent + OSM `sac_scale`/`trail_visibility`
```

`crowdScore` ist eine Schätzung und wird im UI auch so benannt („aus Quellenüberdeckung
geschätzt"). Keine erfundene Präzision, keine Sterne.

### 6.6 Ausgabe

`public/data/pois.json`: Array, nach `driveMinutes` sortiert, Koordinaten auf 5
Dezimalstellen gerundet, `null`-Felder weggelassen.
`public/data/meta.json`: `generatedAt`, Anzahl je Quelle, Attributionstexte, BBOX, Basispunkt.

**Abnahme:** `pois.json` validiert gegen das Zod-Schema, gzip < 800 kB, keine Duplikate
laut Dedupe-Regel 2, jeder POI hat mindestens eine Quelle mit Lizenz.

---

## 7. Frontend

### 7.1 Design-Tokens

Aus `docs/mockup.html` übernehmen, nach `app/assets/css/tokens.css`:

```css
--paper:#E6EAE3;  --surface:#FCFDFB;  --surface-2:#F1F4EE;
--ink:#16232C;    --ink-2:#4C5D67;    --ink-3:#8B9AA1;
--line:#D3DACF;   --line-2:#BFC8BC;
--cobalt:#1B5E8C; --contour:#B8763A;  --water:#7FA9C4;
--forest:#6E8F5E; --sun:#D9920D;
--eff-green:#2E8B4F; --eff-blue:#1B5E8C; --eff-red:#BE3A2B; --eff-black:#16232C;
```

Schriften: **Saira Condensed** (Beschriftungen, versal, gesperrt), **Public Sans** (Text),
**IBM Plex Mono** (Messwerte: Höhe, Fahrzeit, Uhrzeit). Selbst hosten, nicht von Google
laden — die App soll offline funktionieren.

Radius durchgehend 5 px, für Chips 999 px. Anspruch wird über die Pistenskala
(grün/blau/rot/schwarz) codiert, nicht über Sternchen.

### 7.2 Layout

Umbrüche über **Container-Queries** am App-Wrapper, nicht über Media-Queries — dadurch
funktioniert die gleiche Komponente in Sidebar, Vollbild und Mockup-Rahmen.

- `≥ 900 px`: Filterschiene 288 px | Liste | Karte 44 %, Höhenband unter der Karte
- `720–899 px`: Filter als Vollbild-Sheet (zweispaltig), Liste und Karte nebeneinander
- `< 720 px`: Karte oben, Ergebnisliste als ziehbares Sheet (Peek 152 px), Schnellfilter
  als horizontale Chip-Leiste, Tab-Leiste unten (Karte / Liste / Filter / Merkliste)

### 7.3 Filter-State in der URL

`useFilters.ts` hält den State und spiegelt ihn in die Query — jeder Filterzustand ist
teilbar und der Zurück-Button funktioniert.

```
/?cat=aussicht,essen&open=1&rain=0&season=1&drive=45&alt=1400-2000&eff=green,blue&crowd=60
```

Kurze Schlüssel, Defaults werden nicht in die URL geschrieben. Parsing defensiv:
unbekannte Werte ignorieren statt zu werfen.

### 7.4 Komponenten und Verhalten

| Komponente | Verhalten |
|---|---|
| `FilterRail` | Kategorien, Anspruch, Schalter (offen / regenfest / heute begehbar), Fahrzeit-Slider, Andrang-Slider. Zeigt Trefferzahl je Kategorie. |
| `ElevationBand` | Talquerschnitt 400–3 200 m als SVG. Zwei ziehbare Griffe = Höhenfilter, Mindestabstand 200 m. Tastaturbedienbar (Pfeiltasten, ±50 m). Auf dem Handy flacher, Griffe prozentual positioniert. |
| `MapCanvas` | MapLibre, PMTiles-Basemap, Hillshade-Layer, POI-Marker mit Kategoriefarbe, „Du bist hier", Fahrzeit-Ring als Isochronen-Polygon. Marker und Liste sind in beide Richtungen gekoppelt (Hover hebt hervor, Klick öffnet Detail). |
| `PoiCard` | Kategorie-Eyebrow, Name, `summary`, Fahrzeit groß rechts, darunter Fakten-Chips: Höhe, Zustieg, Öffnungsstatus, Lichtfenster, „Geheimtipp". |
| `PoiDetail` | Desktop: Panel über der Karte. Handy: Sheet von unten. Enthält Route-Deeplink, Merken, Datenliste, Andrang-Balken, Quellen mit Lizenzhinweis. |
| Leerzustand | Nennt den verantwortlichen Filter und bietet die Lockerung an. Nicht „keine Ergebnisse". |

### 7.5 Öffnungszeiten

`opening_hours` (npm) gegen das rohe OSM-Feld auswerten, Zeitzone `Europe/Paris`.
Drei Zustände im UI: **offen**, **schließt in < 45 min**, **geschlossen** mit Grund
(„montags geschlossen", „Winterbetrieb"). Französische Mittagspause ist der häufigste
Fall — sie muss korrekt fallen, sonst ist der Filter wertlos.

### 7.6 Offline / PWA

- `@vite-pwa/nuxt`, Precache von App-Shell, `pois.json`, Schriften, Icons
- `basemap.pmtiles` bewusst per Knopf laden („Karte offline verfügbar machen, ~40 MB"),
  nicht automatisch. In den Cache Storage, nicht in localStorage.
- Wetter und Isochronen sind online-optional: fehlt das Netz, werden die Filter deaktiviert
  angezeigt mit Hinweis, statt zu verschwinden.
- Merkliste in IndexedDB, zusätzlich als komprimierter URL-Hash teilbar.

**Abnahme:** Flugmodus, App neu laden, filtern, Detail öffnen — alles funktioniert, nur
Wetter fehlt sichtbar.

---

## 8. Umsetzung in Phasen

Jede Phase ist eigenständig lauffähig und endet mit einem sichtbaren Ergebnis.

### Phase 0 — Gerüst
- [ ] Nuxt 4 aufsetzen, TypeScript strict, ESLint, `pnpm`
- [ ] `tokens.css` aus dem Mockup, Schriften selbst hosten
- [ ] `docs/mockup.html` und `docs/PLAN.md` ins Repo
- **Fertig, wenn:** leere Seite in Markenfarben, `pnpm dev` läuft, `pnpm typecheck` sauber

### Phase 1 — Daten, ein Ende zum anderen
- [ ] `schema.ts` mit Zod
- [ ] `sources/osm.ts` mit der Overpass-Abfrage aus 5.1, Cache in `.cache/`
- [ ] `normalize.ts` für OSM, `emit` nach `public/data/pois.json`
- [ ] `pnpm pipeline` als CLI
- **Fertig, wenn:** `pois.json` existiert, validiert, ≥ 800 POIs aus OSM enthält

### Phase 2 — Liste und Filter ohne Karte
- [ ] `usePois`, `useFilters` mit URL-Spiegelung
- [ ] `PoiList`, `PoiCard`, `FilterRail` nach Mockup
- [ ] Kategorien, Anspruch, Höhe (erstmal als Slider), Öffnungszeiten mit `opening_hours`
- **Fertig, wenn:** Filtern funktioniert, URL ist teilbar, Layout bricht bei 900/720 px korrekt

### Phase 3 — Karte
- [ ] PMTiles-Auszug der BBOX erzeugen, nach `public/tiles/`
- [ ] `MapCanvas` mit MapLibre, Marker, Kopplung an die Liste
- [ ] `PoiDetail` als Panel und Sheet
- **Fertig, wenn:** Karte offline rendert, Hover und Klick synchron in beide Richtungen

### Phase 4 — Die eigentlichen Filter
- [ ] `ElevationBand` mit ziehbaren Griffen, Maus, Touch und Tastatur
- [ ] Fahrzeit in der Pipeline vorberechnen, Isochrone auf der Karte
- [ ] `crowdScore`, Andrang-Slider
- [ ] Wetter über Open-Meteo, Regenhinweis im Kopf setzt den Regenfest-Filter
- [ ] Lichtfenster aus `suncalc` + `aspect`
- **Fertig, wenn:** alle Filter aus dem Mockup live sind und zusammen wirken

### Phase 5 — Restliche Quellen
- [ ] DATAtourisme mit Thesaurus-Mapping
- [ ] refuges.info
- [ ] Wikidata und Wikipedia-Kurztexte
- [ ] `dedupe.ts` nach den Regeln aus 6.2, Feldpriorität nach Tabelle
- **Fertig, wenn:** ≥ 2 000 POIs, keine sichtbaren Duplikate, Quellen im Detail korrekt

### Phase 6 — Offline und Feinschliff
- [ ] PWA, Precache, Karten-Download als bewusste Aktion
- [ ] Merkliste in IndexedDB + Teilen-Link
- [ ] Tastaturbedienung, Fokus sichtbar, `prefers-reduced-motion`
- [ ] Attributionsseite mit allen Lizenzen
- [ ] GitHub Action, nächtlicher Pipeline-Lauf, Commit von `pois.json`
- **Fertig, wenn:** Flugmodus-Test bestanden, Lighthouse-PWA grün

### Ausbaustufen (nach dem Urlaub)
- **A1** Zweite Region über Konfiguration statt Code — BBOX und Basispunkt austauschbar
- **A2** Meilisearch mit `_geoRadius`, wenn Volltext über >20 000 POIs nötig wird
- **A3** Familien-Abstimmung: gemeinsame Merkliste über einen geteilten Link

---

## 9. Konventionen für die Umsetzung

- **Kein Runtime-Fetch auf POI-Quellen.** Alles, was ein API-Key braucht, gehört in die
  Pipeline. Ausnahme: Open-Meteo, keyfrei und explizit online-optional.
- **Zod validiert an jeder Grenze.** Rohdaten der Quellen nie ungeprüft weiterreichen.
- **Kein `localStorage` für Nutzdaten** — IndexedDB für die Merkliste, Cache Storage für Tiles.
- **Deutsch im UI, Englisch im Code** (Bezeichner, Kommentare, Commit-Messages).
  Ortsnamen bleiben französisch, nicht übersetzen.
- **Kein CSS-Framework.** Tokens plus Komponenten-Styles, so wie im Mockup.
- **Ein Belang pro Komponente.** Filtern gehört in Composables, nicht in Vue-Komponenten.
- **Quellenangaben nie wegoptimieren**, auch nicht beim Zusammenführen von Duplikaten.
- Vor dem Umsetzen einer Quelle: **deren Doku ziehen und die Parameter verifizieren.**
  Die in Abschnitt 5 genannten Endpunkte sind Stand Juli 2026 und können sich ändern;
  DATAtourisme-Details stammen direkt aus `api.datatourisme.fr/v1/docs`, die Parameter von
  refuges.info und der IGN-Höhendienste sind noch zu prüfen.

---

## 10. Offene Entscheidungen

| # | Frage | Nötig ab |
|---|-------|----------|
| O1 | Routing: OpenRouteService mit Key oder Valhalla im eigenen Container? | Phase 4 |
| O2 | Höhen aus Open-Meteo (einfach) oder IGN (genauer, 1-m-Raster)? | Phase 4 |
| O3 | PMTiles: fertiger Protomaps-Auszug oder eigener Build aus dem OSM-Regionsauszug? | Phase 3 |
| O4 | Deployment: statisch auf Hetzner-Box oder CDN? | Phase 6 |
| O5 | Tag-Vokabular: fixe Liste — welche Tags braucht die Familie wirklich? | Phase 3 |
| O6 | Sollen Skigebiets-Daten (Pisten, Lifte, Lawinenlagebericht) rein oder ist das v2? | Ausbaustufe |

---

## 11. Attribution

Muss im UI erreichbar sein, nicht nur im Impressum:

```
Kartendaten © OpenStreetMap-Mitwirkende, ODbL 1.0
Touristische Daten: DATAtourisme, Licence Ouverte 2.0, je Produzent ausgewiesen
Hütten und Wasserstellen: refuges.info, CC BY-SA 2.0
Kontext und Bilder: Wikidata / Wikimedia Commons, je Datei ausgewiesen
Basiskarte: Protomaps, Höhenmodell IGN
```

Zusätzlich pro POI im Detail: die konkreten Quellen mit ihrer Lizenz. Bei abgeleiteten
Datenbanken greift bei ODbL die Share-alike-Pflicht — wird `pois.json` öffentlich
veröffentlicht, muss sie unter ODbL stehen.

---

## 12. Startpunkt für die nächste Sitzung

Kopiervorlage für Claude Code:

> Lies `docs/PLAN.md` und `docs/mockup.html`. Setze **Phase 0 und Phase 1** um.
> Halte dich an die Konventionen in Abschnitt 9. Bevor du `sources/osm.ts` schreibst,
> teste die Overpass-Abfrage aus Abschnitt 5.1 einmal gegen die echte API und zeig mir
> das Ergebnis samt Trefferzahl je Tag-Gruppe. Frage nach, wenn eine Entscheidung aus
> Abschnitt 10 die Umsetzung blockiert — rate nicht.
