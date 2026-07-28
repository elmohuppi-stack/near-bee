/**
 * Dateicache für Rohantworten. Jeder Schritt ist damit einzeln wiederholbar,
 * ohne fremde Dienste erneut zu belasten (docs/PLAN.md 5).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const CACHE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '.cache')

export async function cached<T>(
  key: string,
  produce: () => Promise<T>,
  { force = false }: { force?: boolean } = {},
): Promise<T> {
  const path = join(CACHE_DIR, `${key}.json`)

  if (!force) {
    try {
      return JSON.parse(await readFile(path, 'utf8')) as T
    } catch {
      // kein Treffer — weiter unten neu holen
    }
  }

  const value = await produce()
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, JSON.stringify(value))
  return value
}

export async function writeCache(key: string, value: unknown): Promise<void> {
  const path = join(CACHE_DIR, `${key}.json`)
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, JSON.stringify(value, null, 2))
}
