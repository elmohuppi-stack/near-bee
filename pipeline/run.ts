/**
 * Pipeline-CLI.
 *
 *   pnpm pipeline                              osmium-Ausschnitt, Referenzgebiet
 *   pnpm pipeline --source=overpass            über Overpass (Entwicklung)
 *   pnpm pipeline --region=valmeinier
 *   pnpm pipeline --radius=25                  Radius überschreiben
 *   pnpm pipeline --force                      Overpass-Cache umgehen
 *   pnpm pipeline --groups=historic,nature     nur einzelne Tag-Gruppen (Overpass)
 *
 * Die Quelle ist austauschbar (docs/PLAN.md E7): `osmium` liest den lokalen
 * Gebietsausschnitt und ist der Weg für echte Läufe; `overpass` fragt live und
 * ist bequem für Entwicklung, aber langsam und unzuverlässig.
 */
import type { Region } from './lib/region.ts'
import { bboxDistancesKm, defineRegion } from './lib/region.ts'
import { REGIONS } from './regions/index.ts'
import type { RawOsmObject } from './lib/raw.ts'
import { fetchOverpass } from './sources/osm.ts'
import { readOsmiumRegion } from './sources/osmium.ts'
import { normalize } from './steps/normalize.ts'
import { emit } from './steps/emit.ts'

function arg(name: string): string | undefined {
  return process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=')
}
const flag = (name: string) => process.argv.includes(`--${name}`)

async function main() {
  const regionId = arg('region') ?? 'valmeinier'
  const base = REGIONS[regionId]
  if (!base) {
    throw new Error(
      `Unbekanntes Gebiet "${regionId}". Verfügbar: ${Object.keys(REGIONS).join(', ')}`,
    )
  }

  /**
   * Radius überschreibbar. Für den Overpass-Weg oft nötig: die öffentlichen
   * Instanzen brechen bei großen BBOX-Abfragen mit 504 ab. Beim osmium-Weg gibt
   * es diesen Zwang nicht.
   */
  const radiusOverride = arg('radius')
  const region: Region = radiusOverride
    ? defineRegion({
        id: base.id,
        label: base.label,
        center: base.center,
        radiusKm: Number(radiusOverride),
        bias: base.bias,
        timezone: base.timezone,
        countryCode: base.countryCode,
        osmCountry: base.osmCountry,
      })
    : base

  const sourceName = (arg('source') ?? 'osmium') as 'osmium' | 'overpass'
  if (sourceName !== 'osmium' && sourceName !== 'overpass') {
    throw new Error(`Unbekannte Quelle "${sourceName}". Erlaubt: osmium, overpass`)
  }

  const d = bboxDistancesKm(region)
  console.log(`\n▪ Gebiet ${region.label} (${region.id}) · Quelle ${sourceName}`)
  console.log(
    `  BBOX ${region.bbox.south},${region.bbox.west},${region.bbox.north},${region.bbox.east}`,
  )
  console.log(
    `  Kanten: N ${d.north} · S ${d.south} · O ${d.east} · W ${d.west} km (Radius ${region.radiusKm} km + Bias)`,
  )

  let objects: RawOsmObject[]
  let counts: Record<string, number>

  if (sourceName === 'osmium') {
    console.log('\n▪ Gebietsausschnitt lesen')
    const result = await readOsmiumRegion(region)
    objects = result.objects
    counts = result.counts
    console.log(`  ${result.lines} Zeilen · ${objects.length} verwertbar`)
    console.log(
      `  ${result.unclassified} in keiner Gruppe (osmium filtert breiter — kein UND über zwei Schlüssel)`,
    )
    if (result.withoutGeometry > 0) {
      console.log(`  ${result.withoutGeometry} ohne verwertbare Geometrie`)
    }
  } else {
    console.log('\n▪ Overpass abfragen' + (flag('force') ? ' (Cache umgehen)' : ''))
    const result = await fetchOverpass(region, {
      force: flag('force'),
      groups: arg('groups')?.split(','),
    })
    objects = result.objects
    counts = result.counts
    console.log(`  ${objects.length} Objekte aus ${Object.keys(counts).length} Gruppen`)
    if (result.failed.length > 0) {
      console.log(
        `  fehlgeschlagen: ${result.failed.join(', ')} — erneut aufrufen, Rest kommt aus dem Cache`,
      )
    }
  }

  console.log('\n▪ Normalisieren')
  const { pois, dropped } = normalize(objects)
  console.log(`  ${pois.length} POIs · ${dropped} verworfen (Namenspflicht nicht erfüllt)`)

  console.log('\n▪ Schreiben und validieren')
  const report = await emit(region, pois, counts)

  console.log(`  ${report.written} POIs geschrieben · ${kb(report.bytes)} roh`)
  if (report.invalid.length > 0) {
    console.log(`  ${report.invalid.length} ungültig und deshalb NICHT geschrieben:`)
    for (const item of report.invalid.slice(0, 10)) {
      console.log(`    ${item.id}: ${item.issues}`)
    }
  }

  console.log('\n▪ Abnahme')
  line('nach Modus', report.byMode)
  line('nach Kategorie', report.byCategory)
  line('Öffnungszeiten', report.byOpeningStatus)
  console.log(`  mit Text:      ${report.withSummary} / ${report.written}`)
  console.log(`  mit Bild:      ${report.withImage} / ${report.written}`)
  console.log(`  mit Baujahr:   ${report.withInception} / ${report.written}`)

  const unknown = report.byOpeningStatus.unknown ?? 0
  if (report.written > 0) {
    const share = Math.round((unknown / report.written) * 100)
    console.log(
      `\n  Befund B4: ${unknown} von ${report.written} POIs (${share}%) haben keine ` +
        `auswertbaren Öffnungszeiten.\n  Der Filter muss sie ausweisen, nicht verschlucken.`,
    )
  }

  console.log(`\n✓ public/data/regions/${region.id}/\n`)
}

function line(label: string, counts: Record<string, number>) {
  const parts = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k} ${v}`)
  console.log(`  ${label.padEnd(14)} ${parts.join(' · ')}`)
}

function kb(bytes: number): string {
  return `${(bytes / 1024).toFixed(0)} kB`
}

main().catch((error) => {
  console.error('\nPipeline fehlgeschlagen:', error instanceof Error ? error.message : error)
  process.exitCode = 1
})
