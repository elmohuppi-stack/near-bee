import { defineRegion } from '../lib/region.ts'

/**
 * Referenzgebiet: Maurienne rund um Valmeinier.
 *
 * Der Bias weitet nach Süden und Westen, weil dort das Tal weiterführt und über
 * den Galibier das Briançonnais in erreichbarer Nähe liegt. Nach Norden ist er
 * gekappt: dort liegt hinter einem Gebirgszug die Tarentaise — luftlinienmäßig
 * nah, fahrzeitlich weit weg.
 */
export default defineRegion({
  id: 'valmeinier',
  label: 'Maurienne',
  center: { lat: 45.1832, lng: 6.4823 },
  radiusKm: 45,
  bias: { south: 1.3, west: 1.2, north: 0.7, east: 1 },
  timezone: 'Europe/Paris',
  countryCode: 'fr',
  osmCountry: 'france',
})
