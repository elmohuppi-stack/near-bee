/**
 * Quellenneutrale Zwischenform.
 *
 * Overpass und osmium liefern dieselben OSM-Objekte in verschiedener Verpackung.
 * `normalize` soll keine von beiden kennen — deshalb reduzieren beide Quellen auf
 * diese Form. Dasselbe Prinzip wie der `DataSource`-Adapter im Frontend: die
 * Herkunft steckt an genau einer Stelle.
 */
import type { TagGroup } from '../sources/osm-tags.ts'

export interface RawOsmObject {
  /** `node/123456`, `way/456`, `relation/789` — Grundlage der stabilen POI-ID. */
  ref: string
  tags: Record<string, string>
  /** Punktgeometrie. Bei Overpass aus `out center`, bei osmium selbst gerechnet. */
  coords: { lat: number; lng: number }
  /**
   * Alle Gruppen, in die das Objekt fällt. Mehrere sind normal: `historic=mine`
   * ist Kultur *und* Bergbau — die Themen werden zusammengeführt, das Objekt
   * bleibt eines.
   */
  groups: TagGroup[]
}
