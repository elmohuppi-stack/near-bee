/**
 * Gebiete sind Konfiguration, nicht Code (docs/PLAN.md 5).
 *
 * Die BBOX wird aus Zentrum und Radius **berechnet**, nicht hart geschrieben.
 * Der alte Plan trug ein handgeschriebenes Rechteck, das als "60 km Umkreis"
 * beschriftet war, tatsächlich aber 20 km nach Süden und 46 km nach Norden
 * reichte — also asymmetrisch in die falsche Richtung: nach Norden über einen
 * Gebirgszug hinweg, nach Süden zu knapp. Der `bias` macht solche Talverläufe
 * jetzt ausdrücklich und nachrechenbar.
 */
import type { BBox } from '../../shared/schema.ts'

export interface RegionBias {
  north?: number
  south?: number
  east?: number
  west?: number
}

export interface RegionInput {
  id: string
  label: string
  center: { lat: number; lng: number }
  /** Grundradius in Kilometern, vor Anwendung des Bias. */
  radiusKm: number
  /** Faktor je Himmelsrichtung. 1 = Radius unverändert, 1.4 = 40 % weiter. */
  bias?: RegionBias
  timezone?: string
  /** Land für die Feiertagsauswertung von `opening_hours` (docs/PLAN.md 5.2). */
  countryCode?: string
  /**
   * Geofabrik-Name des Länderarchivs, aus dem der Ausschnitt geschnitten wird —
   * z. B. `france`. Nicht identisch mit `countryCode`: das eine benennt eine
   * Datei, das andere steuert die Feiertagsauswertung.
   */
  osmCountry: string
}

export interface Region extends Required<Omit<RegionInput, 'bias'>> {
  bias: Required<RegionBias>
  bbox: BBox
}

const KM_PER_DEGREE_LAT = 110.574

/** Längengrade schrumpfen mit dem Kosinus der Breite. */
function kmPerDegreeLng(lat: number): number {
  return 111.32 * Math.cos((lat * Math.PI) / 180)
}

export function defineRegion(input: RegionInput): Region {
  const bias: Required<RegionBias> = {
    north: input.bias?.north ?? 1,
    south: input.bias?.south ?? 1,
    east: input.bias?.east ?? 1,
    west: input.bias?.west ?? 1,
  }

  const dLat = input.radiusKm / KM_PER_DEGREE_LAT
  const dLng = input.radiusKm / kmPerDegreeLng(input.center.lat)

  return {
    id: input.id,
    label: input.label,
    center: input.center,
    radiusKm: input.radiusKm,
    timezone: input.timezone ?? 'Europe/Paris',
    countryCode: input.countryCode ?? 'fr',
    osmCountry: input.osmCountry,
    bias,
    bbox: {
      south: round5(input.center.lat - dLat * bias.south),
      north: round5(input.center.lat + dLat * bias.north),
      west: round5(input.center.lng - dLng * bias.west),
      east: round5(input.center.lng + dLng * bias.east),
    },
  }
}

function round5(n: number): number {
  return Math.round(n * 1e5) / 1e5
}

/** Overpass erwartet `south,west,north,east`. */
export function overpassBBox(bbox: BBox): string {
  return `${bbox.south},${bbox.west},${bbox.north},${bbox.east}`
}

/** Kantenabstände in km — für die Abnahme, dass die BBOX zum Anspruch passt. */
export function bboxDistancesKm(region: Region): Record<'north' | 'south' | 'east' | 'west', number> {
  const { center, bbox } = region
  return {
    north: round1((bbox.north - center.lat) * KM_PER_DEGREE_LAT),
    south: round1((center.lat - bbox.south) * KM_PER_DEGREE_LAT),
    east: round1((bbox.east - center.lng) * kmPerDegreeLng(center.lat)),
    west: round1((center.lng - bbox.west) * kmPerDegreeLng(center.lat)),
  }
}

function round1(n: number): number {
  return Math.round(n * 10) / 10
}

/** Luftlinie in km (Haversine). */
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
