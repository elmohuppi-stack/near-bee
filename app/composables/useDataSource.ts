/**
 * Der Adapter, der die Datenherkunft von allem darüber trennt.
 *
 * Statischer Weg (v1) und Live-Betrieb (v3) sind dieselbe Architektur, nicht
 * zwei: identisches Format, einmal aus einer Datei, einmal aus einer API.
 * Deshalb ist v3 eine zweite Implementierung dieses Interfaces und kein Umbau
 * (docs/PLAN.md 4).
 */
import type { Meta, Poi } from '#shared/schema'

export interface DataSource {
  /** Alle Orte eines Gebiets. */
  pois(regionId: string): Promise<Poi[]>
  /** Metadaten des Gebiets: Zentrum, BBOX, Relief, Stand, Attribution. */
  meta(regionId: string): Promise<Meta>
}

/**
 * Statische Dateien brauchen beim Server-Rendering eine **absolute** URL.
 * Mit relativem Pfad landet der Abruf im Vue-Router statt bei der Datei
 * (`No match found for location with path /data/...`) und die Seite rendert den
 * Fehlerzweig. Im Browser ist der relative Pfad dagegen richtig.
 */
function assetUrl(path: string): string {
  if (import.meta.server) {
    const url = useRequestURL()
    return new URL(path, url.origin).toString()
  }
  return path
}

/** v1: vorgebaute Dateien unter /data/regions/<id>/. */
function createLocalSource(): DataSource {
  return {
    async pois(regionId) {
      return await $fetch<Poi[]>(assetUrl(`/data/regions/${regionId}/pois.json`))
    },
    async meta(regionId) {
      return await $fetch<Meta>(assetUrl(`/data/regions/${regionId}/meta.json`))
    },
  }
}

/**
 * v3: derselbe Rückgabetyp, aus der Bbox-API mit Lazy Cache.
 * Noch nicht angeschlossen — steht hier, damit die Grenze sichtbar bleibt.
 */
function createRemoteSource(): DataSource {
  return {
    async pois(regionId) {
      return await $fetch<Poi[]>('/api/pois', { query: { region: regionId } })
    },
    async meta(regionId) {
      return await $fetch<Meta>('/api/meta', { query: { region: regionId } })
    },
  }
}

let source: DataSource | null = null

export function useDataSource(): DataSource {
  if (!source) {
    const mode = useRuntimeConfig().public.dataSource
    source = mode === 'remote' ? createRemoteSource() : createLocalSource()
  }
  return source
}

/** Nur für Tests: Quelle austauschen. */
export function __setDataSource(next: DataSource | null) {
  source = next
}
