<script setup lang="ts">
/**
 * Ergebnisraum: eine Treffermenge, mehrere Linsen (docs/PLAN.md 7.2, E11).
 * Karte und Liste sind fertig; Galerie und Zeitleiste folgen in v4.
 */
import type { LensId } from '~/composables/useFilters'

// Eigener Kopf und Vollhöhe: das Standardlayout würde einen zweiten Kopf und
// einen Seitenfuß darüberlegen.
definePageMeta({ layout: false })

useHead({ title: 'Repère — Orte mit Geschichte' })

const { filters, set } = useFilters()
const { hits, meta, place, now, status, error, blame, openingTally, totalCount, origin, originIsUser }
  = usePois()
const { location: userLocation } = useUserLocation()

const LENSES: { id: LensId, label: string, ready: boolean }[] = [
  { id: 'karte', label: 'Karte', ready: true },
  { id: 'liste', label: 'Liste', ready: true },
  { id: 'galerie', label: 'Galerie', ready: false },
  { id: 'zeit', label: 'Zeitleiste', ready: false },
]

const center = computed(() => meta.value?.region.center)

/**
 * Der gewählte Ort steckt in der URL (`?ort=…`), nicht im Komponentenzustand.
 * Damit ist die Auswahl teilbar und der Zurück-Button schließt das Panel —
 * ohne dass die Karte neu aufgebaut wird, wie es bei einer eigenen Seite
 * passierte.
 */
const route = useRoute()
const router = useRouter()

const selected = computed(() => {
  const id = route.query.ort
  if (typeof id !== 'string') return null
  return (hits.value ?? []).find((p) => p.id === id) ?? null
})

function select(id: string | null) {
  const query = { ...route.query }
  if (id) query.ort = id
  else delete query.ort
  router.push({ path: route.path, query })
}

const selectedDistance = computed(() => {
  if (!selected.value || !origin.value) return null
  return distanceKm(origin.value, { lat: selected.value.lat, lng: selected.value.lng })
})

const countLabel = computed(() => {
  const n = hits.value.length
  return n === 1 ? '1 Ort' : `${n} Orte`
})
</script>

<template>
  <div class="space">
    <header class="space__top">
      <NuxtLink
        to="/"
        class="space__brand"
      >
        <b>Repère</b>
        <span v-if="meta">{{ meta.region.label }}</span>
      </NuxtLink>

      <label class="space__search">
        <span class="sr-only">Orte durchsuchen</span>
        <input
          :value="filters.q"
          type="search"
          placeholder="Burg, Höhle, Museum …"
          @input="set({ q: ($event.target as HTMLInputElement).value })"
        >
      </label>

      <nav
        class="space__lenses"
        aria-label="Ansicht"
      >
        <button
          v-for="lens in LENSES"
          :key="lens.id"
          :aria-pressed="filters.lens === lens.id"
          :disabled="!lens.ready"
          :title="lens.ready ? undefined : 'kommt in v4'"
          @click="set({ lens: lens.id })"
        >{{ lens.label }}</button>
      </nav>
    </header>

    <div class="space__body">
      <FilterRail
        :opening-tally="openingTally"
        :total-count="totalCount"
        :hit-count="hits.length"
        :generated-at="meta?.generatedAt ?? null"
        :origin-is-user="originIsUser"
      />

      <section class="space__results">
        <div class="space__resulthead">
          <span class="space__count">{{ countLabel }}</span>
          <span
            v-if="status === 'pending'"
            class="lbl"
          >lädt …</span>
        </div>

        <p
          v-if="error"
          class="space__error"
        >
          Die Ortsdaten konnten nicht geladen werden. Läuft die Pipeline schon?
          <code>make pipeline</code>
        </p>

        <!-- Leerzustand als Rechnung, nicht als Satz: welcher einzelne Filter
             bringt gelockert die meisten Treffer? (docs/PLAN.md 7.5) -->
        <div
          v-else-if="hits.length === 0 && status !== 'pending'"
          class="space__empty"
        >
          <b>Nichts passt</b>
          <p v-if="blame">
            Der Filter <strong>{{ blame.label }}</strong> ist der Grund — ohne ihn
            wären es {{ blame.wouldYield }} Orte.
          </p>
          <p v-else>Keine Kombination dieser Filter liefert Treffer.</p>
        </div>

        <LensesLensList
          v-else-if="filters.lens === 'liste'"
          :pois="hits"
          :place="place"
          :now="now"
          :center="origin ?? center"
          :selected-id="selected?.id ?? null"
          @select="select"
        />

        <ClientOnly v-else-if="filters.lens === 'karte' && center">
          <LensesLensMap
            :pois="hits"
            :center="center"
            :selected-id="selected?.id ?? null"
            :user-location="userLocation"
            @select="select"
          />
        </ClientOnly>

        <PoiPanel
          v-if="selected"
          :poi="selected"
          :place="place"
          :now="now"
          :distance-km="selectedDistance"
          @close="select(null)"
        />
      </section>
    </div>
  </div>
</template>

<style scoped>
.space {
  height: 100dvh;
  display: flex;
  flex-direction: column;
  background: var(--surface);
}

.space__top {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 11px 16px;
  border-bottom: 1px solid var(--line);
  flex: none;
}

.space__brand {
  display: flex;
  align-items: baseline;
  gap: 8px;
  text-decoration: none;
  color: inherit;
  flex: none;
}

.space__brand b {
  font-family: var(--fd);
  font-size: 19px;
  letter-spacing: 0.13em;
  text-transform: uppercase;
  font-weight: 700;
  line-height: 1;
}

.space__brand span {
  font-size: 11px;
  color: var(--ink-3);
  letter-spacing: 0.06em;
}

.space__search {
  flex: 1;
  min-width: 0;
  max-width: 420px;
}

.space__search input {
  width: 100%;
  border: 1px solid var(--line-2);
  border-radius: var(--r-pill);
  padding: 7px 14px;
  background: var(--surface-2);
  font: inherit;
  color: inherit;
}

.space__search input::placeholder {
  color: var(--ink-3);
}

.space__lenses {
  display: flex;
  gap: 2px;
  margin-left: auto;
  background: var(--line);
  padding: 2px;
  border-radius: var(--r-pill);
  flex: none;
}

.space__lenses button {
  padding: 4px 13px;
  border-radius: var(--r-pill);
  font-size: 12px;
  font-weight: 500;
  color: var(--ink-2);
}

.space__lenses button[aria-pressed='true'] {
  background: var(--surface);
  color: var(--ink);
  box-shadow: 0 1px 2px rgb(0 0 0 / 12%);
}

.space__lenses button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.space__body {
  flex: 1;
  min-height: 0;
  display: flex;
}

.space__results {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  position: relative; /* Bezug für das Ortspanel */
}

.space__resulthead {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--line);
  flex: none;
}

.space__count {
  font-family: var(--fd);
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.space__error {
  margin: 24px;
  padding: 14px;
  border: 1px solid var(--state-shut-line);
  background: var(--state-shut-bg);
  color: var(--state-shut-ink);
  border-radius: var(--r);
  font-size: 13px;
}

.space__empty {
  padding: 48px 24px;
  text-align: center;
  color: var(--ink-2);
}

.space__empty b {
  display: block;
  font-family: var(--fd);
  font-size: 19px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  margin-bottom: 8px;
  color: var(--ink);
}

.space__empty p {
  margin: 0 auto;
  max-width: 44ch;
  font-size: 13.5px;
  line-height: 1.6;
}
</style>
