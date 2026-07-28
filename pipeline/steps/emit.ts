/**
 * Schreibt das Ergebnis und prüft die Abnahmekriterien (docs/PLAN.md 5.4).
 *
 * Die Zod-Validierung ist hier kein Beiwerk: sie ist die Grenze, an der
 * Rohdaten zu Nutzdaten werden. Was sie nicht passiert, kommt nicht ins
 * Frontend (docs/PLAN.md 10).
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import type { Meta, Poi } from '../../shared/schema.ts'
import { Poi as PoiSchema, SCHEMA_VERSION } from '../../shared/schema.ts'
import type { Region } from '../lib/region.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

const ATTRIBUTION = [
  'Kartendaten © OpenStreetMap-Mitwirkende, ODbL 1.0',
  'Kontext und Fakten: Wikidata, CC0 1.0',
  'Beschreibungen: Wikipedia / Wikivoyage, CC BY-SA',
  'Bilder: Wikimedia Commons, Lizenz je Datei',
]

export interface EmitReport {
  written: number
  invalid: { id: string; issues: string }[]
  byCategory: Record<string, number>
  byMode: Record<string, number>
  byOpeningStatus: Record<string, number>
  withSummary: number
  withImage: number
  withInception: number
  bytes: number
}

export async function emit(
  region: Region,
  pois: Poi[],
  counts: Record<string, number>,
): Promise<EmitReport> {
  const valid: Poi[] = []
  const invalid: { id: string; issues: string }[] = []

  for (const poi of pois) {
    const result = PoiSchema.safeParse(poi)
    if (result.success) {
      valid.push(result.data)
    } else {
      invalid.push({
        id: poi.id ?? '(ohne id)',
        issues: z.prettifyError(result.error).replace(/\n/g, ' · '),
      })
    }
  }

  // Nach Kategorie und Name sortiert: ein stabiler Diff, solange sich die Daten
  // nicht wirklich ändern.
  valid.sort((a, b) => a.cat.localeCompare(b.cat) || a.nameLocal.localeCompare(b.nameLocal, 'de'))

  const dir = join(ROOT, 'public', 'data', 'regions', region.id)
  await mkdir(dir, { recursive: true })

  const poisJson = JSON.stringify(valid)
  await writeFile(join(dir, 'pois.json'), poisJson)

  const meta: Meta = {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: new Date().toISOString(),
    region: {
      id: region.id,
      label: region.label,
      center: region.center,
      bbox: region.bbox,
      relief: reliefOf(valid),
      timezone: region.timezone,
    },
    counts,
    attribution: ATTRIBUTION,
  }
  await writeFile(join(dir, 'meta.json'), JSON.stringify(meta, null, 2))

  return {
    written: valid.length,
    invalid,
    byCategory: tally(valid, (p) => p.cat),
    byMode: tally(valid, (p) => p.mode),
    byOpeningStatus: tally(valid, (p) => p.openingStatus),
    withSummary: valid.filter((p) => p.summary !== null).length,
    withImage: valid.filter((p) => p.image !== null).length,
    withInception: valid.filter((p) => p.inception !== null).length,
    bytes: Buffer.byteLength(poisJson),
  }
}

/** Lokaler Höhenunterschied. Entscheidet, ob das Höhenband überhaupt etwas
 *  aussagt — unter ~600 m klappt es ein (docs/PLAN.md 7.3). */
function reliefOf(pois: Poi[]): number | null {
  const elevations = pois.map((p) => p.elevation).filter((e): e is number => e !== null)
  if (elevations.length < 5) return null
  return Math.max(...elevations) - Math.min(...elevations)
}

function tally<T>(items: T[], key: (item: T) => string): Record<string, number> {
  const out: Record<string, number> = {}
  for (const item of items) {
    const k = key(item)
    out[k] = (out[k] ?? 0) + 1
  }
  return out
}
