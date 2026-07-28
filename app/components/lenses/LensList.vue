<script setup lang="ts">
import type { Poi } from '#shared/schema'
import type { PlaceContext } from '~/utils/openingHours'

const props = defineProps<{
  pois: Poi[]
  place: PlaceContext
  now: Date
  center?: { lat: number, lng: number }
  selectedId?: string | null
}>()

const emit = defineEmits<{ select: [id: string] }>()

/**
 * Erst die ersten 60 rendern, dann nachladen. Bei 3 000 POIs ruckelt sonst jeder
 * Filterzug — der Mockup rendert die volle Liste bei jedem `input`-Ereignis neu
 * (Prüfbefund zur Renderleistung).
 */
const PAGE = 60
const shown = ref(PAGE)

watch(
  () => props.pois,
  () => {
    shown.value = PAGE
  },
)

const visible = computed(() => props.pois.slice(0, shown.value))
const remaining = computed(() => Math.max(0, props.pois.length - shown.value))
</script>

<template>
  <div class="list">
    <PoiCard
      v-for="poi in visible"
      :key="poi.id"
      :poi="poi"
      :place="place"
      :now="now"
      :distance-km="center ? distanceKm(center, { lat: poi.lat, lng: poi.lng }) : null"
      :selected="poi.id === selectedId"
      @select="emit('select', $event)"
    />

    <button
      v-if="remaining > 0"
      class="list__more"
      @click="shown += PAGE"
    >
      {{ remaining }} weitere anzeigen
    </button>
  </div>
</template>

<style scoped>
.list {
  overflow-y: auto;
  padding: 6px 10px 24px;
  flex: 1;
  min-height: 0;
}

.list__more {
  display: block;
  width: 100%;
  margin-top: 12px;
  padding: 10px;
  border: 1px solid var(--line-2);
  border-radius: var(--r);
  background: var(--surface-2);
  font-size: 13px;
  font-weight: 500;
  color: var(--ink-2);
}

.list__more:hover {
  border-color: var(--cobalt);
  color: var(--cobalt);
}
</style>
