import { describe, expect, it } from 'vitest'
import { centroidOf } from '../pipeline/lib/centroid.ts'

/**
 * Der Flächenmittelpunkt ist die Stelle, an der der osmium-Weg vom
 * Overpass-Weg abweicht — Overpass rechnet ihn mit `out center`, hier muss er
 * selbst entstehen. Deshalb geprüft, nicht angenommen.
 */
describe('centroidOf', () => {
  it('gibt einen Punkt unverändert zurück', () => {
    expect(centroidOf({ type: 'Point', coordinates: [6.4823, 45.1832] })).toEqual({
      lng: 6.4823,
      lat: 45.1832,
    })
  })

  it('findet den Mittelpunkt eines Quadrats', () => {
    const square = {
      type: 'Polygon',
      coordinates: [
        [
          [0, 0],
          [2, 0],
          [2, 2],
          [0, 2],
          [0, 0],
        ],
      ],
    }
    const c = centroidOf(square)!
    expect(c.lng).toBeCloseTo(1, 10)
    expect(c.lat).toBeCloseTo(1, 10)
  })

  it('gewichtet nach Fläche, nicht nach Eckpunkten', () => {
    // L-Form: der Eckpunkt-Mittelwert läge zu weit rechts oben, weil dort mehr
    // Ecken liegen. Der flächengewichtete Schwerpunkt liegt im dicken Teil.
    const lShape = {
      type: 'Polygon',
      coordinates: [
        [
          [0, 0],
          [6, 0],
          [6, 2],
          [2, 2],
          [2, 6],
          [0, 6],
          [0, 0],
        ],
      ],
    }
    const c = centroidOf(lShape)!
    // Nachgerechnet aus zwei Rechtecken:
    //   unten   x 0–6, y 0–2 → Fläche 12, Schwerpunkt (3, 1)
    //   links   x 0–2, y 2–6 → Fläche  8, Schwerpunkt (1, 4)
    //   x = (12·3 + 8·1) / 20 = 2.2      y = (12·1 + 8·4) / 20 = 2.2
    // Der Eckpunkt-Mittelwert läge bei (1.67, 1.67) — daneben.
    expect(c.lng).toBeCloseTo(2.2, 6)
    expect(c.lat).toBeCloseTo(2.2, 6)
  })

  it('nimmt bei MultiPolygon die größte Teilfläche', () => {
    const multi = {
      type: 'MultiPolygon',
      coordinates: [
        // kleines Stück weit weg
        [
          [
            [100, 100],
            [101, 100],
            [101, 101],
            [100, 101],
            [100, 100],
          ],
        ],
        // großes Stück am Ursprung
        [
          [
            [0, 0],
            [10, 0],
            [10, 10],
            [0, 10],
            [0, 0],
          ],
        ],
      ],
    }
    const c = centroidOf(multi)!
    expect(c.lng).toBeCloseTo(5, 6)
    expect(c.lat).toBeCloseTo(5, 6)
  })

  it('setzt den Linienpunkt nach Länge, nicht nach Eckpunktzahl', () => {
    // Viele Stützpunkte links, ein langer Sprung nach rechts. Der
    // Eckpunkt-Mittelwert läge bei ~0.9, die Längenmitte bei 5.
    const line = {
      type: 'LineString',
      coordinates: [
        [0, 0],
        [0.1, 0],
        [0.2, 0],
        [0.3, 0],
        [10, 0],
      ],
    }
    const c = centroidOf(line)!
    expect(c.lng).toBeCloseTo(5, 6)
  })

  it('verkraftet entartete und leere Geometrien', () => {
    expect(centroidOf(null)).toBeNull()
    expect(centroidOf({ type: 'Polygon', coordinates: [] })).toBeNull()
    expect(centroidOf({ type: 'LineString', coordinates: [] })).toBeNull()
    // Ring mit Fläche 0 fällt auf den Eckpunkt-Mittelwert zurück
    const degenerate = {
      type: 'Polygon',
      coordinates: [
        [
          [1, 1],
          [3, 1],
          [1, 1],
        ],
      ],
    }
    const c = centroidOf(degenerate)!
    expect(c.lat).toBeCloseTo(1, 10)
  })
})
