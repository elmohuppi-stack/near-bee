<script setup lang="ts">
// MapLibre 6 hat KEINEN Default-Export mehr, nur benannte (85 Stück).
// `import maplibregl from 'maplibre-gl'` scheitert erst im Browser bei der
// Hydration — das Server-Rendering läuft durch, weshalb eine curl-Prüfung das
// nicht sieht.
import {
  AttributionControl,
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Poi } from '#shared/schema'
import { displayName } from '#shared/schema'

const props = defineProps<{
  pois: Poi[]
  center: { lat: number, lng: number }
  selectedId?: string | null
  /** Freigegebener Standort. Nur zum Anzeigen und Zentrieren — verlässt den
   *  Browser nicht (docs/PLAN.md 11.2). */
  userLocation?: { lat: number, lng: number, accuracy: number } | null
}>()

const emit = defineEmits<{ select: [id: string] }>()

const config = useRuntimeConfig()
const container = ref<HTMLDivElement | null>(null)
let map: MapLibreMap | null = null
let markers: Marker[] = []
/** Marker-Elemente nach POI-Kennung, damit sich die Hervorhebung ohne
 *  Neuaufbau umhängen lässt. */
const pinElements = new Map<string, HTMLElement>()
let hereMarker: Marker | null = null

/** Panel: 340 px breit, 12 px Rand. Auf schmalen Schirmen ein Sheet unten. */
const PANEL_WIDTH = 352
const SHEET_BREAKPOINT = 720

/** Anzahl gleichzeitig gezeichneter Marker. Darüber überdecken sich die Pins in
 *  dichten Gebieten ohnehin — dann ist Clustering die richtige Antwort, nicht
 *  mehr Marker (docs/PLAN.md 7.2). */
const MAX_MARKERS = 400

/**
 * Marker statt einer GeoJSON-Ebene: bei einigen Hundert sichtbaren Treffern ist
 * das einfacher und erlaubt echte Knöpfe mit Tastaturfokus. Bei vierstelligen
 * Trefferzahlen gehört das auf eine `symbol`-Ebene mit Clustering.
 */
function renderMarkers() {
  if (!map) return
  for (const marker of markers) marker.remove()
  markers = []
  pinElements.clear()

  for (const poi of props.pois.slice(0, MAX_MARKERS)) {
    const el = document.createElement('button')
    el.type = 'button'
    el.className = 'poi-pin'
    if (poi.id === props.selectedId) el.classList.add('poi-pin--selected')
    el.style.setProperty('--pin', `var(--cat-${poi.cat})`)
    el.title = displayName(poi)
    el.setAttribute('aria-label', displayName(poi))

    // Auswahl statt Seitenwechsel: das Panel öffnet über der Karte, die Karte
    // bleibt stehen und behält Ausschnitt und Zoom.
    el.addEventListener('click', () => emit('select', poi.id))

    pinElements.set(poi.id, el)
    markers.push(new Marker({ element: el }).setLngLat([poi.lng, poi.lat]).addTo(map))
  }
}

/**
 * Ausschnitt auf die Treffer legen.
 *
 * Vorher standen `center` und `zoom: 9` fest — das hatte nichts damit zu tun, wo
 * die Treffer wirklich liegen: bei einem 10-km-Datenbestand zeigte die Karte
 * einen rund 200 km breiten Ausschnitt mit einem Klumpen darin.
 *
 * Wird auch bei Filterwechsel neu gelegt: schaltet man auf „Höhlen", soll die
 * Karte dorthin gehen, wo die Höhlen sind.
 */
function fitToPois({ animate = true }: { animate?: boolean } = {}) {
  if (!map) return
  const pois = props.pois.slice(0, MAX_MARKERS)
  if (pois.length === 0) return

  const bounds = new LngLatBounds()
  for (const poi of pois) bounds.extend([poi.lng, poi.lat])

  const isSheet = (map.getCanvas().clientWidth || 0) < SHEET_BREAKPOINT
  // Rechts Platz lassen, solange ein Panel offen ist — sonst liegt ein Teil der
  // Treffer darunter.
  const panelOpen = Boolean(props.selectedId)
  map.fitBounds(bounds, {
    padding: {
      top: 48,
      left: 48,
      bottom: isSheet && panelOpen ? 320 : 48,
      right: !isSheet && panelOpen ? PANEL_WIDTH + 48 : 48,
    },
    // Ein einzelner Treffer soll nicht auf Straßenniveau heranzoomen.
    maxZoom: 13,
    duration: animate ? 500 : 0,
  })
}

/**
 * Hervorhebung nur umhängen, **nicht** die Marker neu bauen.
 *
 * Vorher wurden bei jeder Auswahl alle 400 Marker entfernt und neu gesetzt —
 * mitten in der laufenden `easeTo`-Animation. Dadurch verschoben sich Karte und
 * Marker sichtbar gegeneinander: die Marker wurden an ihrer momentanen
 * Zwischenposition neu angelegt, während die Karte weiterlief.
 */
function updateHighlight(nextId: string | null | undefined, previousId?: string | null) {
  if (previousId) pinElements.get(previousId)?.classList.remove('poi-pin--selected')
  if (nextId) pinElements.get(nextId)?.classList.add('poi-pin--selected')
}

onMounted(() => {
  if (!container.value) return

  map = new MapLibreMap({
    container: container.value,
    style: config.public.mapStyleUrl,
    // Nur ein Startwert, bis die Treffer bekannt sind — der endgültige
    // Ausschnitt kommt aus `fitToPois()`.
    center: [props.center.lng, props.center.lat],
    zoom: 9,
    attributionControl: false,
  })

  map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
  // Attribution ist bei ODbL Pflicht, nicht Zierde (docs/PLAN.md 11.1).
  map.addControl(
    new AttributionControl({
      compact: true,
      customAttribution: config.public.mapAttribution,
    }),
  )

  map.on('load', () => {
    renderMarkers()
    renderHere()
    // Rangfolge beim Start: freigegebener Standort, sonst der Trefferausschnitt.
    if (props.userLocation) {
      map!.jumpTo({ center: [props.userLocation.lng, props.userLocation.lat], zoom: 11 })
    } else {
      fitToPois({ animate: false })
    }
  })
})

/**
 * „Du bist hier". Eigener Marker, damit er nicht mit den POIs neu aufgebaut
 * wird und beim Filtern stehen bleibt.
 */
function renderHere() {
  if (!map) return
  hereMarker?.remove()
  hereMarker = null
  if (!props.userLocation) return

  const el = document.createElement('div')
  el.className = 'here-pin'
  el.setAttribute('aria-label', 'Dein Standort')
  el.title = `Dein Standort (±${Math.round(props.userLocation.accuracy)} m)`
  hereMarker = new Marker({ element: el })
    .setLngLat([props.userLocation.lng, props.userLocation.lat])
    .addTo(map)
}

onUnmounted(() => {
  for (const marker of markers) marker.remove()
  hereMarker?.remove()
  map?.remove()
  map = null
})

/**
 * Standortfreigabe hat Vorrang vor dem Trefferausschnitt: wer „mein Standort"
 * drückt, will dorthin — nicht auf die Gesamtmenge sehen.
 */
watch(
  () => props.userLocation,
  (loc) => {
    renderHere()
    if (!map || !loc) return
    map.easeTo({ center: [loc.lng, loc.lat], zoom: Math.max(map.getZoom(), 11), duration: 600 })
  },
)

// Nur bei geänderter Treffermenge neu aufbauen — Auswahl ändert keine Marker.
watch(() => props.pois, () => {
  renderMarkers()
  fitToPois()
})

/**
 * Auswahl: Hervorhebung umhängen und **nur wenn nötig** schwenken.
 *
 * Der Marker-Bestand bleibt unangetastet — vorher wurden alle 400 Marker mitten
 * in der Animation neu aufgebaut, wodurch Karte und Marker sichtbar
 * gegeneinander verrutschten.
 *
 * Geschwenkt wird nur, wenn der Ort hinter dem Panel oder außerhalb des
 * Ausschnitts liegt. Jede Bewegung, die der Nutzer nicht braucht, wirkt wie ein
 * Fehler.
 */
watch(
  () => props.selectedId,
  (id, previous) => {
    updateHighlight(id, previous)
    if (!map || !id) return

    const poi = props.pois.find((p) => p.id === id)
    if (!poi) return

    const canvas = map.getCanvas()
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    const point = map.project([poi.lng, poi.lat])

    const isSheet = width < SHEET_BREAKPOINT
    // Sichtbarer Bereich neben bzw. über dem Panel, mit etwas Luft am Rand.
    const margin = 48
    const visible = isSheet
      ? { left: margin, right: width - margin, top: margin, bottom: height * 0.18 }
      : { left: margin, right: width - PANEL_WIDTH - margin, top: margin, bottom: height - margin }

    const hidden =
      point.x < visible.left ||
      point.x > visible.right ||
      point.y < visible.top ||
      point.y > visible.bottom
    if (!hidden) return

    // Der Ort soll in der Mitte des *freien* Bereichs landen, nicht in der Mitte
    // des Canvas — sonst schiebt ihn das Panel gleich wieder zu.
    const offset: [number, number] = isSheet
      ? [0, -(height * 0.22)]
      : [-(PANEL_WIDTH / 2), 0]
    map.easeTo({ center: [poi.lng, poi.lat], offset, duration: 450 })
  },
)
</script>

<template>
  <div
    ref="container"
    class="lens-map"
  />
</template>

<style>
/* Nicht scoped: die Marker-Elemente entstehen außerhalb des Komponentenbaums. */
.poi-pin {
  display: block;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--pin, var(--ink-3));
  border: 2px solid var(--surface);
  box-shadow: 0 1px 4px rgb(22 35 44 / 40%);
  cursor: pointer;
  transition: transform 0.12s;
}

.poi-pin:hover,
.poi-pin:focus-visible {
  transform: scale(1.5);
  z-index: 3;
}

.here-pin {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--cobalt);
  border: 2.5px solid #fff;
  box-shadow: 0 0 0 1px rgb(22 35 44 / 25%);
  position: relative;
}

.here-pin::after {
  content: '';
  position: absolute;
  inset: -11px;
  border-radius: 50%;
  border: 1px solid var(--cobalt);
  opacity: 0.35;
}

.poi-pin--selected {
  transform: scale(1.8);
  border-color: var(--ink);
  box-shadow: 0 0 0 3px rgb(27 94 140 / 35%);
  z-index: 4;
}
</style>

<style scoped>
.lens-map {
  flex: 1;
  min-height: 0;
  width: 100%;
}
</style>
