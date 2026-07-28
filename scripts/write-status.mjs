#!/usr/bin/env node
/**
 * Schreibt public/data/status.json fort.
 *
 * Das ist der operative Zustand, den sonst niemand sieht: welche Länder liegen
 * vor, von wann, wie groß, was ist gescheitert. Die App zeigt es an, die
 * Admin-Seite liest es (docs/PLAN.md 6.3).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const STATUS_PATH = join(ROOT, 'public', 'data', 'status.json')

const [country, ...rest] = process.argv.slice(2)
if (!country) {
  console.error('Aufruf: write-status.mjs <land> [--error <text>] [--objects <n>] …')
  process.exit(1)
}

function flag(name) {
  const index = rest.indexOf(`--${name}`)
  return index >= 0 ? rest[index + 1] : undefined
}

const num = (name) => {
  const raw = flag(name)
  return raw === undefined ? null : Number(raw)
}

const status = await readFile(STATUS_PATH, 'utf8')
  .then((text) => JSON.parse(text))
  .catch(() => ({ updatedAt: null, countries: {} }))

const error = flag('error')

status.countries[country] = {
  country,
  startedAt: flag('started') ?? null,
  finishedAt: new Date().toISOString(),
  ok: !error,
  error: error ?? null,
  rawBytes: num('raw-bytes'),
  filteredBytes: num('filtered-bytes'),
  geojsonBytes: num('geojson-bytes'),
  objects: num('objects'),
}
status.updatedAt = new Date().toISOString()

await mkdir(dirname(STATUS_PATH), { recursive: true })
await writeFile(STATUS_PATH, `${JSON.stringify(status, null, 2)}\n`)
