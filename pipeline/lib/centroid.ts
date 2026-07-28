/**
 * Flächenmittelpunkte für GeoJSON-Geometrien.
 *
 * Das ist die eine Sache, die Overpass geschenkt hat und osmium nicht liefert:
 * `out center` rechnet den Mittelpunkt eines Ways oder einer Relation. Beim
 * Auszug über osmium kommt die echte Geometrie, und der Punkt muss hier
 * entstehen (docs/PLAN.md 6.2).
 *
 * Für Polygone wird der **flächengewichtete** Schwerpunkt gerechnet, nicht der
 * Mittelwert der Eckpunkte. Bei einem L-förmigen Fort oder einer langgezogenen
 * Schlucht liegt der Eckpunkt-Mittelwert sonst schief oder außerhalb.
 */

export type Coord = [number, number] // [lng, lat]

export interface GeoJsonGeometry {
  type: string
  coordinates?: unknown
  geometries?: GeoJsonGeometry[]
}

export interface LatLng {
  lat: number
  lng: number
}

/** Flächengewichteter Schwerpunkt eines Rings. `null`, wenn die Fläche ~0 ist
 *  (entarteter Ring) — dann entscheidet der Aufrufer. */
function ringCentroid(ring: Coord[]): { point: Coord; area: number } | null {
  if (ring.length < 3) return null

  let twiceArea = 0
  let x = 0
  let y = 0

  // Der letzte Punkt wiederholt bei GeoJSON den ersten; die Schleife behandelt
  // das über den Modulo-Index korrekt, auch wenn er fehlt.
  const n = ring.length
  for (let i = 0; i < n; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % n]!
    const cross = a[0] * b[1] - b[0] * a[1]
    twiceArea += cross
    x += (a[0] + b[0]) * cross
    y += (a[1] + b[1]) * cross
  }

  if (Math.abs(twiceArea) < 1e-12) return null
  const factor = 1 / (3 * twiceArea)
  return { point: [x * factor, y * factor], area: Math.abs(twiceArea / 2) }
}

function vertexAverage(coords: Coord[]): Coord | null {
  if (coords.length === 0) return null
  let x = 0
  let y = 0
  for (const c of coords) {
    x += c[0]
    y += c[1]
  }
  return [x / coords.length, y / coords.length]
}

/** Punkt in der Mitte einer Linie, gemessen an der Länge — nicht der
 *  Eckpunkt-Mittelwert, der bei ungleich verteilten Stützpunkten verrutscht. */
function lineMidpoint(coords: Coord[]): Coord | null {
  if (coords.length === 0) return null
  if (coords.length === 1) return coords[0]!

  let total = 0
  const segments: number[] = []
  for (let i = 1; i < coords.length; i++) {
    const a = coords[i - 1]!
    const b = coords[i]!
    const d = Math.hypot(b[0] - a[0], b[1] - a[1])
    segments.push(d)
    total += d
  }
  if (total === 0) return coords[0]!

  let travelled = 0
  for (let i = 0; i < segments.length; i++) {
    const d = segments[i]!
    if (travelled + d >= total / 2) {
      const t = d === 0 ? 0 : (total / 2 - travelled) / d
      const a = coords[i]!
      const b = coords[i + 1]!
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    }
    travelled += d
  }
  return coords.at(-1)!
}

export function centroidOf(geometry: GeoJsonGeometry | null | undefined): LatLng | null {
  if (!geometry) return null

  switch (geometry.type) {
    case 'Point': {
      const c = geometry.coordinates as Coord | undefined
      return c ? { lng: c[0], lat: c[1] } : null
    }

    case 'MultiPoint': {
      const point = vertexAverage((geometry.coordinates ?? []) as Coord[])
      return point ? { lng: point[0], lat: point[1] } : null
    }

    case 'LineString': {
      const point = lineMidpoint((geometry.coordinates ?? []) as Coord[])
      return point ? { lng: point[0], lat: point[1] } : null
    }

    case 'MultiLineString': {
      // Längste Teillinie gewinnt — sonst landet der Punkt zwischen den Teilen.
      const lines = (geometry.coordinates ?? []) as Coord[][]
      let best: { line: Coord[]; length: number } | null = null
      for (const line of lines) {
        let length = 0
        for (let i = 1; i < line.length; i++) {
          length += Math.hypot(line[i]![0] - line[i - 1]![0], line[i]![1] - line[i - 1]![1])
        }
        if (!best || length > best.length) best = { line, length }
      }
      const point = best ? lineMidpoint(best.line) : null
      return point ? { lng: point[0], lat: point[1] } : null
    }

    case 'Polygon': {
      const rings = (geometry.coordinates ?? []) as Coord[][]
      const outer = rings[0]
      if (!outer) return null
      const centroid = ringCentroid(outer)
      const point = centroid?.point ?? vertexAverage(outer)
      return point ? { lng: point[0], lat: point[1] } : null
    }

    case 'MultiPolygon': {
      // Größte Teilfläche gewinnt. Bei einem Schutzgebiet aus mehreren Stücken
      // ist der Gesamtschwerpunkt oft in keinem der Stücke.
      const polygons = (geometry.coordinates ?? []) as Coord[][][]
      let best: { point: Coord; area: number } | null = null
      for (const rings of polygons) {
        const outer = rings[0]
        if (!outer) continue
        const centroid = ringCentroid(outer)
        if (centroid && (!best || centroid.area > best.area)) best = centroid
      }
      if (best) return { lng: best.point[0], lat: best.point[1] }
      const fallback = vertexAverage(polygons[0]?.[0] ?? [])
      return fallback ? { lng: fallback[0], lat: fallback[1] } : null
    }

    case 'GeometryCollection': {
      for (const part of geometry.geometries ?? []) {
        const point = centroidOf(part)
        if (point) return point
      }
      return null
    }

    default:
      return null
  }
}
