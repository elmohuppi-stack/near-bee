/**
 * Repère — Datenmodell. Eine Quelle der Wahrheit für Pipeline und Frontend.
 *
 * Das Frontend importiert hieraus nur den **Typ** (`import type { Poi }`), nicht
 * die Zod-Objekte — sonst wandert der Validator ohne Nutzen ins Client-Bundle.
 * Validiert wird an der Pipeline-Grenze (docs/PLAN.md 4, 10).
 */
import { z } from 'zod'

/** Version des Datenformats. Erhöhen, sobald ein Feld umbenannt oder entfernt
 *  wird — ohne dieses Feld brechen Umbenennungen hinter einem Service Worker
 *  stumm (docs/PLAN.md 4). */
export const SCHEMA_VERSION = 1

// ── Aufzählungen ─────────────────────────────────────────────────────────────

/** Zwei Modi statt einer Liste: Entdecken will Tiefe und wenige Treffer,
 *  Praktisch will Vollständigkeit und Nähe (docs/PLAN.md E3). */
export const Mode = z.enum(['entdecken', 'praktisch'])
export type Mode = z.infer<typeof Mode>

export const Category = z.enum([
  'aussicht', // Gipfel, Cols, Panoramen
  'natur', // Seen, Wasserfälle, Schluchten, Schutzgebiete
  'kultur', // Forts, Burgen, Kirchen, Museen, Ausgrabungen
  'huette', // Refuges, Cabanes, Gîtes
  'essen', // Restaurants, Bäckereien, Bars
  'alltag', // Märkte, Trinkwasser, Apotheken, Spielplätze
])
export type Category = z.infer<typeof Category>

export const Theme = z.enum(['geschichte', 'hoehlen', 'bergbau'])
export type Theme = z.infer<typeof Theme>

/** Epochen für den Zeitleisten-Filter. Abgeleitet aus `inception`, nicht
 *  gepflegt — die Grenzen stehen in `epochOf()`. */
export const Epoch = z.enum([
  'vorgeschichte', // bis 800 v. Chr.
  'antike', // 800 v. Chr. – 500
  'mittelalter', // 500 – 1500
  'neuzeit', // 1500 – 1800
  'industrie', // 1800 – 1918
  'moderne', // ab 1918
])
export type Epoch = z.infer<typeof Epoch>

/** Anspruch über die Pistenskala, nicht über Sternchen (docs/PLAN.md 7.1). */
export const Effort = z.enum(['green', 'blue', 'red', 'black'])
export type Effort = z.infer<typeof Effort>

/**
 * Fünf Zustände, nicht drei. `unknown` ist im ländlichen OSM der Normalfall
 * und darf weder wie `closed` noch wie `always` behandelt werden — ein Filter,
 * der ein Drittel der Orte lautlos verschluckt, ist schlimmer als kein Filter
 * (docs/PLAN.md 5.2).
 */
export const OpeningStatus = z.enum([
  'open',
  'closing-soon', // schließt in < 45 min
  'closed',
  'always', // frei zugänglich, kein Tag nötig
  'unknown', // Tag erwartbar, aber nicht vorhanden
])
export type OpeningStatus = z.infer<typeof OpeningStatus>

/** Regenfest ist nicht dasselbe wie drinnen: die Kasematten eines Forts, ein
 *  überdachter Markt und ein Brunnen zwei Minuten vom Parkplatz liegen
 *  dazwischen. */
export const Rainproof = z.enum(['indoor', 'sheltered', 'no'])
export type Rainproof = z.infer<typeof Rainproof>

/** Drei Stufen statt einer 0–100-Skala. Die Daten tragen keine feinere
 *  Präzision, und ein Prozentbalken würde welche behaupten (docs/PLAN.md 5.3). */
export const CrowdLevel = z.enum(['geheimtipp', 'bekannt', 'postkarte'])
export type CrowdLevel = z.infer<typeof CrowdLevel>

/** Woher der Text stammt. Wird im UI ausgewiesen, damit gebildete Texte als
 *  solche erkennbar sind (docs/PLAN.md 8.1). */
export const SummarySource = z.enum(['wikipedia', 'wikivoyage', 'generated'])
export type SummarySource = z.infer<typeof SummarySource>

export const ElevationSource = z.enum(['osm', 'dem', 'wikidata'])
export type ElevationSource = z.infer<typeof ElevationSource>

// ── Teilobjekte ──────────────────────────────────────────────────────────────

/** Quellennachweis. Nie wegoptimieren, auch nicht beim Zusammenführen von
 *  Duplikaten (docs/PLAN.md 10). */
export const Source = z.object({
  id: z.enum(['osm', 'wikidata', 'wikipedia', 'wikivoyage', 'commons']),
  ref: z.string(), // Original-ID bei der Quelle
  license: z.string(), // "ODbL-1.0" | "CC0-1.0" | "CC-BY-SA-4.0" | …
  url: z.url().nullable().default(null),
})
export type Source = z.infer<typeof Source>

/** Bild mit Urheber und Lizenz — Commons verlangt beides pro Datei. */
export const Image = z.object({
  url: z.url(),
  thumbUrl: z.url().nullable().default(null),
  author: z.string().nullable().default(null),
  license: z.string(),
  descriptionUrl: z.url().nullable().default(null),
})
export type Image = z.infer<typeof Image>

// ── POI ──────────────────────────────────────────────────────────────────────

export const Poi = z.object({
  /** Stabil und quellenpräfigiert: "osm:node/123456", "wd:Q4115712". */
  id: z.string().min(3),

  /** Ortsnamen bleiben lokal. Die Fallback-Kette nameDe → nameEn → nameLocal
   *  gilt nur für die Anzeige (docs/PLAN.md 10). */
  nameLocal: z.string().min(1),
  nameDe: z.string().nullable().default(null),
  nameEn: z.string().nullable().default(null),

  mode: Mode,
  cat: Category,
  themes: z.array(Theme).default([]),

  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),

  elevation: z.number().nullable().default(null),
  elevationSource: ElevationSource.nullable().default(null),

  /** Wikidata P571. Speist die Zeitleiste; negativ = v. Chr. */
  inception: z.number().int().nullable().default(null),

  openingHours: z.string().nullable().default(null), // OSM-Syntax, roh
  /** Vorberechnet für Sortierung und Zähler; das Frontend rechnet den
   *  tageszeitabhängigen Zustand aus `openingHours` selbst nach. */
  openingStatus: OpeningStatus,

  seasonMonths: z.array(z.number().int().min(1).max(12)).default([]),
  rainproof: Rainproof,
  crowdLevel: CrowdLevel,

  summary: z.string().max(400).nullable().default(null),
  summarySource: SummarySource.nullable().default(null),
  image: Image.nullable().default(null),

  /** Roh mitgeführt, damit `effort` im Frontend justierbar bleibt
   *  (docs/PLAN.md 4). */
  walkMinutes: z.number().nullable().default(null),
  ascent: z.number().nullable().default(null),
  sacScale: z.string().nullable().default(null),

  tags: z.array(z.string()).default([]),
  url: z.url().nullable().default(null),
  phone: z.string().nullable().default(null),
  wikidataId: z.string().nullable().default(null),

  sources: z.array(Source).min(1),
})
export type Poi = z.infer<typeof Poi>

// ── Region und Metadaten ─────────────────────────────────────────────────────

export const BBox = z.object({
  south: z.number(),
  west: z.number(),
  north: z.number(),
  east: z.number(),
})
export type BBox = z.infer<typeof BBox>

export const RegionMeta = z.object({
  id: z.string(),
  label: z.string(),
  center: z.object({ lat: z.number(), lng: z.number() }),
  bbox: BBox,
  /** Lokaler Höhenunterschied in Metern. Unter ~600 m klappt das Höhenband
   *  ein, weil es dort nichts aussagt (docs/PLAN.md 7.3). */
  relief: z.number().nullable().default(null),
  timezone: z.string().default('Europe/Paris'),
})
export type RegionMeta = z.infer<typeof RegionMeta>

export const Meta = z.object({
  schemaVersion: z.number().int(),
  generatedAt: z.string(),
  region: RegionMeta,
  counts: z.record(z.string(), z.number().int()),
  attribution: z.array(z.string()),
})
export type Meta = z.infer<typeof Meta>

export const PoiFile = z.array(Poi)

// ── Abgeleitetes ─────────────────────────────────────────────────────────────
// Bewusst hier und nicht in der Pipeline: solange nichts davon einen externen
// Abruf braucht, bleibt jede Schwelle ohne ETL-Lauf justierbar (docs/PLAN.md 4).

const EPOCH_BOUNDS: ReadonlyArray<readonly [Epoch, number]> = [
  ['vorgeschichte', -800],
  ['antike', 500],
  ['mittelalter', 1500],
  ['neuzeit', 1800],
  ['industrie', 1918],
]

/** Epoche aus dem Baujahr. `null` bleibt `null` — kein Raten. */
export function epochOf(inception: number | null): Epoch | null {
  if (inception === null) return null
  for (const [epoch, upperBound] of EPOCH_BOUNDS) {
    if (inception < upperBound) return epoch
  }
  return 'moderne'
}

/** Anspruch aus rohen Feldern. Reihenfolge: hartes Signal vor Schätzung. */
export function effortOf(poi: Pick<Poi, 'sacScale' | 'ascent' | 'walkMinutes'>): Effort {
  const sac = poi.sacScale
  if (sac === 'demanding_alpine_hiking' || sac === 'difficult_alpine_hiking') return 'black'
  if (sac === 'alpine_hiking') return 'red'
  if (sac === 'demanding_mountain_hiking') return 'red'
  if (sac === 'mountain_hiking') return 'blue'

  const ascent = poi.ascent ?? 0
  if (ascent > 800) return 'black'
  if (ascent > 400) return 'red'
  if (ascent > 100 || (poi.walkMinutes ?? 0) > 15) return 'blue'
  return 'green'
}

/** Regenfest im weiteren Sinn: drinnen, oder so kurzer Weg, dass Regen egal
 *  ist. Der Mockup verspricht genau das ("Innen oder kurze Wege"). */
export function isRainproof(poi: Pick<Poi, 'rainproof' | 'walkMinutes'>): boolean {
  if (poi.rainproof === 'indoor' || poi.rainproof === 'sheltered') return true
  return (poi.walkMinutes ?? 0) <= 10 && poi.rainproof !== 'no'
}

/** Ist der Ort im gegebenen Monat begehbar? Leeres `seasonMonths` heißt
 *  "keine Angabe" und damit ja — nicht nein. */
export function isInSeason(poi: Pick<Poi, 'seasonMonths'>, month: number): boolean {
  if (poi.seasonMonths.length === 0) return true
  return poi.seasonMonths.includes(month)
}

/** Anzeigename nach der Fallback-Kette. */
export function displayName(poi: Pick<Poi, 'nameLocal' | 'nameDe' | 'nameEn'>): string {
  return poi.nameDe ?? poi.nameEn ?? poi.nameLocal
}
