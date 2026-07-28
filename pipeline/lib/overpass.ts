/**
 * Overpass-Client. Overpass ist eine Gemeinschaftsressource — dieser Client
 * fragt strikt sequenziell, mit Pause zwischen den Anfragen, eigenem
 * User-Agent und Wiederholung nur bei 429/504 (docs/PLAN.md 3.2).
 */
/**
 * Mehrere Instanzen, weil die Hauptinstanz bei großen BBOX-Abfragen regelmäßig
 * mit 504 abbricht. Reihenfolge = Präferenz; bei 429/504 wandert der Client zur
 * nächsten weiter, statt dieselbe Instanz erneut zu belasten.
 */
const ENDPOINTS = process.env.OVERPASS_ENDPOINTS?.split(',').map((s) => s.trim()) ?? [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
]
const USER_AGENT = 'repere-pipeline/0.1 (+https://github.com/elmarhepp/near-bee)'

export interface OverpassElement {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  center?: { lat: number; lon: number }
  tags?: Record<string, string>
}

export interface OverpassResponse {
  elements: OverpassElement[]
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

let lastRequestAt = 0
/** Overpass ist eine Gemeinschaftsressource. 4 s Abstand ist nicht Vorsicht,
 *  sondern die Bedingung dafür, überhaupt bedient zu werden — bei 1,5 s hat die
 *  Hauptinstanz nach wenigen Abfragen mit 429 abgewiesen. */
const MIN_GAP_MS = 4000
/** Nach einem vollen Durchlauf aller Instanzen einmal länger warten und erneut
 *  versuchen, statt sofort aufzugeben. */
const COOLDOWN_MS = 30_000

export async function overpass(query: string): Promise<OverpassResponse> {
  try {
    return await tryAllEndpoints(query)
  } catch (firstError) {
    process.stderr.write(
      `  alle Instanzen belegt — ${COOLDOWN_MS / 1000}s Pause, dann ein zweiter Versuch\n`,
    )
    await sleep(COOLDOWN_MS)
    try {
      return await tryAllEndpoints(query)
    } catch {
      throw firstError
    }
  }
}

async function tryAllEndpoints(query: string): Promise<OverpassResponse> {
  let lastError: unknown

  for (const [index, endpoint] of ENDPOINTS.entries()) {
    const gap = Date.now() - lastRequestAt
    if (gap < MIN_GAP_MS) await sleep(MIN_GAP_MS - gap)
    lastRequestAt = Date.now()

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': USER_AGENT,
        },
        body: new URLSearchParams({ data: query }),
      })

      if (response.ok) return (await response.json()) as OverpassResponse

      const body = await response.text().catch(() => '')
      lastError = new Error(`${response.status} ${response.statusText}: ${body.slice(0, 200)}`)

      // 429 = Rate Limit, 504 = Gateway Timeout. Weiterziehen statt dieselbe
      // Instanz erneut zu belasten.
      if (response.status !== 429 && response.status !== 504) throw lastError
    } catch (error) {
      lastError = error
    }

    const host = new URL(endpoint).host
    const next = ENDPOINTS[index + 1]
    process.stderr.write(
      `  ${host}: ${lastError instanceof Error ? lastError.message.split('\n')[0] : lastError}` +
        `${next ? ` — weiter zu ${new URL(next).host}` : ''}\n`,
    )
  }

  throw new Error(
    `Alle ${ENDPOINTS.length} Overpass-Instanzen fehlgeschlagen. Letzter Fehler: ` +
      `${lastError instanceof Error ? lastError.message : lastError}`,
  )
}

/** Zählergebnis aus `out count;`. */
export function readCount(response: OverpassResponse): {
  total: number
  nodes: number
  ways: number
  relations: number
} {
  const tags = response.elements[0]?.tags ?? {}
  return {
    total: Number(tags.total ?? 0),
    nodes: Number(tags.nodes ?? 0),
    ways: Number(tags.ways ?? 0),
    relations: Number(tags.relations ?? 0),
  }
}

/** Punktgeometrie für jedes Element — `out center` liefert für Ways und
 *  Relations einen Mittelpunkt. */
export function coordsOf(el: OverpassElement): { lat: number; lng: number } | null {
  if (typeof el.lat === 'number' && typeof el.lon === 'number') {
    return { lat: el.lat, lng: el.lon }
  }
  if (el.center) return { lat: el.center.lat, lng: el.center.lon }
  return null
}
