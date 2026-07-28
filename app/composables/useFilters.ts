/**
 * Filterzustand ⇄ URL.
 *
 * Jeder Filterzustand ist teilbar und der Zurück-Button funktioniert. Kurze
 * Schlüssel, Defaults stehen **nicht** in der URL, und das Parsen ist defensiv:
 * unbekannte Werte werden ignoriert statt geworfen (docs/PLAN.md 7.4).
 */
import type { Category, CrowdLevel, Effort, Epoch, Mode, Theme } from '#shared/schema'

export type LensId = 'karte' | 'liste' | 'galerie' | 'zeit'

export interface Filters {
  mode: Mode
  lens: LensId
  cats: Category[]
  themes: Theme[]
  epochs: Epoch[]
  efforts: Effort[]
  /** Maximaler Umkreis in km (Luftlinie — so benannt, nicht als Fahrzeit
   *  ausgegeben, solange keine Isochrone dahintersteht). */
  radiusKm: number
  altMin: number
  altMax: number
  crowd: CrowdLevel[]
  onlyOpen: boolean
  /** Orte ohne auswertbare Öffnungszeiten mitzählen. Standard ja — sonst
   *  verschluckt der Filter stillschweigend ein Drittel der Orte (Befund B4). */
  includeUnknownHours: boolean
  onlyRainproof: boolean
  onlyInSeason: boolean
  q: string
}

const DEFAULTS: Filters = {
  mode: 'entdecken',
  lens: 'karte',
  cats: [],
  themes: [],
  epochs: [],
  efforts: [],
  radiusKm: 45,
  altMin: 0,
  altMax: 4000,
  crowd: [],
  onlyOpen: false,
  includeUnknownHours: true,
  onlyRainproof: false,
  onlyInSeason: true,
  q: '',
}

const VALID = {
  mode: ['entdecken', 'praktisch'],
  lens: ['karte', 'liste', 'galerie', 'zeit'],
  cats: ['aussicht', 'natur', 'kultur', 'huette', 'essen', 'alltag'],
  themes: ['geschichte', 'hoehlen', 'bergbau'],
  epochs: ['vorgeschichte', 'antike', 'mittelalter', 'neuzeit', 'industrie', 'moderne'],
  efforts: ['green', 'blue', 'red', 'black'],
  crowd: ['geheimtipp', 'bekannt', 'postkarte'],
} as const

/** Nur bekannte Werte durchlassen. Ein Tippfehler in einem geteilten Link darf
 *  die Seite nicht zerlegen. */
function parseList<T extends string>(raw: unknown, allowed: readonly string[]): T[] {
  if (typeof raw !== 'string' || raw.length === 0) return []
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is T => allowed.includes(s))
}

function parseOne<T extends string>(raw: unknown, allowed: readonly string[], fallback: T): T {
  return typeof raw === 'string' && allowed.includes(raw) ? (raw as T) : fallback
}

function parseNumber(raw: unknown, fallback: number, min: number, max: number): number {
  const n = typeof raw === 'string' ? Number.parseInt(raw, 10) : Number.NaN
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

function parseBool(raw: unknown, fallback: boolean): boolean {
  if (raw === '1' || raw === 'true') return true
  if (raw === '0' || raw === 'false') return false
  return fallback
}

/** Höhenbereich als "1400-2000". */
function parseRange(raw: unknown, min: number, max: number): [number, number] {
  if (typeof raw !== 'string') return [min, max]
  const [a, b] = raw.split('-')
  const lo = parseNumber(a, min, min, max)
  const hi = parseNumber(b, max, min, max)
  return lo <= hi ? [lo, hi] : [min, max]
}

export function useFilters() {
  const route = useRoute()
  const router = useRouter()

  const filters = computed<Filters>(() => {
    const q = route.query
    const [altMin, altMax] = parseRange(q.alt, DEFAULTS.altMin, DEFAULTS.altMax)
    return {
      mode: parseOne(q.mode, VALID.mode, DEFAULTS.mode),
      lens: parseOne(q.lens, VALID.lens, DEFAULTS.lens),
      cats: parseList<Category>(q.cat, VALID.cats),
      themes: parseList<Theme>(q.thema, VALID.themes),
      epochs: parseList<Epoch>(q.epoche, VALID.epochs),
      efforts: parseList<Effort>(q.eff, VALID.efforts),
      radiusKm: parseNumber(q.umkreis, DEFAULTS.radiusKm, 1, 200),
      altMin,
      altMax,
      crowd: parseList<CrowdLevel>(q.crowd, VALID.crowd),
      onlyOpen: parseBool(q.open, DEFAULTS.onlyOpen),
      includeUnknownHours: parseBool(q.unbekannt, DEFAULTS.includeUnknownHours),
      onlyRainproof: parseBool(q.regen, DEFAULTS.onlyRainproof),
      onlyInSeason: parseBool(q.saison, DEFAULTS.onlyInSeason),
      q: typeof q.q === 'string' ? q.q : DEFAULTS.q,
    }
  })

  /** Nur Abweichungen vom Default landen in der URL. */
  function toQuery(next: Filters): Record<string, string> {
    const out: Record<string, string> = {}
    const put = (key: string, value: string | undefined) => {
      if (value !== undefined && value.length > 0) out[key] = value
    }
    const list = (v: string[]) => (v.length > 0 ? v.join(',') : undefined)

    if (next.mode !== DEFAULTS.mode) put('mode', next.mode)
    if (next.lens !== DEFAULTS.lens) put('lens', next.lens)
    put('cat', list(next.cats))
    put('thema', list(next.themes))
    put('epoche', list(next.epochs))
    put('eff', list(next.efforts))
    put('crowd', list(next.crowd))
    if (next.radiusKm !== DEFAULTS.radiusKm) put('umkreis', String(next.radiusKm))
    if (next.altMin !== DEFAULTS.altMin || next.altMax !== DEFAULTS.altMax) {
      put('alt', `${next.altMin}-${next.altMax}`)
    }
    if (next.onlyOpen !== DEFAULTS.onlyOpen) put('open', next.onlyOpen ? '1' : '0')
    if (next.includeUnknownHours !== DEFAULTS.includeUnknownHours) {
      put('unbekannt', next.includeUnknownHours ? '1' : '0')
    }
    if (next.onlyRainproof !== DEFAULTS.onlyRainproof) put('regen', next.onlyRainproof ? '1' : '0')
    if (next.onlyInSeason !== DEFAULTS.onlyInSeason) put('saison', next.onlyInSeason ? '1' : '0')
    put('q', next.q.trim())
    return out
  }

  function set(patch: Partial<Filters>) {
    const next = { ...filters.value, ...patch }
    router.push({ path: route.path, query: toQuery(next) })
  }

  function toggleIn<K extends 'cats' | 'themes' | 'epochs' | 'efforts' | 'crowd'>(
    key: K,
    value: Filters[K][number],
  ) {
    const current = filters.value[key] as string[]
    const next = current.includes(value)
      ? current.filter((v) => v !== value)
      : [...current, value]
    set({ [key]: next } as unknown as Partial<Filters>)
  }

  function reset() {
    router.push({ path: route.path, query: {} })
  }

  /** Wie viele Filter weichen vom Default ab? Für "N Filter aktiv". */
  const activeCount = computed(() => Object.keys(toQuery(filters.value)).length)

  return { filters, set, toggleIn, reset, toQuery, activeCount, DEFAULTS }
}
