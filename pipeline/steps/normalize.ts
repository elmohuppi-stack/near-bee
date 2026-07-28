/**
 * OSM-Element → Poi.
 *
 * Hier stecken drei der Prüfbefunde:
 *
 * **B4 — `unknown` ist ein eigener Zustand.** Ein Gipfel ohne
 * `opening_hours` ist *immer* zugänglich; ein Restaurant ohne
 * `opening_hours` hat *unbekannte* Zeiten. Beides als "offen" oder beides als
 * "geschlossen" zu behandeln macht den Filter wertlos. Entscheidend ist, ob bei
 * diesem Objekttyp überhaupt Öffnungszeiten zu erwarten sind.
 *
 * **B5 — `crowdLevel` dreistufig.** Keine 0–100-Skala: die Signale tragen sie
 * nicht. Hier nur die OSM-Grundlage; die Verfeinerung über Wikipedia-Pageviews
 * folgt im Enrich-Schritt.
 *
 * **B8 — regenfest ≠ drinnen.** Drei Werte, weil Kasematten und überdachte
 * Märkte dazwischen liegen.
 */
import type { CrowdLevel, OpeningStatus, Poi, Rainproof, Source, Theme } from '../../shared/schema.ts'
import type { RawOsmObject } from '../lib/raw.ts'

type Tags = Record<string, string>

/** Objekttypen, bei denen Öffnungszeiten zu erwarten sind. Fehlt das Tag hier,
 *  ist der Zustand `unknown` — nicht `always`. */
function expectsOpeningHours(tags: Tags): boolean {
  if (tags.amenity && /^(restaurant|cafe|bar|pharmacy|fuel|marketplace)$/.test(tags.amenity)) return true
  if (tags.shop) return true
  if (tags.tourism && /^(museum|gallery|alpine_hut|attraction|zoo|aquarium)$/.test(tags.tourism)) return true
  if (tags.historic && /^(castle|fort)$/.test(tags.historic) && tags.building) return true
  return false
}

function openingStatusOf(tags: Tags): OpeningStatus {
  // Liegt ein Tag vor, entscheidet das Frontend zeitabhängig. Bis dahin gilt der
  // Wert als "noch nicht ausgewertet" — und das ist genau `unknown`.
  if (tags.opening_hours) {
    if (/^(24\/7|24 ?h)$/i.test(tags.opening_hours.trim())) return 'always'
    return 'unknown'
  }
  return expectsOpeningHours(tags) ? 'unknown' : 'always'
}

function rainproofOf(tags: Tags): Rainproof {
  const indoor =
    tags.indoor === 'yes' ||
    (tags.tourism && /^(museum|gallery|aquarium)$/.test(tags.tourism)) ||
    tags.amenity === 'place_of_worship' ||
    (tags.amenity && /^(restaurant|cafe|bar|pharmacy)$/.test(tags.amenity)) ||
    Boolean(tags.shop)
  if (indoor) return 'indoor'

  const sheltered =
    tags.natural === 'cave_entrance' ||
    tags.man_made === 'mineshaft' ||
    tags.man_made === 'adit' ||
    tags.historic === 'mine' ||
    // Forts und Burgen mit Gebäudesubstanz: Kasematten sind kühl und trocken.
    ((tags.historic === 'fort' || tags.historic === 'castle') && Boolean(tags.building)) ||
    tags.covered === 'yes'
  return sheltered ? 'sheltered' : 'no'
}

function crowdLevelOf(tags: Tags): CrowdLevel {
  const hasArticle = Boolean(tags.wikipedia)
  const isAttraction = tags.tourism === 'attraction' || Boolean(tags.tourism_attraction)
  if (hasArticle && isAttraction) return 'postkarte'
  if (hasArticle || Boolean(tags.wikidata)) return 'bekannt'
  return 'geheimtipp'
}

/** Anzeigetags aus OSM-Tags. Regelwerk, kein freies Vokabular — sonst driftet
 *  die Liste (docs/PLAN.md O4 hält das Vokabular offen). */
const TAG_RULES: ReadonlyArray<[(t: Tags) => boolean, string]> = [
  [(t) => t.wheelchair === 'yes', 'barrierefrei'],
  [(t) => t.amenity === 'drinking_water', 'Trinkwasser'],
  [(t) => t.fee === 'no' || t.access === 'yes', 'frei zugänglich'],
  [(t) => Boolean(t.heritage), 'Denkmalschutz'],
  [(t) => t.historic === 'castle', 'Burg'],
  [(t) => t.historic === 'fort', 'Fort'],
  [(t) => t.historic === 'ruins', 'Ruine'],
  [(t) => t.historic === 'archaeological_site', 'Ausgrabung'],
  [(t) => t.natural === 'cave_entrance', 'Höhleneingang'],
  [(t) => t.man_made === 'mineshaft' || t.man_made === 'adit' || t.historic === 'mine', 'Bergbau'],
  [(t) => t.tourism === 'museum', 'Museum'],
  [(t) => t.tourism === 'viewpoint', 'Aussichtspunkt'],
  [(t) => t.natural === 'water' || t.natural === 'lake', 'See'],
  [(t) => t.natural === 'waterfall' || t.waterway === 'waterfall', 'Wasserfall'],
  [(t) => t.natural === 'glacier', 'Gletscher'],
  [(t) => Boolean(t.toilets) || t.amenity === 'toilets', 'Toilette'],
]

function displayTags(tags: Tags): string[] {
  const out = new Set<string>()
  for (const [test, label] of TAG_RULES) {
    if (test(tags)) out.add(label)
  }
  return [...out]
}

function parseElevation(tags: Tags): number | null {
  const raw = tags.ele
  if (!raw) return null
  const value = Number.parseFloat(raw.replace(',', '.'))
  // Unplausible Werte verwerfen statt weitergeben.
  if (!Number.isFinite(value) || value < -500 || value > 9000) return null
  return Math.round(value)
}

function normalizeUrl(raw: string | undefined): string | null {
  if (!raw) return null
  const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  try {
    return new URL(candidate).toString()
  } catch {
    return null
  }
}

/** `seasonal=yes` allein sagt nichts über *welche* Monate — dann besser leer
 *  lassen, damit `isInSeason` nicht fälschlich ausschließt. */
function seasonMonthsOf(tags: Tags): number[] {
  const raw = tags['seasonal:months'] ?? tags.season
  if (!raw) return []
  const months = raw
    .split(/[;,]/)
    .map((s) => Number.parseInt(s.trim(), 10))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 12)
  return [...new Set(months)].sort((a, b) => a - b)
}

export function normalizeRawObject(raw: RawOsmObject): Poi | null {
  const { ref, tags, coords, groups } = raw
  const primary = groups[0]
  if (!primary) return null

  const nameLocal = tags.name ?? tags['name:fr'] ?? tags['name:de'] ?? tags['name:en'] ?? ''
  // Namenspflicht gilt, wenn ALLE zutreffenden Gruppen sie fordern. Ein
  // unbenannter Höhleneingang bleibt, ein unbenannter Aussichtspunkt fliegt.
  const requiresName = groups.every((g) => g.requireName)
  if (requiresName && nameLocal.trim().length === 0) return null

  const themes = [...new Set(groups.flatMap((g) => g.themes ?? []))] as Theme[]
  const source: Source = {
    id: 'osm',
    ref,
    license: 'ODbL-1.0',
    url: `https://www.openstreetmap.org/${ref}`,
  }

  const elevation = parseElevation(tags)

  return {
    id: `osm:${ref}`,
    nameLocal: nameLocal.trim() || fallbackName(tags, primary.id),
    nameDe: tags['name:de'] ?? null,
    nameEn: tags['name:en'] ?? null,
    mode: primary.mode,
    cat: primary.cat,
    themes,
    lat: round5(coords.lat),
    lng: round5(coords.lng),
    elevation,
    elevationSource: elevation === null ? null : 'osm',
    inception: null, // kommt aus Wikidata (P571)
    openingHours: tags.opening_hours ?? null,
    openingStatus: openingStatusOf(tags),
    seasonMonths: seasonMonthsOf(tags),
    rainproof: rainproofOf(tags),
    crowdLevel: crowdLevelOf(tags),
    summary: null, // kommt aus Wikipedia oder wird gebildet
    summarySource: null,
    image: null, // kommt aus Commons
    walkMinutes: null,
    ascent: null,
    sacScale: tags.sac_scale ?? null,
    tags: displayTags(tags),
    url: normalizeUrl(tags.website ?? tags['contact:website']),
    phone: tags.phone ?? tags['contact:phone'] ?? null,
    wikidataId: tags.wikidata ?? null,
    sources: [source],
  }
}

/** Namenlose Objekte, die trotzdem nützlich sind (Brunnen, Höhleneingänge),
 *  bekommen eine sachliche Bezeichnung statt eines leeren Titels. */
function fallbackName(tags: Tags, groupId: string): string {
  if (tags.amenity === 'drinking_water') return 'Trinkwasser'
  if (tags.natural === 'cave_entrance') return 'Höhleneingang'
  if (tags.man_made === 'mineshaft') return 'Schacht'
  if (tags.man_made === 'adit') return 'Stollen'
  if (tags.amenity === 'toilets') return 'Toilette'
  if (tags.leisure === 'playground') return 'Spielplatz'
  return groupId
}

function round5(n: number): number {
  return Math.round(n * 1e5) / 1e5
}

export function normalize(objects: RawOsmObject[]): { pois: Poi[], dropped: number } {
  const byId = new Map<string, Poi>()
  let dropped = 0

  for (const object of objects) {
    const poi = normalizeRawObject(object)
    if (!poi) {
      dropped++
      continue
    }
    const existing = byId.get(poi.id)
    if (existing) {
      existing.themes = [...new Set([...existing.themes, ...poi.themes])]
      continue
    }
    byId.set(poi.id, poi)
  }

  return { pois: [...byId.values()], dropped }
}
