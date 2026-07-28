<script setup lang="ts">
/**
 * Ortsdetails als Panel über der Karte — wie im Klickdummy.
 *
 * Vorher war das eine Vollseite. Das war für Erzähltext und Chat gedacht, aber
 * der Normalfall ist ein Ort mit drei Fakten: dafür ist eine ganze Seite absurd
 * und der Kartenkontext verloren. Panel bleibt Panel; wenn der Chat später mehr
 * Platz braucht, bekommt er einen eigenen Ausklapp-Schritt.
 *
 * Auf dem Handy wird daraus ein Sheet von unten (Mockup-Verhalten).
 */
import type { Poi } from '#shared/schema'
import { displayName, effortOf, epochOf } from '#shared/schema'
import type { PlaceContext } from '~/utils/openingHours'

const props = defineProps<{
  poi: Poi
  place: PlaceContext
  now: Date
  distanceKm?: number | null
}>()

const emit = defineEmits<{ close: [] }>()

const CAT_LABEL: Record<Poi['cat'], string> = {
  aussicht: 'Aussicht',
  natur: 'Natur',
  kultur: 'Kultur',
  huette: 'Hütte',
  essen: 'Essen',
  alltag: 'Alltag',
}

const EPOCH_LABEL: Record<string, string> = {
  vorgeschichte: 'Vorgeschichte',
  antike: 'Antike',
  mittelalter: 'Mittelalter',
  neuzeit: 'Neuzeit',
  industrie: 'Industriezeit',
  moderne: 'Moderne',
}

const EFFORT_LABEL: Record<string, string> = {
  green: 'leicht',
  blue: 'mittel',
  red: 'anspruchsvoll',
  black: 'alpin',
}

const RAINPROOF_LABEL: Record<string, string> = {
  indoor: 'drinnen',
  sheltered: 'überdacht',
  no: 'nein',
}

const CROWD_LABEL: Record<string, string> = {
  geheimtipp: 'kaum bekannt',
  bekannt: 'bekannt',
  postkarte: 'Hauptattraktion',
}

const SOURCE_LABEL: Record<string, string> = {
  osm: 'OSM',
  wikidata: 'Wikidata',
  wikipedia: 'Wikipedia',
  wikivoyage: 'Wikivoyage',
  commons: 'Commons',
}

const CROWD_FILL: Record<string, number> = { geheimtipp: 18, bekannt: 55, postkarte: 92 }

const name = computed(() => displayName(props.poi))
const effort = computed(() => effortOf(props.poi))
const epoch = computed(() => epochOf(props.poi.inception))
const opening = computed(() =>
  evaluateOpeningHours(props.poi.openingHours, props.place, props.poi.openingStatus, props.now),
)

/** Deeplink statt eigener Navigation: keyfrei, kostenlos, echte Fahrzeit in der
 *  App, der der Nutzer vertraut (docs/PLAN.md E6). */
const routeUrl = computed(
  () => `https://www.google.com/maps/dir/?api=1&destination=${props.poi.lat},${props.poi.lng}`,
)

const panel = ref<HTMLElement | null>(null)

/**
 * Escape schließt, und der Fokus wandert beim Öffnen hinein. Das Panel ist
 * bewusst **kein** Modal: die Karte daneben bleibt bedienbar, deshalb
 * `role="region"` statt `dialog` und keine Fokusfalle. Im Mockup war es ein
 * `role="dialog"` ohne alles, was das bedeutet.
 */
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
}

onMounted(() => {
  document.addEventListener('keydown', onKeydown)
  panel.value?.focus()
})
onUnmounted(() => document.removeEventListener('keydown', onKeydown))

watch(
  () => props.poi.id,
  () => panel.value?.focus(),
)
</script>

<template>
  <section
    ref="panel"
    class="panel"
    tabindex="-1"
    role="region"
    :aria-label="`Details zu ${name}`"
  >
    <button
      class="panel__close"
      aria-label="Details schließen"
      @click="emit('close')"
    >×</button>

    <span class="panel__eyebrow">
      <span
        class="lbl"
        :style="{ color: `var(--cat-${poi.cat})` }"
      >{{ CAT_LABEL[poi.cat] }}</span>
      <span
        v-if="epoch"
        class="lbl"
      >{{ EPOCH_LABEL[epoch] }}</span>
    </span>

    <h2>{{ name }}</h2>

    <p
      v-if="poi.summary"
      class="panel__summary"
    >{{ poi.summary }}</p>
    <p
      v-else
      class="panel__summary panel__summary--none"
    >Noch keine Beschreibung.</p>

    <div class="panel__actions">
      <a
        :href="routeUrl"
        class="btn"
        target="_blank"
        rel="noopener noreferrer"
      >Route dorthin</a>
      <a
        v-if="poi.url"
        :href="poi.url"
        class="btn btn--ghost"
        target="_blank"
        rel="noopener noreferrer"
      >Website</a>
    </div>

    <dl class="panel__facts">
      <template v-if="poi.elevation !== null">
        <dt>Höhe</dt>
        <dd class="mono">{{ poi.elevation.toLocaleString('de-DE') }} m</dd>
      </template>

      <template v-if="poi.inception !== null">
        <dt>Baujahr</dt>
        <dd class="mono">{{ poi.inception }}</dd>
      </template>

      <template v-if="distanceKm != null">
        <dt>Entfernung</dt>
        <dd class="mono">
          {{ distanceKm < 10 ? distanceKm.toFixed(1) : Math.round(distanceKm) }} km
          <small>Luftlinie</small>
        </dd>
      </template>

      <dt>Anspruch</dt>
      <dd>
        <span
          class="eff"
          :class="`eff--${effort}`"
        />
        {{ EFFORT_LABEL[effort] }}
      </dd>

      <dt>Zeiten</dt>
      <dd>
        <span :class="openingTagClass(opening.status)">{{ opening.label }}</span>
      </dd>

      <dt>Regenfest</dt>
      <dd>{{ RAINPROOF_LABEL[poi.rainproof] }}</dd>

      <dt>Andrang</dt>
      <dd>
        <span class="panel__meter"><i :style="{ width: `${CROWD_FILL[poi.crowdLevel]}%` }" /></span>
        <!-- Drei Stufen statt Prozentwert: die Signale tragen keine feinere
             Präzision (Befund B5). Der Balken zeigt die Stufe, nicht eine Zahl. -->
        <small>{{ CROWD_LABEL[poi.crowdLevel] }} · aus Quellensignalen geschätzt</small>
      </dd>
    </dl>

    <div
      v-if="poi.tags.length > 0"
      class="panel__tags"
    >
      <span
        v-for="tag in poi.tags"
        :key="tag"
        class="tag"
      >{{ tag }}</span>
      <span
        v-if="poi.summarySource === 'generated'"
        class="tag tag--unknown"
        title="Text aus den Sachdaten gebildet, nicht aus einer Quelle übernommen"
      >Text gebildet</span>
    </div>

    <span class="lbl panel__srclbl">Quellen</span>
    <div class="panel__sources">
      <a
        v-for="src in poi.sources"
        :key="`${src.id}:${src.ref}`"
        class="tag tag--mono"
        :href="src.url ?? undefined"
        target="_blank"
        rel="noopener noreferrer"
      >{{ SOURCE_LABEL[src.id] ?? src.id }}</a>
    </div>
    <p class="panel__lic">
      Geodaten ODbL, Beschreibungen je Quelle CC BY-SA. Attribution wird pro Ort
      mitgeführt — <NuxtLink to="/datenquellen">alle Quellen</NuxtLink>.
    </p>
  </section>
</template>

<style scoped>
.panel {
  position: absolute;
  z-index: 8;
  top: 12px;
  right: 12px;
  width: 340px;
  max-height: calc(100% - 24px);
  overflow-y: auto;
  background: var(--surface);
  border: 1px solid var(--line-2);
  border-radius: var(--r);
  box-shadow: 0 18px 44px -20px rgb(22 35 44 / 50%);
  padding: 16px 18px 18px;
}

.panel:focus {
  outline: none;
}

.panel__close {
  position: absolute;
  top: 8px;
  right: 12px;
  font-size: 22px;
  line-height: 1;
  color: var(--ink-3);
}

.panel__close:hover {
  color: var(--ink);
}

.panel__eyebrow {
  display: flex;
  gap: 10px;
  padding-right: 24px;
}

h2 {
  font-family: var(--fd);
  font-size: 25px;
  line-height: 1.05;
  margin: 6px 0 8px;
  padding-right: 24px;
  font-weight: 600;
}

.panel__summary {
  font-size: 13px;
  color: var(--ink-2);
  margin: 0 0 14px;
  line-height: 1.5;
}

.panel__summary--none {
  color: var(--ink-3);
  font-style: italic;
}

.panel__actions {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}

.panel__actions .btn {
  flex: 1;
  font-size: 13px;
  padding: 9px 12px;
}

.panel__actions .btn--ghost {
  flex: none;
}

.panel__facts {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 7px 14px;
  font-size: 12.5px;
  margin: 0 0 14px;
  padding: 12px 0;
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
}

.panel__facts dt {
  color: var(--ink-3);
  font-size: 11px;
  font-family: var(--fd);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  padding-top: 1px;
}

.panel__facts dd {
  margin: 0;
  color: var(--ink-2);
}

.panel__facts small {
  color: var(--ink-3);
  font-size: 10.5px;
}

.panel__facts .eff {
  display: inline-block;
  vertical-align: middle;
  margin-right: 6px;
}

.panel__meter {
  display: block;
  height: 4px;
  background: var(--line);
  border-radius: 2px;
  overflow: hidden;
  margin: 5px 0 3px;
}

.panel__meter i {
  display: block;
  height: 100%;
  background: var(--contour);
}

.panel__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-bottom: 14px;
}

.panel__srclbl {
  display: block;
  margin-bottom: 7px;
}

.panel__sources {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.panel__sources a {
  text-decoration: none;
}

.panel__sources a:hover {
  border-color: var(--cobalt);
  color: var(--cobalt);
}

.panel__lic {
  margin: 8px 0 0;
  font-size: 10.5px;
  color: var(--ink-3);
  line-height: 1.5;
}

/* Handy: Sheet von unten, wie im Mockup. */
@media (max-width: 719px) {
  .panel {
    top: auto;
    right: 0;
    left: 0;
    bottom: 0;
    width: auto;
    max-height: 82%;
    border-radius: var(--r-sheet) var(--r-sheet) 0 0;
    border-left: 0;
    border-right: 0;
    border-bottom: 0;
  }

  h2 {
    font-size: 27px;
  }
}
</style>
