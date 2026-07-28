/**
 * OSM-Tag-Gruppen — eine Quelle der Wahrheit, zwei Ausgabeformate.
 *
 * Es gibt zwei Wege zu denselben Daten (docs/PLAN.md E7):
 *   • **Overpass** für die Entwicklung: schnell eine Idee prüfen, ein Gebiet holen
 *   • **osmium** für alles Echte: Länderauszüge, kein Rate-Limit, wiederholbar
 *
 * Beide brauchen dieselben Tags in verschiedener Syntax. Deshalb stehen hier
 * **strukturierte Selektoren** statt fertiger Abfragestrings — die Renderer unten
 * erzeugen daraus Overpass-Filter bzw. osmium-Ausdrücke. Vorher standen hier
 * Overpass-Strings, die für osmium hätten geparst werden müssen.
 *
 * **`nwr` statt `node`.** Gemessen an einem 18-km-Gebiet: `node[...]` fand von
 * 368 historischen Objekten nur 138 — 62 % fehlten, ausnahmslos Ways, also Forts
 * und Burgen, die als Fläche erfasst sind. Bei Gipfeln dagegen 0 % Verlust: die
 * *sind* Nodes. Der Verlust sitzt genau in den Kategorien, die den
 * Inhaltsanspruch tragen (Befund B1).
 */
import type { Category, Mode, Theme } from '../../shared/schema.ts'

export interface TagSelector {
  /** OSM-Schlüssel, z. B. `historic`. */
  key: string
  /** Erlaubte Werte. Fehlt die Angabe, zählt jeder Wert. */
  values?: string[]
  /**
   * Weitere Schlüssel, die zusätzlich vorhanden sein müssen.
   *
   * osmium `tags-filter` kann kein UND über zwei Schlüssel. Diese Bedingung wird
   * deshalb nachgelagert in `normalize` geprüft: osmium holt breiter, die
   * Pipeline verwirft. Overpass kann es direkt und nutzt es auch.
   */
  alsoRequires?: string[]
}

export interface TagGroup {
  /** Stabiler Schlüssel; auch Cache-Dateiname. */
  id: string
  selectors: TagSelector[]
  mode: Mode
  cat: Category
  themes?: Theme[]
  /** Namenlose Objekte verwerfen? Ein unbenannter Aussichtspunkt ist meist
   *  Rauschen, ein unbenannter Trinkwasserbrunnen dagegen brauchbar. */
  requireName: boolean
}

export const TAG_GROUPS: readonly TagGroup[] = [
  {
    id: 'historic',
    selectors: [
      {
        key: 'historic',
        values: [
          'castle',
          'fort',
          'city_gate',
          'ruins',
          'archaeological_site',
          'memorial',
          'monument',
          'tower',
          'manor',
          'church',
          'mine',
        ],
      },
    ],
    mode: 'entdecken',
    cat: 'kultur',
    themes: ['geschichte'],
    requireName: true,
  },
  {
    id: 'culture',
    selectors: [
      { key: 'tourism', values: ['museum', 'artwork', 'gallery'] },
      { key: 'amenity', values: ['place_of_worship'], alsoRequires: ['heritage'] },
    ],
    mode: 'entdecken',
    cat: 'kultur',
    themes: ['geschichte'],
    requireName: true,
  },
  {
    id: 'viewpoint',
    selectors: [
      { key: 'tourism', values: ['viewpoint'] },
      { key: 'natural', values: ['peak', 'saddle'] },
    ],
    mode: 'entdecken',
    cat: 'aussicht',
    requireName: true,
  },
  {
    // Hier zeigt sich B1 am zweitdeutlichsten: natural=water und natural=glacier
    // sind Ways bzw. Relations, nicht Nodes.
    //
    // `boundary=protected_area` stand hier und ist wieder heraus: die Abfrage zog
    // riesige Multipolygon-Relationen (Nationalparks) und lief minutenlang in den
    // Overpass-Timeout. Sachlich ist es ohnehin falsch — ein Schutzgebiet ist
    // eine Fläche, kein Ort, den man besucht. `leisure=nature_reserve` erfasst
    // die tatsächlich besuchbaren Fälle.
    id: 'nature',
    selectors: [
      {
        key: 'natural',
        values: ['water', 'glacier', 'waterfall', 'spring', 'arch'],
        alsoRequires: ['name'],
      },
      { key: 'waterway', values: ['waterfall'], alsoRequires: ['name'] },
      { key: 'leisure', values: ['nature_reserve'], alsoRequires: ['name'] },
    ],
    mode: 'entdecken',
    cat: 'natur',
    requireName: true,
  },
  {
    id: 'caves',
    selectors: [{ key: 'natural', values: ['cave_entrance'] }],
    mode: 'entdecken',
    cat: 'natur',
    themes: ['hoehlen'],
    requireName: false,
  },
  {
    id: 'mining',
    selectors: [
      { key: 'man_made', values: ['mineshaft', 'adit'] },
      { key: 'historic', values: ['mine'] },
      { key: 'landuse', values: ['quarry'], alsoRequires: ['name'] },
      { key: 'geological' },
    ],
    mode: 'entdecken',
    cat: 'natur',
    themes: ['bergbau'],
    requireName: false,
  },
  {
    id: 'huts',
    selectors: [{ key: 'tourism', values: ['alpine_hut', 'wilderness_hut'] }],
    mode: 'entdecken',
    cat: 'huette',
    requireName: true,
  },
  {
    id: 'food',
    selectors: [
      { key: 'amenity', values: ['restaurant', 'cafe', 'bar'] },
      { key: 'shop', values: ['bakery', 'cheese', 'greengrocer', 'supermarket'] },
    ],
    mode: 'praktisch',
    cat: 'essen',
    requireName: true,
  },
  {
    id: 'everyday',
    selectors: [
      { key: 'amenity', values: ['marketplace', 'drinking_water', 'pharmacy', 'toilets', 'fuel'] },
      { key: 'leisure', values: ['playground'] },
    ],
    mode: 'praktisch',
    cat: 'alltag',
    requireName: false,
  },
] as const

/** Gruppen, die den Entdecken-Modus füllen — der inhaltliche Kern. */
export const DISCOVERY_GROUPS = TAG_GROUPS.filter((g) => g.mode === 'entdecken')

export function groupById(id: string): TagGroup | undefined {
  return TAG_GROUPS.find((g) => g.id === id)
}

// ── Renderer: Overpass ───────────────────────────────────────────────────────

function overpassSelector(selector: TagSelector): string {
  const parts = [
    selector.values
      ? `["${selector.key}"~"^(${selector.values.join('|')})$"]`
      : `["${selector.key}"]`,
    ...(selector.alsoRequires ?? []).map((key) => `["${key}"]`),
  ]
  return parts.join('')
}

/**
 * Baut eine Overpass-Abfrage für eine Gruppe.
 *
 * @param element `nwr` für den richtigen Weg, `node` nur für die Vergleichsprobe.
 * @param out `center tags` für Daten, `count` für die billige Zählung.
 */
export function buildQuery(
  group: TagGroup,
  bbox: string,
  element: 'nwr' | 'node' = 'nwr',
  out: 'center tags' | 'count' = 'center tags',
  timeoutSeconds = 180,
): string {
  const clauses = group.selectors
    .map((s) => `  ${element}${overpassSelector(s)}(${bbox});`)
    .join('\n')
  return `[out:json][timeout:${timeoutSeconds}];\n(\n${clauses}\n);\nout ${out};`
}

// ── Renderer: osmium ─────────────────────────────────────────────────────────

/**
 * Ausdrücke für `osmium tags-filter`.
 *
 * Format: `nwr/key=wert1,wert2` bzw. `nwr/key` für jeden Wert.
 * `alsoRequires` wird hier **weggelassen** — osmium kann kein UND über zwei
 * Schlüssel. Die Bedingung prüft `normalize` nachgelagert.
 */
export function osmiumFilterExpressions(groups: readonly TagGroup[] = TAG_GROUPS): string[] {
  const expressions = new Set<string>()
  for (const group of groups) {
    for (const selector of group.selectors) {
      expressions.add(
        selector.values
          ? `nwr/${selector.key}=${selector.values.join(',')}`
          : `nwr/${selector.key}`,
      )
    }
  }
  return [...expressions].sort()
}

/** Prüft die `alsoRequires`-Bedingung, die osmium nicht ausdrücken kann. */
export function selectorMatches(
  selector: TagSelector,
  tags: Record<string, string>,
): boolean {
  const value = tags[selector.key]
  if (value === undefined) return false
  if (selector.values && !selector.values.includes(value)) return false
  for (const key of selector.alsoRequires ?? []) {
    if (tags[key] === undefined) return false
  }
  return true
}

/** Erste Gruppe, in die ein Objekt fällt — für den osmium-Weg, bei dem die
 *  Gruppenzuordnung nicht aus der Abfrage kommt, sondern aus den Tags. */
export function classify(tags: Record<string, string>): TagGroup | null {
  for (const group of TAG_GROUPS) {
    if (group.selectors.some((s) => selectorMatches(s, tags))) return group
  }
  return null
}

/** Alle Gruppen, in die ein Objekt fällt — Themen werden zusammengeführt. */
export function classifyAll(tags: Record<string, string>): TagGroup[] {
  return TAG_GROUPS.filter((group) => group.selectors.some((s) => selectorMatches(s, tags)))
}
