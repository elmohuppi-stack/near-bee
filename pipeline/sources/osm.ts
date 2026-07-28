/**
 * Overpass-Quelle — der Weg für die Entwicklung (docs/PLAN.md E7).
 *
 * Fragt jede Tag-Gruppe einzeln ab und cacht sie einzeln: das hält die Antworten
 * unter dem Overpass-Timeout, macht Teilfehler wiederholbar und liefert die
 * Trefferzahl je Gruppe, die die Abnahme braucht.
 *
 * Für echte Läufe ist `osmium.ts` zuständig — gemessen brauchte Overpass für ein
 * 10-km-Gebiet 11 Minuten mit Fallback über drei Instanzen.
 */
import type { Region } from '../lib/region.ts'
import { overpassBBox } from '../lib/region.ts'
import type { RawOsmObject } from '../lib/raw.ts'
import type { OverpassResponse } from '../lib/overpass.ts'
import { coordsOf, overpass } from '../lib/overpass.ts'
import { cached } from '../lib/cache.ts'
import { TAG_GROUPS, buildQuery } from './osm-tags.ts'

export interface OverpassReadResult {
  objects: RawOsmObject[]
  counts: Record<string, number>
  failed: string[]
  withoutGeometry: number
}

export async function fetchOverpass(
  region: Region,
  { force = false, groups }: { force?: boolean, groups?: string[] } = {},
): Promise<OverpassReadResult> {
  const bbox = overpassBBox(region.bbox)
  const wanted = groups ? TAG_GROUPS.filter((g) => groups.includes(g.id)) : TAG_GROUPS

  // Dasselbe Objekt kann in mehreren Gruppen auftauchen — je Gruppe läuft eine
  // eigene Abfrage. Nach `ref` zusammenführen statt doppelt aufnehmen.
  const byRef = new Map<string, RawOsmObject>()
  const counts: Record<string, number> = {}
  const failed: string[] = []
  let withoutGeometry = 0

  for (const group of wanted) {
    const key = `osm/${region.id}/${group.id}`
    try {
      const response = await cached<OverpassResponse>(
        key,
        () => overpass(buildQuery(group, bbox, 'nwr', 'center tags')),
        { force },
      )

      let kept = 0
      for (const element of response.elements) {
        if (!element.tags) continue
        const coords = coordsOf(element)
        if (!coords) {
          withoutGeometry++
          continue
        }
        const ref = `${element.type}/${element.id}`
        const existing = byRef.get(ref)
        if (existing) {
          if (!existing.groups.includes(group)) existing.groups.push(group)
        } else {
          byRef.set(ref, { ref, tags: element.tags, coords, groups: [group] })
        }
        kept++
      }

      counts[group.id] = kept
      process.stderr.write(`  ✓ ${group.id.padEnd(12)} ${kept}\n`)
    } catch (error) {
      failed.push(group.id)
      counts[group.id] = 0
      process.stderr.write(
        `  ✗ ${group.id.padEnd(12)} ${error instanceof Error ? error.message.split('\n')[0] : error}\n`,
      )
    }
  }

  return { objects: [...byRef.values()], counts, failed, withoutGeometry }
}
