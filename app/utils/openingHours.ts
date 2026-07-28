/**
 * Auswertung von OSM-`opening_hours`.
 *
 * Fünf Zustände, nicht drei (Befund B4). Der wichtigste ist `unknown`: im
 * ländlichen OSM hat die Mehrheit der Gastronomie kein Tag, und ein Filter, der
 * diese Orte stillschweigend verschluckt oder als offen behauptet, ist wertlos.
 *
 * Reine Funktionen, kein Vue-Kontext — damit sie in der Testtabelle mit echten
 * französischen Strings geprüft werden können (docs/PLAN.md 10 · Tests).
 */
import OpeningHours from 'opening_hours'
import type { OpeningStatus, Poi } from '#shared/schema'

/** Ab wann gilt "schließt bald"? */
const CLOSING_SOON_MINUTES = 45

export interface OpeningInfo {
  status: OpeningStatus
  /** Kurzer, anzeigbarer Text. */
  label: string
  /** Nächster Zustandswechsel, falls bekannt. */
  nextChange: Date | null
}

/**
 * Ortsangabe für die Feiertagsauswertung. Ohne dieses Objekt ignoriert die
 * Bibliothek `PH`-Regeln stillschweigend — der häufigste stille Fehler bei
 * dieser Bibliothek.
 */
export interface PlaceContext {
  lat: number
  lng: number
  countryCode: string
  state?: string
}

function nominatimObject(place: PlaceContext) {
  // `state` ist im Typ der Bibliothek nicht optional. Ein leerer String ist
  // richtig: die Feiertagsregeln greifen dann auf Landesebene, statt an einem
  // fehlenden Feld zu scheitern.
  return {
    lat: place.lat,
    lon: place.lng,
    address: {
      country_code: place.countryCode,
      state: place.state ?? '',
    },
  }
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
}

export function evaluateOpeningHours(
  value: string | null,
  place: PlaceContext,
  fallback: OpeningStatus = 'unknown',
  now: Date = new Date(),
): OpeningInfo {
  // Kein Tag: der vorberechnete Zustand entscheidet. `always` heißt frei
  // zugänglich, `unknown` heißt "hier wären Zeiten zu erwarten, es gibt aber
  // keine" — zwei verschiedene Dinge, die nicht gleich aussehen dürfen.
  if (!value) {
    return fallback === 'always'
      ? { status: 'always', label: 'frei zugänglich', nextChange: null }
      : { status: 'unknown', label: 'Öffnungszeiten unbekannt', nextChange: null }
  }

  let oh: OpeningHours
  try {
    oh = new OpeningHours(value, nominatimObject(place))
  } catch {
    // Unparsbares Tag ist keine Aussage über Offenheit, sondern fehlende
    // Information.
    return { status: 'unknown', label: 'Öffnungszeiten unklar', nextChange: null }
  }

  // Die Syntax kennt ausdrücklich unbekannte Zustände ("Mo-Fr 08:00-12:00 unknown").
  if (oh.getUnknown(now)) {
    const comment = oh.getComment(now)
    return {
      status: 'unknown',
      label: comment ? `unklar: ${comment}` : 'Öffnungszeiten unklar',
      nextChange: oh.getNextChange(now) ?? null,
    }
  }

  const nextChange = oh.getNextChange(now) ?? null

  if (oh.getState(now)) {
    if (nextChange) {
      const minutes = (nextChange.getTime() - now.getTime()) / 60_000
      if (minutes <= CLOSING_SOON_MINUTES) {
        return {
          status: 'closing-soon',
          label: `schließt ${formatTime(nextChange)}`,
          nextChange,
        }
      }
      return { status: 'open', label: `offen bis ${formatTime(nextChange)}`, nextChange }
    }
    return { status: 'open', label: 'offen', nextChange: null }
  }

  const comment = oh.getComment(now)
  if (comment) return { status: 'closed', label: comment, nextChange }
  if (nextChange) {
    const sameDay = nextChange.toDateString() === now.toDateString()
    return {
      status: 'closed',
      label: sameDay ? `öffnet ${formatTime(nextChange)}` : `öffnet ${nextChange.toLocaleDateString('de-DE', { weekday: 'short' })} ${formatTime(nextChange)}`,
      nextChange,
    }
  }
  return { status: 'closed', label: 'geschlossen', nextChange }
}

/** CSS-Klasse zum Zustand — hält die Zuordnung an einer Stelle. */
export function openingTagClass(status: OpeningStatus): string {
  switch (status) {
    case 'open':
      return 'tag tag--open'
    case 'closing-soon':
      return 'tag tag--soon'
    case 'closed':
      return 'tag tag--shut'
    case 'unknown':
      return 'tag tag--unknown'
    case 'always':
      return 'tag'
  }
}

/**
 * Zähler für die Filterschiene. Der Plan verlangt ausdrücklich, die Zahl der
 * Orte ohne Angabe zu **nennen** ("12 offen · 37 ohne Angabe") statt sie
 * wegzufiltern.
 */
export function tallyOpeningStatus(
  pois: Poi[],
  place: PlaceContext,
  now: Date = new Date(),
): Record<OpeningStatus, number> {
  const out: Record<OpeningStatus, number> = {
    open: 0,
    'closing-soon': 0,
    closed: 0,
    always: 0,
    unknown: 0,
  }
  for (const poi of pois) {
    const info = evaluateOpeningHours(poi.openingHours, place, poi.openingStatus, now)
    out[info.status]++
  }
  return out
}

/**
 * Erfüllt der Ort den Filter "nur was offen ist"?
 *
 * `includeUnknown` ist der Schalter, der Befund B4 im UI sichtbar macht: er
 * entscheidet, ob Orte ohne Angabe mitkommen. Standard ist ja.
 */
export function passesOpenFilter(
  info: OpeningInfo,
  includeUnknown: boolean,
): boolean {
  if (info.status === 'open' || info.status === 'closing-soon' || info.status === 'always') {
    return true
  }
  if (info.status === 'unknown') return includeUnknown
  return false
}
