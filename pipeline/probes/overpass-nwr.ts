/**
 * Probe zu Befund B1: findet `node[...]` die Zielobjekte, oder braucht es `nwr[...]`?
 *
 * Prüft zweierlei:
 *   1. Trefferzahl je Tag-Gruppe in beiden Varianten (billig über `out count;`).
 *   2. Ob `Lac des Cerces` — der Vorzeige-POI des eigenen Mockups — gefunden wird.
 *      Der See ist in OSM ein Way, also darf er in der `node`-Variante fehlen.
 *
 * Aufruf: pnpm probe:overpass
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import baseRegion from '../regions/valmeinier.ts'
import { bboxDistancesKm, defineRegion, overpassBBox } from '../lib/region.ts'
import { coordsOf, overpass, readCount } from '../lib/overpass.ts'
import { TAG_GROUPS, buildQuery } from '../sources/osm-tags.ts'

/**
 * Der Radius ist überschreibbar (`--radius=20`), weil die öffentliche
 * Overpass-Instanz bei der vollen Gebiets-BBOX regelmäßig in den
 * Gateway-Timeout läuft. Für die Aussage der Probe — findet `node` die Objekte
 * oder nicht — genügt ein kleineres Gebiet; für die Abnahme-Grenzen braucht es
 * den vollen Radius.
 */
const radiusArg = process.argv.find((a) => a.startsWith('--radius='))
const radiusKm = radiusArg ? Number(radiusArg.split('=')[1]) : baseRegion.radiusKm

const region =
  radiusKm === baseRegion.radiusKm
    ? baseRegion
    : defineRegion({
        id: baseRegion.id,
        label: baseRegion.label,
        center: baseRegion.center,
        radiusKm,
        bias: baseRegion.bias,
        timezone: baseRegion.timezone,
        countryCode: baseRegion.countryCode,
        osmCountry: baseRegion.osmCountry,
      })

const bbox = overpassBBox(region.bbox)

function pad(s: string, n: number) {
  return s.length >= n ? s : s + ' '.repeat(n - s.length)
}
function padLeft(s: string, n: number) {
  return s.length >= n ? s : ' '.repeat(n - s.length) + s
}

/**
 * Teilergebnisse überleben einen Abbruch. Bei einer fremden, überlasteten
 * Instanz ist das der Unterschied zwischen "von vorn" und "weiter".
 */
const CACHE_PATH = new URL(
  `../.cache/probe-nwr-${radiusKm}km.json`,
  import.meta.url,
)

interface GroupResult {
  node: number
  nwr: number
  nodes: number
  ways: number
  relations: number
}

async function loadCache(): Promise<Record<string, GroupResult>> {
  try {
    return JSON.parse(await readFile(CACHE_PATH, 'utf8')) as Record<string, GroupResult>
  } catch {
    return {}
  }
}

async function saveCache(cache: Record<string, GroupResult>): Promise<void> {
  await mkdir(new URL('../.cache/', import.meta.url), { recursive: true })
  await writeFile(CACHE_PATH, JSON.stringify(cache, null, 2))
}

async function main() {
  console.log(`\nGebiet: ${region.label} (${region.id})`)
  console.log(`Zentrum: ${region.center.lat}, ${region.center.lng} · Radius ${region.radiusKm} km`)
  console.log(`BBOX: ${bbox}`)

  const d = bboxDistancesKm(region)
  console.log(
    `Kantenabstand: Nord ${d.north} km · Süd ${d.south} km · Ost ${d.east} km · West ${d.west} km`,
  )
  console.log(
    '  (der alte Plan hatte hier 46 km Nord gegen 20 km Süd bei behaupteten 60 km — Befund B2)\n',
  )

  const cache = await loadCache()
  const cachedCount = Object.keys(cache).length
  if (cachedCount > 0) {
    console.log(`${cachedCount} Gruppe(n) aus dem Cache — nur die fehlenden werden abgefragt.\n`)
  }

  const only = process.argv.find((a) => a.startsWith('--groups='))?.split('=')[1]?.split(',')
  const wanted = only ? TAG_GROUPS.filter((g) => only.includes(g.id)) : TAG_GROUPS

  let incomplete = false
  for (const group of wanted) {
    if (cache[group.id]) continue
    try {
      const nodeCount = readCount(await overpass(buildQuery(group, bbox, 'node', 'count')))
      const nwrCount = readCount(await overpass(buildQuery(group, bbox, 'nwr', 'count')))
      cache[group.id] = {
        node: nodeCount.total,
        nwr: nwrCount.total,
        nodes: nwrCount.nodes,
        ways: nwrCount.ways,
        relations: nwrCount.relations,
      }
      await saveCache(cache)
      process.stderr.write(`  ✓ ${group.id}\n`)
    } catch (error) {
      incomplete = true
      process.stderr.write(
        `  ✗ ${group.id}: ${error instanceof Error ? error.message.split('\n')[0] : error}\n`,
      )
    }
  }

  console.log(
    '\n' +
      pad('Gruppe', 12) +
      padLeft('node', 8) +
      padLeft('nwr', 8) +
      padLeft('fehlten', 12) +
      '   Aufteilung nwr',
  )
  console.log('─'.repeat(80))

  let totalNode = 0
  let totalNwr = 0
  for (const group of TAG_GROUPS) {
    const r = cache[group.id]
    if (!r) {
      console.log(pad(group.id, 12) + padLeft('—', 8) + padLeft('—', 8) + padLeft('offen', 12))
      continue
    }
    totalNode += r.node
    totalNwr += r.nwr
    const missed = r.nwr - r.node
    const share = r.nwr > 0 ? Math.round((missed / r.nwr) * 100) : 0
    console.log(
      pad(group.id, 12) +
        padLeft(String(r.node), 8) +
        padLeft(String(r.nwr), 8) +
        padLeft(`${missed} (${share}%)`, 12) +
        `   ${r.nodes}n / ${r.ways}w / ${r.relations}r`,
    )
  }

  console.log('─'.repeat(80))
  const missedTotal = totalNwr - totalNode
  const missedShare = totalNwr > 0 ? Math.round((missedTotal / totalNwr) * 100) : 0
  console.log(
    pad('SUMME', 12) +
      padLeft(String(totalNode), 8) +
      padLeft(String(totalNwr), 8) +
      padLeft(`${missedTotal} (${missedShare}%)`, 12),
  )
  if (incomplete) {
    console.log('\nUnvollständig. Erneut aufrufen — fertige Gruppen kommen aus dem Cache.')
  }

  // ── Gegenprobe am konkreten Objekt ────────────────────────────────────────
  console.log('\nGegenprobe: "Lac des Cerces"')
  for (const element of ['node', 'nwr'] as const) {
    const query = `[out:json][timeout:60];\n(\n  ${element}["name"~"Cerces"](${bbox});\n);\nout center tags;`
    const result = await overpass(query)
    const hits = result.elements
      .filter((e) => e.tags?.name)
      .map((e) => {
        const c = coordsOf(e)
        return `${e.type}/${e.id}  ${e.tags!.name}${c ? `  (${c.lat.toFixed(4)}, ${c.lng.toFixed(4)})` : '  [keine Geometrie]'}`
      })
    console.log(`  ${pad(element, 5)} → ${hits.length} Treffer`)
    for (const hit of hits.slice(0, 6)) console.log(`          ${hit}`)
  }

  // ── Abnahme-Kandidaten für die Kategorie-Grenzen ───────────────────────────
  console.log(
    `\nZur Abnahme (docs/PLAN.md 5.4) — Rohtreffer je Gruppe bei ${radiusKm} km, vor Namensfilter:`,
  )
  for (const group of TAG_GROUPS) {
    const r = cache[group.id]
    console.log(`  ${pad(group.id, 12)} ${r ? `nwr = ${r.nwr}` : 'offen'}`)
  }
  console.log('')
}

main().catch((error) => {
  console.error('\nProbe fehlgeschlagen:', error instanceof Error ? error.message : error)
  process.exitCode = 1
})
