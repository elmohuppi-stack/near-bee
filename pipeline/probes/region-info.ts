/** Gibt Gebietsdaten als Shell-lesbare Zeilen aus. Damit müssen die Skripte die
 *  BBOX nicht doppelt kennen. */
import { REGIONS } from '../regions/index.ts'
import { overpassBBox } from '../lib/region.ts'

const id = process.argv[2]
const region = id ? REGIONS[id] : undefined
if (!region) {
  console.error(`Unbekanntes Gebiet "${id}". Verfügbar: ${Object.keys(REGIONS).join(', ')}`)
  process.exit(1)
}
const { bbox } = region
process.stdout.write(
  [
    `REGION_ID=${region.id}`,
    `REGION_LABEL=${region.label}`,
    `OSM_COUNTRY=${region.osmCountry}`,
    `BBOX_OVERPASS=${overpassBBox(bbox)}`,
    `BBOX_OSMIUM=${bbox.west},${bbox.south},${bbox.east},${bbox.north}`,
  ].join('\n'),
)
