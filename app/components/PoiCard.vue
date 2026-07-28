<script setup lang="ts">
import type { Poi } from '#shared/schema'
import { displayName, effortOf, epochOf } from '#shared/schema'
import type { PlaceContext } from '~/utils/openingHours'

const props = defineProps<{
  poi: Poi
  place: PlaceContext
  now: Date
  /** Luftlinie ab Gebietsmitte in km. Bewusst so benannt — es steht keine
   *  Isochrone dahinter (docs/PLAN.md E6). */
  distanceKm?: number | null
  selected?: boolean
}>()

const emit = defineEmits<{ select: [id: string] }>()

const CAT_LABEL: Record<Poi['cat'], string> = {
  aussicht: 'Aussicht',
  natur: 'Natur',
  kultur: 'Kultur',
  huette: 'Hütte',
  essen: 'Essen',
  alltag: 'Alltag',
}

const EPOCH_LABEL: Record<NonNullable<ReturnType<typeof epochOf>>, string> = {
  vorgeschichte: 'Vorgeschichte',
  antike: 'Antike',
  mittelalter: 'Mittelalter',
  neuzeit: 'Neuzeit',
  industrie: 'Industriezeit',
  moderne: 'Moderne',
}

const name = computed(() => displayName(props.poi))
const effort = computed(() => effortOf(props.poi))
const epoch = computed(() => epochOf(props.poi.inception))
const opening = computed(() =>
  evaluateOpeningHours(props.poi.openingHours, props.place, props.poi.openingStatus, props.now),
)
</script>

<template>
  <button
    class="card"
    type="button"
    :aria-pressed="selected"
    @click="emit('select', poi.id)"
  >
    <span class="card__eyebrow">
      <span
        class="eff"
        :class="`eff--${effort}`"
        :title="`Anspruch: ${effort}`"
      />
      <span
        class="lbl"
        :style="{ color: `var(--cat-${poi.cat})` }"
      >{{ CAT_LABEL[poi.cat] }}</span>
      <span
        v-if="epoch"
        class="lbl"
      >{{ EPOCH_LABEL[epoch] }}</span>
    </span>

    <span class="card__body">
      <h3>{{ name }}</h3>
      <p v-if="poi.summary">{{ poi.summary }}</p>
      <p
        v-else
        class="card__nosummary"
      >Noch keine Beschreibung.</p>
    </span>

    <span
      v-if="distanceKm != null"
      class="card__right"
    >
      <span class="card__dist mono">
        {{ distanceKm < 10 ? distanceKm.toFixed(1) : Math.round(distanceKm) }}
        <em>km Luftlinie</em>
      </span>
    </span>

    <span class="card__facts">
      <span
        v-if="poi.elevation !== null"
        class="tag tag--mono"
      >{{ poi.elevation.toLocaleString('de-DE') }} m</span>
      <span :class="openingTagClass(opening.status)">{{ opening.label }}</span>
      <span
        v-if="poi.crowdLevel === 'geheimtipp'"
        class="tag"
      >Geheimtipp</span>
      <span
        v-for="tag in poi.tags.slice(0, 3)"
        :key="tag"
        class="tag"
      >{{ tag }}</span>
      <span
        v-if="poi.summarySource === 'generated'"
        class="tag tag--unknown"
        title="Text aus den Sachdaten gebildet, nicht aus einer Quelle übernommen"
      >Text gebildet</span>
    </span>
  </button>
</template>

<style scoped>
.card {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 2px 12px;
  width: 100%;
  text-align: left;
  padding: 11px 12px;
  border-radius: var(--r);
  border: 1px solid transparent;
  text-decoration: none;
  color: inherit;
}

.card + .card {
  border-top: 1px solid var(--line);
}

.card:hover,
.card:focus-visible {
  background: var(--surface-2);
  border-color: var(--line-2);
}

.card[aria-pressed='true'] {
  background: var(--surface-2);
  border-color: var(--cobalt);
}

.card__eyebrow {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 3px;
}

.card__eyebrow .lbl {
  font-size: 10px;
}

.card__body h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.005em;
}

.card__body p {
  margin: 3px 0 0;
  font-size: 12.5px;
  color: var(--ink-2);
  line-height: 1.4;
}

.card__nosummary {
  color: var(--ink-3) !important;
  font-style: italic;
}

.card__right {
  text-align: right;
  white-space: nowrap;
}

.card__dist {
  font-family: var(--fd);
  font-size: 18px;
  font-weight: 600;
  line-height: 1;
}

.card__dist em {
  font-family: var(--fb);
  font-style: normal;
  font-size: 10px;
  font-weight: 400;
  color: var(--ink-3);
  display: block;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.card__facts {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 8px;
}
</style>
