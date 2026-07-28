/**
 * osmium-Quelle: liest den Gebietsausschnitt, den `scripts/extract-region.sh`
 * erzeugt hat.
 *
 * Der Weg für alles Echte (docs/PLAN.md E7). Gegenüber Overpass:
 *   • kein Rate-Limit, kein Timeout, beliebig oft wiederholbar
 *   • die Gruppenzuordnung kommt **aus den Tags**, nicht aus der Abfrage —
 *     deshalb `classifyAll` statt einer Gruppe pro Abruf
 *   • die Punktgeometrie muss selbst gerechnet werden, `out center` gibt es nicht
 *
 * Gelesen wird zeilenweise (GeoJSON-Seq), damit auch ein großer Ausschnitt nie
 * vollständig im Speicher liegt.
 */
import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Region } from '../lib/region.ts'
import type { RawOsmObject } from '../lib/raw.ts'
import type { GeoJsonGeometry } from '../lib/centroid.ts'
import { centroidOf } from '../lib/centroid.ts'
import { classifyAll } from './osm-tags.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

interface GeoJsonFeature {
  type: string
  id?: string | number
  properties?: Record<string, unknown>
  geometry?: GeoJsonGeometry | null
}

/** osmium schreibt bei `--add-unique-id=type_id` Kennungen wie `n123`, `w456`,
 *  `r789`. Daraus wird die Form, die auch der Overpass-Weg liefert. */
function refFromId(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length < 2) return null
  const prefix = raw[0]
  const id = raw.slice(1)
  if (!/^\d+$/.test(id)) return null
  if (prefix === 'n') return `node/${id}`
  if (prefix === 'w') return `way/${id}`
  if (prefix === 'r') return `relation/${id}`
  return null
}

/** Nur String-Werte behalten — osmium schreibt Tags als Strings, aber ein
 *  numerisch aussehender Wert kann als Zahl auftauchen. */
function tagsOf(properties: Record<string, unknown> | undefined): Record<string, string> {
  const tags: Record<string, string> = {}
  for (const [key, value] of Object.entries(properties ?? {})) {
    if (typeof value === 'string') tags[key] = value
    else if (typeof value === 'number' || typeof value === 'boolean') tags[key] = String(value)
  }
  return tags
}

export interface OsmiumReadResult {
  objects: RawOsmObject[]
  /** Zeilen insgesamt, auch die verworfenen — für die Abnahme. */
  lines: number
  /** In keine Gruppe gefallen: osmium filtert breiter als nötig, weil es kein
   *  UND über zwei Schlüssel kann. */
  unclassified: number
  /** Ohne verwertbare Geometrie. */
  withoutGeometry: number
  counts: Record<string, number>
}

export async function readOsmiumRegion(region: Region): Promise<OsmiumReadResult> {
  const path = join(ROOT, 'data', 'osm', 'regions', `${region.id}.geojsonseq`)

  const objects: RawOsmObject[] = []
  const counts: Record<string, number> = {}
  let lines = 0
  let unclassified = 0
  let withoutGeometry = 0

  const stream = createInterface({
    input: createReadStream(path, 'utf8'),
    crlfDelay: Number.POSITIVE_INFINITY,
  })

  for await (const line of stream) {
    // GeoJSON-Seq darf Datensätze mit  einleiten (RFC 8142).
    // GeoJSON-Seq darf Datensätze mit dem Trennzeichen RS (U+001E) einleiten —
    // so schreibt es RFC 8142 vor. Das Steuerzeichen ist hier also Absicht.
    // eslint-disable-next-line no-control-regex
    const trimmed = line.replace(/^\x1e/, '').trim()
    if (trimmed.length === 0) continue
    lines++

    let feature: GeoJsonFeature
    try {
      feature = JSON.parse(trimmed) as GeoJsonFeature
    } catch {
      continue
    }

    const tags = tagsOf(feature.properties)
    const groups = classifyAll(tags)
    if (groups.length === 0) {
      unclassified++
      continue
    }

    const coords = centroidOf(feature.geometry ?? null)
    if (!coords) {
      withoutGeometry++
      continue
    }

    const ref = refFromId(feature.id)
    if (!ref) {
      withoutGeometry++
      continue
    }

    for (const group of groups) counts[group.id] = (counts[group.id] ?? 0) + 1
    objects.push({ ref, tags, coords, groups })
  }

  return { objects, lines, unclassified, withoutGeometry, counts }
}
