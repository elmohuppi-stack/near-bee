/**
 * Laden, filtern, suchen, sortieren — und den Leerzustand erklären.
 *
 * Der Leerzustand ist hier kein Text, sondern eine Rechnung: welcher **einzelne**
 * Filter bringt gelockert die meisten Treffer? Genau den bietet das UI an
 * (docs/PLAN.md 7.5). Im Mockup war das ein hart kodierter Satz.
 */
import type { Poi } from '#shared/schema'
import { displayName, effortOf, epochOf, isInSeason, isRainproof } from '#shared/schema'
import type { Filters } from './useFilters'

/** Akzentinsensitiv: "Télégraphe" muss auf "telegraphe" treffen. */
export function foldAccents(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
}

function haystack(poi: Poi): string {
  return foldAccents(
    [poi.nameLocal, poi.nameDe, poi.nameEn, ...poi.tags, poi.summary].filter(Boolean).join(' '),
  )
}

/** Ein einzelnes Filterkriterium — benannt, damit der Leerzustand sagen kann,
 *  welches schuld ist. */
interface Criterion {
  key: keyof Filters | 'search'
  label: string
  active: boolean
  test: (poi: Poi) => boolean
}

export function usePois() {
  const config = useRuntimeConfig()
  const regionId = config.public.defaultRegion
  const source = useDataSource()
  const { filters } = useFilters()

  const { data: allPois, status, error } = useAsyncData(`pois:${regionId}`, () =>
    source.pois(regionId),
  )
  const { data: meta } = useAsyncData(`meta:${regionId}`, () => source.meta(regionId))

  const { location: userLocation } = useUserLocation()

  /**
   * Bezugspunkt für Entfernung und Umkreisfilter, in dieser Rangfolge:
   *   1. Standort des Nutzers, wenn freigegeben
   *   2. Mitte des Gebiets
   *
   * Der Standort verlässt den Browser nicht — siehe `useUserLocation`.
   */
  const origin = computed(
    () => userLocation.value ?? meta.value?.region.center ?? null,
  )
  /** Rechnet der Umkreis ab dem Standort oder ab der Gebietsmitte? */
  const originIsUser = computed(() => userLocation.value !== null)

  const place = computed(() => ({
    lat: meta.value?.region.center.lat ?? 0,
    lng: meta.value?.region.center.lng ?? 0,
    countryCode: 'fr',
  }))

  const now = ref(new Date())
  onMounted(() => {
    // Öffnungszeiten sind zeitabhängig; minütlich nachziehen genügt.
    const timer = setInterval(() => (now.value = new Date()), 60_000)
    onUnmounted(() => clearInterval(timer))
  })

  const criteria = computed<Criterion[]>(() => {
    const f = filters.value
    const center = origin.value
    const needle = foldAccents(f.q.trim())

    return [
      {
        key: 'mode',
        label: f.mode === 'entdecken' ? 'Modus Entdecken' : 'Modus Praktisch',
        active: true, // der Modus ist immer aktiv, aber lockerbar
        test: (p) => p.mode === f.mode,
      },
      {
        key: 'cats',
        label: 'Kategorie',
        active: f.cats.length > 0,
        test: (p) => f.cats.includes(p.cat),
      },
      {
        key: 'themes',
        label: 'Thema',
        active: f.themes.length > 0,
        test: (p) => p.themes.some((t) => f.themes.includes(t)),
      },
      {
        key: 'epochs',
        label: 'Epoche',
        active: f.epochs.length > 0,
        test: (p) => {
          const epoch = epochOf(p.inception)
          return epoch !== null && f.epochs.includes(epoch)
        },
      },
      {
        key: 'efforts',
        label: 'Anspruch',
        active: f.efforts.length > 0,
        test: (p) => f.efforts.includes(effortOf(p)),
      },
      {
        key: 'crowd',
        label: 'Andrang',
        active: f.crowd.length > 0,
        test: (p) => f.crowd.includes(p.crowdLevel),
      },
      {
        key: 'radiusKm',
        label: `Umkreis ${f.radiusKm} km${originIsUser.value ? ' ab Standort' : ''}`,
        // Ohne Bezugspunkt gibt es keinen Umkreis — dann darf der Filter nicht
        // greifen, statt auf `null` zu rechnen.
        active: center !== null,
        test: (p) => center === null || distanceKm(center, { lat: p.lat, lng: p.lng }) <= f.radiusKm,
      },
      {
        key: 'altMin',
        label: `Höhe ${f.altMin}–${f.altMax} m`,
        active: f.altMin > 0 || f.altMax < 4000,
        test: (p) => p.elevation === null || (p.elevation >= f.altMin && p.elevation <= f.altMax),
      },
      {
        key: 'onlyOpen',
        label: 'nur was offen ist',
        active: f.onlyOpen,
        test: (p) =>
          passesOpenFilter(
            evaluateOpeningHours(p.openingHours, place.value, p.openingStatus, now.value),
            f.includeUnknownHours,
          ),
      },
      {
        key: 'onlyRainproof',
        label: 'regenfest',
        active: f.onlyRainproof,
        test: (p) => isRainproof(p),
      },
      {
        key: 'onlyInSeason',
        label: 'heute begehbar',
        active: f.onlyInSeason,
        test: (p) => isInSeason(p, now.value.getMonth() + 1),
      },
      {
        key: 'search',
        label: `Suche „${f.q.trim()}"`,
        active: needle.length > 0,
        test: (p) => haystack(p).includes(needle),
      },
    ]
  })

  const hits = computed<Poi[]>(() => {
    const pois = allPois.value ?? []
    const active = criteria.value.filter((c) => c.active)
    return pois.filter((poi) => active.every((c) => c.test(poi)))
  })

  /**
   * Welcher einzelne Filter bringt gelockert die meisten zusätzlichen Treffer?
   * Das ist die Grundlage des Leerzustands — und nur dann interessant, wenn es
   * gerade keine Treffer gibt.
   */
  const blame = computed<{ label: string; key: string; wouldYield: number } | null>(() => {
    if (hits.value.length > 0) return null
    const pois = allPois.value ?? []
    const active = criteria.value.filter((c) => c.active)
    if (active.length === 0) return null

    let best: { label: string; key: string; wouldYield: number } | null = null
    for (const candidate of active) {
      const rest = active.filter((c) => c !== candidate)
      const count = pois.filter((poi) => rest.every((c) => c.test(poi))).length
      if (count > 0 && (best === null || count > best.wouldYield)) {
        best = { label: candidate.label, key: String(candidate.key), wouldYield: count }
      }
    }
    return best
  })

  const openingTally = computed(() =>
    tallyOpeningStatus(hits.value, place.value, now.value),
  )

  /** Sortierung: Entdecken nach Bedeutung, Praktisch nach Nähe. */
  const sorted = computed<Poi[]>(() => {
    const center = origin.value
    const crowdRank = { postkarte: 0, bekannt: 1, geheimtipp: 2 }
    return [...hits.value].sort((a, b) => {
      if (filters.value.mode === 'praktisch' && center) {
        return (
          distanceKm(center, { lat: a.lat, lng: a.lng }) -
          distanceKm(center, { lat: b.lat, lng: b.lng })
        )
      }
      const byCrowd = crowdRank[a.crowdLevel] - crowdRank[b.crowdLevel]
      if (byCrowd !== 0) return byCrowd
      return displayName(a).localeCompare(displayName(b), 'de')
    })
  })

  return {
    allPois,
    hits: sorted,
    meta,
    place,
    origin,
    originIsUser,
    now,
    status,
    error,
    blame,
    openingTally,
    totalCount: computed(() => (allPois.value ?? []).length),
  }
}

/** Luftlinie in km (Haversine). Bewusst als Luftlinie benannt: es steht keine
 *  Isochrone dahinter (docs/PLAN.md E6). */
export function distanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6371
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLng = ((b.lng - a.lng) * Math.PI) / 180
  const lat1 = (a.lat * Math.PI) / 180
  const lat2 = (b.lat * Math.PI) / 180
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}
