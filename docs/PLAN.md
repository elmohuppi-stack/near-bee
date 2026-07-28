# Repère — Spezifikation & Umsetzungsplan

> Web-App zum Entdecken interessanter Orte in Europa — mit Geschichte, Kontext und der
> Möglichkeit, tiefer zu fragen. Dazu ein praktischer Modus für den Urlaubsalltag.
>
> **Design-Referenz:** `docs/mockup.html` (Struktur und Farbwelt; das Ortspanel darin ist
> übernommen, siehe E10)
> **Stand:** 2026-07-28 · **Status:** v1 — Gerüst, Daten und Bedienung stehen; die
> inhaltliche Schicht (Texte, Bilder, Baujahre) fehlt noch

---

## 1. Ziel

Eine App, die interessante Orte **findet und erklärt** — nicht nur auflistet. Schlösser,
Forts, Museen, Schluchten, Höhlen, Bergbauspuren, Aussichtspunkte: was ist das, wer hat es
gebaut, wann, und warum lohnt es. Wo die Quellen dünn sind, kann man nachfragen.

**Kernnutzen, in dieser Reihenfolge:**

1. **Entdecken mit Substanz** — wenige gute Treffer mit Erzähltext, Epoche und Quellen,
   statt einer vollständigen Liste ohne Aussage
2. **Überall in Europa** — mit Netz sofort, ohne Vorbereitung
3. **Tiefer fragen** — zu jedem Ort, mit Belegen aus nachprüfbaren Quellen
4. **Teilbar** — Filterzustand und jeder einzelne Ort haben eine eigene URL

Daneben ein zweiter Modus für den Alltag im Urlaub: Essen, Trinkwasser, Markt, Apotheke.

### Nicht-Ziele

- **Kein Login für die App selbst.** Stöbern, filtern, lesen und teilen funktioniert ohne
  Konto. Ein Konto braucht es nur für den KI-Chat (eigene Zugangsdaten) und die
  Admin-Seite — siehe E8.
- Keine Buchungen, keine Nutzerbewertungen, keine Kommentare
- Keine Turn-by-Turn-Navigation — nur „Route dorthin" als Deeplink
- **Kein vollständiges Offline-Europa.** Offline ist leicht: Gelesenes bleibt lesbar, die
  Karte braucht Netz. Das ist eine Datenmengen-Tatsache, keine Sparmaßnahme.
- Kein Selfhosting von Routing oder Tiles
- **Keine Fahrzeit ab aktueller Position** — offline unmöglich und zur Laufzeit teuer.
  Ersatzweise Luftlinie ab Standort, klar als solche benannt.

---

## 2. Grundsatzentscheidungen

| #   | Entscheidung | Begründung |
|-----|--------------|------------|
| E1  | **Europaweit, online live** per Bbox-Abfrage; einzelne Gebiete zusätzlich ladbar | Europa vorzubauen ist unmöglich (Millionen POIs, Gigabytes); pro Gebiet auf Abruf ist billig und skaliert mit Nutzung |
| E2  | **Leichtes Offline.** Gelesenes bleibt lesbar, Karte braucht Netz | Offline *und* Europa ohne Download gibt es nicht. Der ehrliche Mittelweg statt eines gebrochenen Versprechens |
| E3  | **Zwei Modi als Filter:** „Entdecken" und „Praktisch" | Entdecken will Tiefe und wenige Treffer, Praktisch will Vollständigkeit und Nähe. In einer Liste gewinnt sonst immer die Masse der Brunnen |
| E4  | **Themen: Geschichte & Epoche · Höhlen & Karst · Bergbau & Industrie.** Geologie später | Die drei kommen alle aus OSM und Wikidata. Geologie braucht WMS-Dienste pro Land — eigener Aufwand, eigene Stufe |
| E5  | **Karte aus fremder Vektorquelle** (kein Key), null lokaler Speicher | Ein Kartenbild kostet online nichts. Lokale Speicherung war ausschließlich ein Offline-Artefakt |
| E6  | **Google-Maps-Deeplink** für „bring mich hin"; Fahrzeit-*Filter* entfällt vorerst | Der Deeplink ist kostenlos und keyfrei. Der Filter braucht Vorberechnung; Googles ToS verbieten das Speichern von Matrix-Ergebnissen ohnehin. Isochronen später |
| E7  | **Datenbeschaffung über Geofabrik-Länderauszüge und `osmium`**, nicht über Overpass zur Laufzeit | Gemessen: ein Overpass-Lauf dauert Minuten und scheitert oft (504/429). Als Cache-Füller hieße das, der erste Nutzer in einem neuen Gebiet wartet Minuten — Overpass wäre damit doch im Nutzerpfad. Eigene Kopie: kein Rate-Limit, wiederholbar, Minuten statt Stunden. Overpass bleibt Entwicklungswerkzeug für einzelne Gebiete |
| E8  | **Login nur für KI-Chat und Admin-Seite**, nicht für die App. Nutzer bringen eigene KI-Zugangsdaten mit | Der Chat auf eigene Kosten braucht eine Stelle, an der die Zugangsdaten liegen. Stöbern, filtern, lesen und teilen bleibt ohne Konto — das hält die Entdeckung reibungsfrei und die Menge personenbezogener Daten klein |
| E15 | **Fremde API-Schlüssel echt verschlüsselt** (AES-256-GCM), Schlüsselmaterial in einer Env-Variable außerhalb der Datenbank. Nach dem Speichern nur noch maskiert anzeigen, Löschung mit dem Konto | Der Schlüssel muss *benutzbar* bleiben, also verschlüsselt statt gehasht. Liegt das Schlüsselmaterial in derselben Datenbank, ist die Verschlüsselung wertlos. Ein Leck würde fremde Konten auf Kosten unserer Nutzer belasten — das ist die eigentliche Haftung |
| E16 | **Antwort-Cache bleibt gemeinsam**, obwohl jeder mit eigenem Schlüssel fragt | Wer ein Bauwerk gebaut hat, hängt nicht davon ab, wessen Schlüssel die Antwort bezahlt hat. Der Cache ist der Mechanismus, der die App inhaltlich wachsen lässt; pro Nutzer wäre er wertlos. Preis: Fragen und Antworten werden gespeichert und anderen gezeigt — das gehört offengelegt |
| E9  | **Nutzerkreis bleibt offen.** IP-Limits, Antwort-Cache, Kostendeckel fail-closed | Dieselbe Architektur trägt Familie und kleine Öffentlichkeit; die Entscheidung darf nachträglich fallen |
| E10 | ~~Detail als Vollseite~~ → **Ortsdetails als Panel über der Karte**, Auswahl in der URL (`?ort=…`); auf dem Handy ein Sheet von unten | **Am Gebauten verworfen.** Die Vollseite war für Erzähltext und Chat gedacht, aber der Normalfall ist ein Ort mit drei Fakten — dafür ist eine ganze Seite absurd und der Kartenkontext verloren. Die Auswahl steckt trotzdem in der URL: teilbar, Zurück-Button schließt, Karte behält Ausschnitt und Zoom. Braucht der Chat später mehr Platz, bekommt er einen eigenen Ausklapp-Schritt |
| E17 | **Kartenausschnitt folgt den Treffern**, in dieser Rangfolge: freigegebener Standort → gewählter Ort (nur wenn hinter dem Panel) → Trefferausschnitt | Fester `zoom: 9` auf die Gebietsmitte hatte nichts damit zu tun, wo die Treffer liegen: bei 10-km-Daten zeigte die Karte 200 km Breite mit einem Klumpen darin. Bewegung nur, wenn sie etwas nützt — jede unnötige Animation wirkt wie ein Fehler |
| E18 | **Standort nur auf ausdrückliche Anforderung**, ausschließlich im Speicher | Die Datenschutzerklärung sagt zu: keine Speicherung, keine Übertragung. `useUserLocation` ist die Stelle, an der die Zusage eingehalten wird — ein Test prüft, dass `localStorage` und `sessionStorage` leer bleiben |
| E11 | **Ein Ergebnisraum, vier Linsen** (Karte/Liste/Galerie/Zeitleiste), zwei Einstiege (Routen, Merkliste), alles andere in die Filterschiene | Neun Oberflächen sind nicht neun gleichartige Dinge. Vier Blicke auf dieselben Daten brauchen einen Umschalter, keine vier Navigationspunkte |
| E12 | **IGN-Kartografie behalten**, für Fotoflächen erweitern, Kontrast korrigieren | Die Palette liest sich kartografisch und archivarisch — das passt zum Entdecken besser als zum ursprünglichen Zweck |
| E13 | **Keine Google-Places-Daten** | Deren ToS verbieten dauerhaftes Speichern und Anzeigen auf Nicht-Google-Karten |
| E14 | **Quellen pro POI mitführen** (`sources[]`), Attribution im UI | Lizenzpflicht bei ODbL und CC-BY-SA; die App ist öffentlich erreichbar, damit greift Share-alike ab Tag 1 |

---

## 3. Datenquellen

### 3.1 Europaweit tragend — alle ohne Key

| Quelle | Liefert | Lizenz |
|---|---|---|
| **OpenStreetMap** (Overpass) | Objekt, Typ, Koordinaten, Öffnungszeiten, Höhe | ODbL-1.0, Attribution Pflicht |
| **Wikidata** (SPARQL) | Baujahr (P571), Bauherr/Architekt (P84), Denkmalstatus (P1435), UNESCO, Höhlenmaße, Bild (P18) | CC0 |
| **Wikipedia / Wikivoyage** | Erzähltext | CC-BY-SA |
| **Wikimedia Commons** | Bilder | je Datei |
| **Wikipedia-Pageviews** | Popularitätssignal für `crowdLevel` | frei |
| **Open-Meteo** | Wetter (nur online) | frei |

Wikidata ist der Schlüssel zum Inhaltsanspruch: es ist **abfragbar**, wie OSM es nicht ist
— „alle Burgen in diesem Gebiet mit Baujahr" beantwortet nur Wikidata. Es speist auch die
Zeitleiste. Wikivoyage ist unterschätzt: reiseorientierte Beschreibungen mit Koordinaten,
genau im gewünschten Ton.

### 3.2 Overpass-Abfrage

Für das Themenspektrum relevant, jeweils **`nwr[...]`** statt `node[...]`:

```
historic=castle|ruins|fort|archaeological_site|memorial|city_gate|mine
natural=cave_entrance|peak|saddle|waterfall|spring|glacier|water
geological=outcrop|palaeontological_site|volcanic_vent
man_made=mineshaft|adit
tourism=viewpoint|attraction|museum|artwork|alpine_hut
leisure=nature_reserve
# Modus "praktisch":
amenity=restaurant|cafe|bar|marketplace|drinking_water|pharmacy|toilets|fuel
shop=bakery|cheese|greengrocer|supermarket
```

> **Regeln:** `nwr` statt `node`, sonst fehlen Seen (Way), Gletscher (Way),
> Schutzgebiete (Relation) und alles, was als Gebäude erfasst ist. `out center tags;`
> macht daraus Punktgeometrie. `timeout:180`. Pro Tag-Gruppe getrennt abfragen und in
> `pipeline/.cache/` zwischenspeichern — das liefert nebenbei die Trefferzahl je Gruppe.
> Overpass ist eine Gemeinschaftsressource: maximal ein Lauf je Gebiet und Nacht.

### 3.3 Optional, regional

Nur einsetzen, wo ein Land nachweislich zu dünn ist: DATAtourisme (FR — Zugang über den
täglichen Bulk-Flux des „diffuseur", nicht über eine paginierte REST-API), refuges.info
(FR/Alpen/Pyrenäen), nationale Denkmallisten (FR „POP"/Mérimée offen, DE pro Bundesland
verstreut), Höhlenkataster (fragmentiert, oft absichtlich geschlossen — Höhlenschutz).

> Vor der Umsetzung jeder Quelle: **Doku ziehen und Parameter verifizieren.** Die hier
> genannten Endpunkte sind Stand Juli 2026.

---

## 4. Datenmodell

`shared/schema.ts` — Nuxt 4 stellt `shared/` mit `#shared`-Alias bereit. Das Frontend
importiert nur den **Typ** (`import type`), damit Zod nicht ins Client-Bundle wandert;
validiert wird an der Pipeline-Grenze.

```ts
export const Poi = z.object({
  id: z.string(),                        // "osm:node/123456" | "wd:Q4115712"
  nameLocal: z.string(),
  nameDe: z.string().nullable(),
  nameEn: z.string().nullable(),
  mode: z.enum(['entdecken', 'praktisch']),
  cat: Category,
  themes: z.array(z.enum(['geschichte', 'hoehlen', 'bergbau'])),
  lat: z.number(), lng: z.number(),
  elevation: z.number().nullable(),
  elevationSource: z.enum(['osm', 'dem', 'wikidata']).nullable(),
  inception: z.number().nullable(),      // Wikidata P571 → Zeitleiste
  epoch: Epoch.nullable(),               // abgeleitet aus inception
  openingStatus: z.enum(['open','closing-soon','closed','always','unknown']),
  openingHours: z.string().nullable(),   // OSM-Syntax, roh
  seasonMonths: z.array(z.number().int().min(1).max(12)),
  rainproof: z.enum(['indoor', 'sheltered', 'no']),
  crowdLevel: z.enum(['geheimtipp', 'bekannt', 'postkarte']),
  summary: z.string().nullable(),
  summarySource: z.enum(['wikipedia','wikivoyage','generated']).nullable(),
  image: Image.nullable(),               // url + Urheber + Lizenz
  walkMinutes: z.number().nullable(),
  ascent: z.number().nullable(),
  sacScale: z.string().nullable(),
  tags: z.array(z.string()),
  url: z.string().url().nullable(),
  wikidataId: z.string().nullable(),
  sources: z.array(Source).min(1),       // id + ref + license
})
```

**Roh mitführen, abgeleitetes im Frontend rechnen** — `effort`, `rainproof`,
„heute begehbar", `epoch` aus `walkMinutes`/`ascent`/`sacScale`/`inception`/`seasonMonths`.
Dann ist jede Schwelle ohne ETL-Lauf justierbar. In der Pipeline bleibt nur, was Netz
kostet: Höhen, Texte, Bilder, Scores.

`meta.json` trägt `schemaVersion`, Zähler je Quelle, Attributionstexte und den Stand.
Ohne Versionsfeld brechen Feldumbenennungen hinter einem Service Worker stumm.

---

## 5. Pipeline

```
fetch (parallel je Quelle, gecacht)
  └─ normalize   Rohdaten je Quelle auf das Schema abbilden
      └─ dedupe  quellenübergreifend zusammenführen
          └─ enrich   Höhe, Wiki-Text, Bild, Tags, Epoche
              └─ narrate  fehlende Texte aus Fakten bilden (Rolle A, §8)
                  └─ score  crowdLevel aus Pageviews
                      └─ emit  + Zod-Validierung
```

Jeder Schritt schreibt sein Zwischenergebnis und ist einzeln wiederholbar
(`pnpm pipeline --from=dedupe`). Gebiete sind **Konfiguration, nicht Code**:

```ts
// pipeline/regions/valmeinier.ts
export default defineRegion({
  id: 'valmeinier',
  label: 'Valmeinier',
  center: { lat: 45.1832, lng: 6.4823 },
  radiusKm: 60,                    // BBOX wird daraus berechnet, nicht hart geschrieben
  bias: { south: 1.4, west: 1.2 }, // Talverlauf: nach Süden weiter, nach Norden knapper
})
```

### 5.1 Dedupe

Reihenfolge, erster Treffer gewinnt:

1. **Harte Identität:** gleiche `wikidataId` → zusammenführen
2. **Distanzband + Name:** ≤ 100 m für punktförmige, ≤ 400 m für Flächenobjekte; die
   nötige Namensähnlichkeit steigt mit der Distanz (nah 0,80 genügt, fern 0,95)
3. Sonst getrennt

**Niemals über `cat` hinweg verschmelzen.** Das Gattungswort (`lac`, `chalet`, `refuge`)
ist Typsignal, nicht Rauschen — es zu strippen macht aus „Chalet des Cerces" und
„Lac des Cerces" ein Objekt. Feldpriorität pro Feld, nicht „letzte Quelle gewinnt":

| Feld | Priorität |
|---|---|
| `nameLocal` | OSM → Wikidata |
| `openingHours` | OSM |
| `elevation` | OSM `ele` → Höhenmodell → Wikidata |
| `summary` | Wikipedia → Wikivoyage → generiert |
| `inception` | Wikidata |
| `image` | Commons → Wikidata |

`sources[]` sammelt **alle** beteiligten Quellen. Die Pipeline schreibt zusätzlich einen
`dedupe-report.json` mit jeder Verschmelzung und jedem Beinahe-Fall, damit 50 Fälle in
fünf Minuten durchsehbar sind.

### 5.2 Öffnungszeiten

Fünf Zustände, nicht drei: `open` · `closing-soon` (< 45 min) · `closed` (mit Grund) ·
`always` (frei zugänglich, kein Tag nötig) · **`unknown`** (Tag erwartbar, aber nicht
vorhanden).

`unknown` ist im ländlichen OSM der **Normalfall**, nicht der Rand. Der Filter braucht
deshalb einen expliziten Umgang damit (Schalter „unbekannte einschließen", Standard: ja)
und muss die Zahl nennen: „12 offen · 37 ohne Angabe". Ein Filter, der ein Drittel der
Orte lautlos verschluckt, ist schlimmer als kein Filter.

Auswertung mit `opening_hours` (npm), Zeitzone der Region. Für Feiertage (`PH`) braucht
die Bibliothek ein Nominatim-artiges Ortsobjekt (`{lat, lon, address:{country_code, state}}`),
sonst werden `PH`-Regeln stumm ignoriert.

### 5.3 crowdLevel

Drei Stufen: `geheimtipp` · `bekannt` · `postkarte`. Aus **Wikipedia-Pageviews**
(Monatsmittel, keyfrei) plus unabhängigen OSM-Signalen (Parkplatz im Umfeld,
Wanderrouten-Relation, `tourism=attraction`). Keine 0–100-Skala, kein Prozentbalken —
die Daten tragen diese Präzision nicht.

### 5.4 Abnahme

Zod-Parse grün · Zähler je Kategorie innerhalb von Ober- **und** Untergrenze (die Abfrage
überproduziert `praktisch` sonst massiv) · keine Duplikate laut Regel 2 · jeder POI hat
mindestens eine Quelle mit Lizenz · jeder POI hat einen Text mit erkennbarem
`summarySource`.

---

## 6. Backend und Datenbeschaffung

### 6.1 Grundregel

**Die Berechnung braucht große Daten, das Ergebnis ist winzig.** Gemessen an den ersten 790
POIs: 474 kB roh, **31 kB gzip**, 1,6 ms parsen, 0,08 ms filtern. Auf 3 000 POIs
hochgerechnet ~120 kB gzip — Faktor 10 bis 20 unter der Zielmarke von 1–2 Sekunden. Das
Nadelöhr ist die Karte, nicht die Daten. Das alte Budget von 800 kB gzip war weit zu
pessimistisch.

### 6.2 Datenbeschaffung: Geofabrik + osmium

Drei Schritte je Land, auf dem Server:

```bash
curl -o /tmp/austria.pbf https://download.geofabrik.de/europe/austria-latest.osm.pbf
osmium tags-filter /tmp/austria.pbf $(TAGS) -o data/austria-poi.pbf
rm /tmp/austria.pbf        # Rohdatei sofort weg
```

`rm` direkt nach dem Filtern ist der Kern: **es braucht nie Platz für alle Länder
gleichzeitig, nur für das größte einzeln.** Spitzenbedarf ~5 GB (Deutschland oder
Frankreich), gefiltertes Ergebnis danach ~90 MB je Land. Ein 40-GB-Server trägt Deutschland,
Frankreich, Italien und Österreich bequem.

Streamen ohne Zwischendatei geht nicht: `tags-filter` muss zweimal über die Daten, um die
von Flächen referenzierten Knoten mitzunehmen.

**Was osmium nicht liefert:** Overpass rechnet mit `out center` den Flächenmittelpunkt.
Bei osmium kommt die echte Geometrie, der Mittelpunkt wird in der Pipeline berechnet.

| Land | `.osm.pbf` | nach Filter (Schätzung) |
|---|---|---|
| Österreich | ~0,8 GB | ~20 MB |
| Italien | ~2 GB | ~40 MB |
| Frankreich | ~4,5 GB | ~80 MB |
| Deutschland | ~4,5 GB | ~90 MB |

### 6.3 Auslösen: Makefile, Timer, Admin-Seite

`make import COUNTRY=austria` — per SSH oder als wöchentlicher systemd-Timer. Jeder Lauf
schreibt seinen Zustand nach `public/data/status.json`: welche Länder liegen vor, von wann,
wie groß, was ist gescheitert. Die App zeigt das an; die Admin-Seite kann Läufe auslösen.

### 6.4 Was auf dem Server läuft

| Aufgabe | Weg |
|---|---|
| Frontend und API | ein Nitro-Prozess (in Nuxt enthalten) — kein zweiter Dienst, keine CORS, eine Domain |
| Datenbank | Postgres im Container: Konten, Sessions, verschlüsselte Zugangsdaten, Antwort-Cache |
| POIs nach Bbox (v3) | PostGIS, gefüllt aus den lokalen `.pbf`-Auszügen — nicht aus Overpass |
| Karte | fremde Vektorquelle direkt im Client |
| Höhen | OSM `ele` zuerst, API nur als Rückfall |
| KI-Aufrufe | Nitro-Endpunkt; Zugangsdaten des Nutzers werden nur für den Aufruf entschlüsselt |

> Open-Meteos Höhenmodell ist Copernicus GLO-90 und mittelt 90-m-Zellen — es unterschätzt
> Gipfel systematisch. Für `cat === 'aussicht'` gilt ausschließlich OSM `ele`.

### 6.5 Stack

Angelehnt an die Partner-Projekte, mit zwei bewussten Abweichungen:

| | mathe-quiz | knora | hier |
|---|---|---|---|
| Laufzeit | Fastify | Hono | **Nitro** — schon vorhanden |
| ORM | Prisma | Drizzle | **Drizzle** — kein Engine-Binary, kein Generate-Schritt beim Deploy |
| Session | JWT im Local Storage | JWT im Bearer-Header | **httpOnly-Cookie** — nicht aus JavaScript lesbar. Sobald fremde API-Schlüssel im Spiel sind, ist ein von JavaScript lesbares Token der schlechtere Handel |
| Fremde Schlüssel | — | Spalte heißt `api_key_encrypted`, enthält Klartext | **AES-256-GCM**, Schlüsselmaterial aus Env |

Übernommen: Makefile mit deutscher Hilfe, `deploy.sh [branch] [host]`, Ablage unter
`/var/www/<projekt>`, getrennte Compose-Dateien für dev und prod, Rollen-Middleware,
Seed-Skript für den Admin-Nutzer.

---

## 7. Frontend

### 7.1 Design-Tokens

Aus `docs/mockup.html` nach `app/assets/css/tokens.css`, mit zwei Änderungen:

```css
--paper:#E6EAE3;  --surface:#FCFDFB;  --surface-2:#F1F4EE;
--ink:#16232C;    --ink-2:#4C5D67;    --ink-3:#64737B;   /* korrigiert */
--line:#D3DACF;   --line-2:#BFC8BC;
--cobalt:#1B5E8C; --contour:#B8763A;  --water:#7FA9C4;
--forest:#6E8F5E; --sun:#D9920D;
--photo:#1A2228;  --photo-2:#2B363D;                     /* neu: Fotoflächen */
--eff-green:#2E8B4F; --eff-blue:#1B5E8C; --eff-red:#BE3A2B; --eff-black:#16232C;
```

- **`--ink-3` korrigiert.** Der Mockup-Wert `#8B9AA1` ergibt auf `--surface` ~2,9:1 und
  fällt damit durch WCAG AA (4,5:1), knapp auch durch AA-Large. Die Farbe trägt echte
  Information: Kategorielabels, Trefferzahlen, Erklärtexte unter Schaltern, Skalen,
  Attribution. `#64737B` erreicht ~4,8:1.
- **Fotoflächen neu.** Galerie und Bildkopf brauchen neutrale dunkle Flächen, damit
  Bilder nicht flau auf Kartenpapier stehen und Ränder nicht sichtbar werden.

Schriften: **Saira Condensed** (Beschriftungen, versal, gesperrt), **Public Sans** (Text),
**IBM Plex Mono** (Messwerte). **Selbst hosten** — der Mockup lädt sie von Google Fonts,
das ist eine Mockup-Ausnahme und keine Vorlage.

Radius 5 px, Chips 999 px. Anspruch über die Pistenskala, nicht über Sternchen.

### 7.2 Layout und Navigation

Umbrüche über **Container-Queries** am App-Wrapper, nicht über Media-Queries — dieselbe
Komponente funktioniert in Sidebar, Vollbild und Mockup-Rahmen.

**Ein Ergebnisraum, vier Linsen** über derselben Treffermenge:
`LensMap` · `LensList` · `LensGallery` · `LensTimeline`. Umschalter, keine vier
Navigationspunkte.

**Zwei eigene Einstiege:** Routen, Merkliste.

**Filterschiene:** Modus (Entdecken/Praktisch), Kategorie, Themen, Epoche, Anspruch,
Umkreis, Schalter (offen / regenfest / heute begehbar), Andrang.

**Ortsdetails als Panel über der Karte** — Auswahl steckt in der URL (`?ort=…`), nicht im
Komponentenzustand. Damit ist sie teilbar, der Zurück-Button schließt das Panel, und die Karte
behält Ausschnitt und Zoom. Escape schließt ebenfalls. Auf dem Handy wird daraus ein Sheet von
unten. Bewusst **kein Modal**: die Karte daneben bleibt bedienbar, deshalb `role="region"` und
keine Fokusfalle — im Mockup war es ein `role="dialog"` ohne alles, was das bedeutet.
Alte `/ort/<id>`-Adressen leiten auf die Auswahl um.

**Kartenausschnitt** folgt in dieser Rangfolge (E17):

1. Freigegebener Standort — wer „mein Standort" drückt, will dorthin
2. Gewählter Ort — aber nur schwenken, wenn er hinter dem Panel oder außerhalb liegt
3. Trefferausschnitt (`fitBounds`), auch bei Filterwechsel: schaltet man auf „Höhlen", geht
   die Karte dorthin, wo die Höhlen sind

Ein fester Zoom auf die Gebietsmitte war falsch — er hatte nichts damit zu tun, wo die Treffer
liegen.

### 7.3 Zeitleiste als Signaturelement

Das Höhenband im Mockup war **Anzeige und Filter in einem** — die beste Idee im Entwurf.
Europaweit hat es ein Problem: in der Maurienne brillant, in Flandern sinnlos.

Die Zeitleiste ist dasselbe Prinzip auf der Zeitachse und funktioniert überall — jede
Region hat Geschichte, nicht jede hat Relief. Sie erbt die Rolle des Signaturelements;
das Höhenband bleibt, wo es trägt, und klappt unter ~600 m lokalem Höhenunterschied ein.

Beide brauchen dieselbe Bedienung, die dem Mockup fehlt: zwei `role="slider"`,
`tabindex="0"`, `aria-valuemin/max/now/valuetext`, Pfeiltasten (±50 m bzw. ±10 Jahre),
`Home`/`End`, und `pointercancel` neben `pointerup`.

### 7.4 Filter-State in der URL

```
/?mode=entdecken&cat=kultur&thema=geschichte&epoche=1500-1900&open=1&unknownHours=1
 &rain=0&umkreis=45&alt=1400-2000&crowd=bekannt&q=fort&lens=karte
```

Kurze Schlüssel, Defaults nicht in die URL, defensives Parsen (unbekannte Werte ignorieren
statt werfen). Jeder Ort hat zusätzlich `/ort/<id>` als eigenständig aufrufbare Adresse.

### 7.5 Leerzustand

Nennt den **verantwortlichen** Filter und bietet die Lockerung an — berechnet, nicht
geschrieben: prüfen, welcher *einzelne* Filter gelockert die meisten Treffer bringt, und
genau den anbieten. Nicht „keine Ergebnisse".

### 7.6 Offline

- Service Worker: App-Shell, Schriften, Icons im Precache
- Gelesene Orte und ihre Bilder bleiben im Cache lesbar
- POI-Daten `StaleWhileRevalidate` — offline verfügbar, holt Neues wenn Netz da ist
- Wetter und Chat sind online-optional: fehlt das Netz, werden sie **deaktiviert mit
  Hinweis** angezeigt statt zu verschwinden
- Letzte Wettervorhersage in IndexedDB **mit Altersangabe** — drei Stunden alt ist weit
  besser als nichts
- Merkliste in IndexedDB, mit Name und Koordinate als Rückfall (OSM-IDs wechseln beim
  Löschen und Neuanlegen eines Objekts)

---

## 8. AI-Rollen

Fünf Rollen, alle über **verifizierten** Daten. Nicht als Datenquelle aus dem Gedächtnis:
Koordinaten auf Orte abzubilden ist Nachschlagen, nicht Erinnern — ohne Werkzeug erfindet
ein Modell genau bei den obskuren Orten, und obskur ist das Wertversprechen.

| | Rolle | Wo | Erfindungsrisiko |
|---|---|---|---|
| A | **Erzähler** — zwei Sätze aus übergebenen Fakten; füllt Orte ohne Quelltext | `pipeline/steps/narrate.ts`, einmalig je POI, dauerhaft gecacht | keins — Ausgabe ist von den Fakten begrenzt |
| B | **Kurator** — wählt aus einer geschlossenen Liste echter POIs | `server/api/curate.post.ts` | strukturell unmöglich |
| C | **Rechercheur** — Websuche; **jeder Fund muss gegen OSM/Wikidata auf Name + Koordinate auflösen**, sonst verworfen | Pipeline-Schritt, v3 | mechanisch gefiltert |
| D | **NL-Suche** — Freitext → Filterzustand | `server/api/nlq.post.ts` | keins |
| E | **POI-Chat** — tiefere Fragen zu *einem* Ort | `server/api/chat.post.ts` | **höchstes**, siehe unten |

### 8.1 Rolle A — Erzähler

Bekommt OSM-Tags, Wikidata-Fakten und, wo vorhanden, den Wikipedia-Auszug übergeben und
formuliert daraus zwei Sätze. Kann nicht erfinden, weil die Fakten mitkommen. Muster:
„Trinkwasserbrunnen am Weiler Le Mollard, 1 490 m — letzte sichere Füllstelle vor dem
Aufstieg zum Thabor." Max 180 Zeichen, keine Marketingfloskeln. `summarySource` hält fest,
ob der Text aus einer Quelle stammt oder gebildet wurde; das UI weist es aus.

### 8.2 Rolle E — POI-Chat

Startet mit den strukturierten Fakten, dem Wikipedia-Auszug und den Wikidata-Aussagen als
Kontext; Websuche für alles darüber hinaus. Das Risiko ist höher als bei A, weil eine
freie Frage („gab es hier Kämpfe?") zum Antworten aus dem Gedächtnis verleitet, wenn der
Kontext schweigt. Gegenmittel: Pflicht-Fundstelle, und **„das sagen die Quellen nicht" ist
eine gültige und erwünschte Antwort.**

Technische Form:

- Modell `claude-opus-5`, adaptives Denken (auf Opus 5 standardmäßig an)
- Werkzeug `web_search_20260209` mit `max_uses` — dynamische Filterung ist eingebaut,
  `code_execution` **nicht** zusätzlich deklarieren
- Wikipedia-Auszug als `document`-Block mit `citations: {enabled: true}` → zeichengenaue
  Belege in der Antwort
- Prompt-Caching auf Systemprompt + POI-Dossier (Mindestlänge 512 Token auf Opus 5)
- Streaming fürs UI

**Drei Fallen:** Zitate sind inkompatibel mit `output_config.format` (400) → Antworten
bleiben Prosa · `stop_reason` prüfen, **bevor** `content` gelesen wird · `pause_turn`
behandeln, sonst bricht eine lange Suchschleife stillschweigend ab und liefert eine
abgeschnittene Antwort ohne Fehler.

### 8.3 Der Antwort-Cache ist der Wachstumsmechanismus

Antworten werden pro (POI-ID, normalisierte Frage) gecacht. Die Fragen zu einem Bauwerk
sind zum großen Teil **dieselben** — wer hat es gebaut, wann, kann man rein. Der Cache
macht sie sofort, senkt die Grenzkosten auf ~null und wächst zu einer geprüften
Wissensschicht heran, die Rolle A speisen kann.

### 8.4 Kosten und Deckel

| Posten | Familie | Öffentlich (1 000 Nutzer) |
|---|---|---|
| OSM, Wikidata, Wikipedia, Commons, Open-Meteo, Karte | 0 | 0 bis Fair-Use greift |
| Rolle A, einmalig je Gebiet (~3 000 POIs) | 4–21 $ je Modell, halbiert über Batch-API | dito, einmalig |
| Rollen B/D | Cent-Beträge, cachebar | cachebar je Gebiet + Filter |
| **Rolle E (Chat)** | Cent-Beträge/Monat | **~250 $/Mon. bei Opus, ~90 $ bei Sonnet** — der einzige echte Posten |

Deckel: IP-Rate-Limit, `max_uses` je Frage, Antwort-Cache, Kostenobergrenze fail-closed.

---

## 9. Umsetzung in Stufen

### v1 — Ein Gebiet, online, lesbar
- [x] Nuxt 4, TS strict, ESLint, pnpm · `shared/schema.ts` · `tokens.css` · Schriften selbst hosten
- [x] Impressum, Datenschutz, Datenquellen (§11) — Betreiberangaben aus Env, Entwurfshinweis
- [x] `pipeline/regions/` als Konfiguration, BBOX aus Zentrum + Radius berechnet
- [x] `sources/osm.ts` (Overpass) **und** `sources/osmium.ts` (Länderarchiv) hinter einer
      quellenneutralen Zwischenform · `scripts/import-country.sh` · `scripts/extract-region.sh`
- [x] `useDataSource` mit `LocalSource` · `useFilters` mit URL-Spiegelung
- [x] `FilterRail` · `LensMap` (MapLibre auf fremder Vektorquelle) · `LensList` · `PoiPanel`
- [x] `openingHours` mit fünf Zuständen und Zähler im UI · Suche akzentinsensitiv
- [x] Leerzustand als Rechnung — nennt den verantwortlichen Filter
- [x] Standortfreigabe, ausschließlich im Speicher
- [x] Playwright-Smoke-Test (9) · Einheitentests Flächenmittelpunkt (6)
- [ ] **`wikidata.ts` · `wikipedia.ts` · `commons.ts`** — Texte, Bilder, Baujahre
- [ ] **`steps/narrate.ts`** (Rolle A) · `score.ts` mit Pageviews
- [ ] **Marker-Clustering** (O7)
- [ ] `LICENSE` (Code MIT, `public/data/` ODbL)
- **Fertig, wenn:** ein Gebiet vollständig lesbar ist, jeder Ort Text und Quelle mit
  Lizenz hat, Filter- und Ort-URLs teilbar sind

  Stand: Gerüst, Daten und Bedienung stehen; **die inhaltliche Schicht fehlt**
  (0 von 790 Orten mit Text, Bild oder Baujahr).

### v2 — Chat und Kurator
- [ ] `server/api/chat.post.ts` (Rolle E) mit Websuche, Zitaten, Streaming, Antwort-Cache
- [ ] `PoiChat.vue` in der Leseansicht, mit Belegen
- [ ] `curate.post.ts` (Rolle B) · `nlq.post.ts` (Rolle D)
- [ ] IP-Rate-Limit, Kostendeckel fail-closed
- **Fertig, wenn:** Fragen mit nachprüfbaren Belegen beantwortet werden und der Cache greift

### v3 — Europa
- [ ] `server/api/pois.get.ts` mit Bbox · PostGIS Lazy Cache · `RemoteSource` im Adapter
- [ ] Gebietswahl bzw. Standortbezug im UI
- [ ] Rolle C mit Pflicht-Verifikation
- **Fertig, wenn:** ein beliebiger Ort in Europa Treffer liefert, ohne Vorbereitung

### v4 — Restliche Linsen, Einstiege, Offline
- [ ] `LensGallery` · `LensTimeline` als Signaturelement, tastaturbedienbar
- [ ] `ElevationBand` portiert plus ARIA/Tastatur, mit Relief-Schwelle
- [ ] Themen-Kartenlayer · Routen (über Rolle B) · Merkliste
- [ ] Service Worker, Wetter mit Altersangabe, Leerzustand als Mechanismus
- **Fertig, wenn:** alle vier Linsen über derselben Treffermenge arbeiten

### Später
Geologie als Layer (EGDI/OneGeology, WMS `GetFeatureInfo`) · Isochronen statt Luftlinie ·
regionale Zusatzquellen · gemeinsame Merkliste als Raum mit Zufalls-ID · IGN-Höhen über
`data.geopf.fr`.

---

## 10. Konventionen

- **Zod validiert an jeder Grenze.** Rohdaten nie ungeprüft weiterreichen.
- **Kein `localStorage` für Nutzdaten** — IndexedDB für Merkliste und Wettercache.
- **Deutsch im UI, Englisch im Code.** Ortsnamen bleiben lokal, nicht übersetzen —
  Fallback-Kette `nameDe → nameEn → nameLocal` nur für die Anzeige.
- **Kein CSS-Framework.** Tokens plus Komponenten-Styles, wie im Mockup.
- **Ein Belang pro Komponente.** Filtern gehört in Composables, nicht in Vue-Dateien.
- **Quellenangaben nie wegoptimieren**, auch nicht beim Zusammenführen von Duplikaten.
- **Abgeleitete Felder ins Frontend**, solange sie keinen externen Abruf brauchen.
- **Keine API-Keys im Client.** Alles Keypflichtige läuft über einen Nitro-Endpunkt.

### Fallen, die am Gebauten aufgetreten sind

Nicht Theorie — jede hat Zeit gekostet und ist deshalb hier festgehalten:

| Falle | Was passierte |
|---|---|
| **`curl` sieht Client-Fehler nicht** | Ein fehlgeschlagener Import (MapLibre ohne Default-Export) ließ das Server-Rendering unberührt: HTTP 200 mit korrekten Treffern, während der Browser bei der Hydration mit 500 abstürzte. Deshalb ist der Playwright-Test nicht optional und prüft Konsolenfehler so hart wie Inhalt |
| **MapLibre 6 hat keinen Default-Export** | Nur benannte Exporte (85). `import maplibregl from 'maplibre-gl'` scheitert erst im Browser |
| **MapLibre braucht `optimizeDeps.exclude`** | Vites Vorbündelung erzeugt `maplibre-gl.js`, aber nicht das referenzierte `maplibre-gl-worker.mjs`. Der 404 verhindert, dass `map.on('load')` je feuert: Canvas in richtiger Größe, aber keine Kacheln und keine Marker |
| **Marker nicht bei Auswahl neu bauen** | Alle 400 Marker wurden mitten in der laufenden Animation entfernt und neu gesetzt — Karte und Marker verrutschten sichtbar gegeneinander. Richtig ist, nur die CSS-Klasse umzuhängen |
| **Statische Dateien brauchen beim SSR eine absolute URL** | `$fetch('/data/…')` landet mit relativem Pfad im Vue-Router (`No match found for location`), und die Seite rendert stumm den Fehlerzweig |
| **`opening_hours` verlangt `state` als Pflichtfeld** | Im Nominatim-Objekt; ein leerer String ist richtig, dann greifen die Feiertagsregeln auf Landesebene |
| **Hydrations-Rennen** | Der Knopf ist im Server-HTML sichtbar, bevor Vue den Handler angehängt hat. Betrifft auch sehr schnelle Nutzer |
| **`boundary=protected_area` ist als POI falsch** | Zog Nationalpark-Multipolygone, lief minutenlang in Overpass-Timeouts — und ein Schutzgebiet ist eine Fläche, kein Ort, den man besucht |
| **Geofabrik baut täglich neu** | Wird die `-latest`-Datei mitten im Transfer ersetzt, passt die Prüfsumme nicht zu den geladenen Bytes. Teildatei muss weg, sonst setzt `--continue-at` auf gemischten Bytes auf |

### Tests

Fünf reichen und decken das Risiko ab:

| Test | Deckt ab |
|---|---|
| Zod-Parse der emittierten Daten als CI-Schritt | stille Schemabrüche |
| Dedupe-Golden-Files, ~20 Paare (soll / soll-nicht) | §5.1 |
| `useFilters` URL-Roundtrip (Property-Test) | Teilbarkeit, Zurück-Button |
| `useOpeningHours`-Tabelle, ~15 echte Strings inkl. Mittagspause und `PH` | der fehleranfälligste Code im Frontend |
| Playwright-Smoke: laden → filtern → URL teilen → neu laden → identische Treffer | Integration |

Dazu `ci.yml` mit `typecheck`, `lint`, `build`.

---

## 11. Recht: Attribution, Impressum, Datenschutz

Die App ist **öffentlich erreichbar**. Damit gilt:

### 11.1 Attribution

Im UI erreichbar, nicht nur im Impressum:

```
Kartendaten © OpenStreetMap-Mitwirkende, ODbL 1.0
Kontext und Fakten: Wikidata (CC0)
Beschreibungen: Wikipedia / Wikivoyage, CC BY-SA
Bilder: Wikimedia Commons, Lizenz je Datei ausgewiesen
Basiskarte: <Anbieter>
Wetter: Open-Meteo
```

Zusätzlich pro POI im Detail die konkreten Quellen mit Lizenz. Bei ODbL greift für
abgeleitete Datenbanken die **Share-alike-Pflicht** — die POI-Daten liegen in `public/`
einer öffentlich ausgelieferten Seite und sind damit per Konstruktion veröffentlicht.
Lizenzsplit: Code MIT, `public/data/` ODbL, je eigene `LICENSE`-Datei. CC-BY-SA-Textfelder
bleiben pro POI attribuiert und werden nicht in die Gesamtdatenbank relizenziert.

### 11.2 Impressum und Datenschutz

Beide erreichbar über einen Footer auf jeder Seite: `/impressum`, `/datenschutz`.

Betreiberangaben kommen aus Umgebungsvariablen mit Platzhalter-Fallback
(`NUXT_PUBLIC_LEGAL_*`), damit keine personenbezogenen Daten im Repository liegen. Solange
Platzhalter aktiv sind, blendet die Seite einen deutlichen Entwurfshinweis ein.

Die Datenschutzerklärung muss die **tatsächlichen** Verhältnisse dieser App beschreiben —
sie unterscheidet sich deutlich von einer kontobasierten Anwendung:

- **Keine Konten, keine Registrierung, kein Passwort, kein Tracking.**
- **Lokal im Browser, verlässt das Gerät nicht:** Merkliste (IndexedDB), letzte
  Wettervorhersage, Spracheinstellung.
- **Empfänger, an die tatsächlich Daten gehen** — das ist der Kern der Erklärung:
  - der **Kartenanbieter** erhält bei jedem Kartenausschnitt die IP-Adresse
  - **Anthropic** erhält die im Chat gestellte Frage samt dem Kontext zum betreffenden Ort
  - **Open-Meteo** erhält die abgefragten Koordinaten
  - der **Hoster** verarbeitet technische Verbindungsdaten
- **Standortfreigabe** nur nach ausdrücklicher Erlaubnis, wird nicht gespeichert und nicht
  übertragen.
- **Serverlogs** mit klarer, kurzer Aufbewahrungsfrist.
- Rechtsgrundlagen: Art. 6 Abs. 1 lit. b für die angeforderte Funktion,
  lit. f für den sicheren Betrieb.

---

## 12. Offene Entscheidungen

| # | Frage | Nötig ab |
|---|---|---|
| O7 | **Marker-Clustering.** Bei 400 Markern in dichter Lage überdecken sich die Pins; der gewünschte Ort ist nicht zuverlässig anklickbar. Braucht eine `symbol`-Ebene mit Clustering statt DOM-Marker | **v1, offen** |
| O1 | Kartenanbieter endgültig (OpenFreeMap keyfrei vs. MapTiler/Stadia mit Key) | v1 |
| O2 | Modell für Rolle A bei 3 000 Texten je Gebiet — Opus, Sonnet oder Haiku | v1 |
| O3 | Modell und Deckel für Rolle E, abhängig vom erwarteten Nutzerkreis | v2 |
| O4 | Tag-Vokabular: welche Tags braucht die App wirklich? | v1 |
| O5 | Höhen: Open-Meteo (grob) oder IGN/Copernicus (genauer) für Nicht-Gipfel | v3 |
| O6 | Zweitgebiet zum Prüfen der Europafähigkeit — welche Region? | v3 |
