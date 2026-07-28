/** Alle bekannten Gebiete. Gebiete sind Konfiguration, nicht Code. */
import type { Region } from '../lib/region.ts'
import valmeinier from './valmeinier.ts'

export const REGIONS: Record<string, Region> = {
  valmeinier,
}
