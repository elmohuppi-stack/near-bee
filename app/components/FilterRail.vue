<script setup lang="ts">
import type { Category, CrowdLevel, OpeningStatus, Theme } from '#shared/schema'

const props = defineProps<{
  openingTally: Record<OpeningStatus, number>
  totalCount: number
  hitCount: number
  generatedAt?: string | null
  originIsUser?: boolean
}>()

const { filters, set, toggleIn, reset, activeCount } = useFilters()

const CATS: { id: Category, label: string }[] = [
  { id: 'aussicht', label: 'Aussicht' },
  { id: 'natur', label: 'Natur' },
  { id: 'kultur', label: 'Kultur' },
  { id: 'huette', label: 'Hütte' },
]
const CATS_PRAKTISCH: { id: Category, label: string }[] = [
  { id: 'essen', label: 'Essen' },
  { id: 'alltag', label: 'Alltag' },
]
const THEMES: { id: Theme, label: string }[] = [
  { id: 'geschichte', label: 'Geschichte' },
  { id: 'hoehlen', label: 'Höhlen' },
  { id: 'bergbau', label: 'Bergbau' },
]
const CROWD: { id: CrowdLevel, label: string }[] = [
  { id: 'geheimtipp', label: 'Geheimtipp' },
  { id: 'bekannt', label: 'bekannt' },
  { id: 'postkarte', label: 'Postkarte' },
]

const visibleCats = computed(() =>
  filters.value.mode === 'entdecken' ? CATS : CATS_PRAKTISCH,
)

/** Zahl der Orte ohne auswertbare Öffnungszeiten. Wird ausgewiesen statt
 *  verschluckt — sonst ist der Filter wertlos (Befund B4). */
const unknownHours = computed(() => props.openingTally.unknown ?? 0)
const openNow = computed(
  () => (props.openingTally.open ?? 0) + (props.openingTally['closing-soon'] ?? 0),
)

const stand = computed(() => {
  if (!props.generatedAt) return null
  return new Date(props.generatedAt).toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
})
</script>

<template>
  <aside
    class="rail"
    aria-label="Filter"
  >
    <div class="rail__group">
      <span class="lbl">Was suchst du?</span>
      <div class="rail__seg">
        <button
          :aria-pressed="filters.mode === 'entdecken'"
          @click="set({ mode: 'entdecken', cats: [] })"
        >Entdecken</button>
        <button
          :aria-pressed="filters.mode === 'praktisch'"
          @click="set({ mode: 'praktisch', cats: [] })"
        >Praktisch</button>
      </div>
    </div>

    <div class="rail__group">
      <span class="lbl">Kategorie</span>
      <div class="rail__chips">
        <button
          v-for="cat in visibleCats"
          :key="cat.id"
          class="chip chip--dot"
          :style="{ '--dot': `var(--cat-${cat.id})` }"
          :aria-pressed="filters.cats.includes(cat.id)"
          @click="toggleIn('cats', cat.id)"
        >{{ cat.label }}</button>
      </div>
    </div>

    <div
      v-if="filters.mode === 'entdecken'"
      class="rail__group"
    >
      <span class="lbl">Thema</span>
      <div class="rail__chips">
        <button
          v-for="theme in THEMES"
          :key="theme.id"
          class="chip"
          :aria-pressed="filters.themes.includes(theme.id)"
          @click="toggleIn('themes', theme.id)"
        >{{ theme.label }}</button>
      </div>
    </div>

    <div class="rail__group">
      <span class="lbl">Jetzt gerade</span>

      <button
        class="switch"
        :aria-pressed="filters.onlyOpen"
        @click="set({ onlyOpen: !filters.onlyOpen })"
      >
        <span>
          Nur was offen ist
          <small>{{ openNow }} offen · {{ unknownHours }} ohne Angabe</small>
        </span>
        <span class="switch__track" />
      </button>

      <!-- Der Schalter, der Befund B4 im UI sichtbar macht: Orte ohne Angabe
           werden ausgewiesen und einschließbar, nicht stillschweigend entfernt. -->
      <button
        v-if="filters.onlyOpen"
        class="switch switch--nested"
        :aria-pressed="filters.includeUnknownHours"
        @click="set({ includeUnknownHours: !filters.includeUnknownHours })"
      >
        <span>
          Unbekannte Zeiten einschließen
          <small>{{ unknownHours }} Orte haben keine Angabe in OSM</small>
        </span>
        <span class="switch__track" />
      </button>

      <button
        class="switch"
        :aria-pressed="filters.onlyRainproof"
        @click="set({ onlyRainproof: !filters.onlyRainproof })"
      >
        <span>
          Regenfest
          <small>Innen, überdacht oder kurzer Weg</small>
        </span>
        <span class="switch__track" />
      </button>

      <button
        class="switch"
        :aria-pressed="filters.onlyInSeason"
        @click="set({ onlyInSeason: !filters.onlyInSeason })"
      >
        <span>
          Heute begehbar
          <small>Blendet Saisonsperren aus</small>
        </span>
        <span class="switch__track" />
      </button>
    </div>

    <div class="rail__group">
      <span class="lbl">Umkreis {{ originIsUser ? 'ab Standort' : 'ab Gebietsmitte' }}</span>
      <LocationButton />
      <div class="rail__slider">
        <div class="rail__sliderhead">
          <span class="rail__val mono">{{ filters.radiusKm }}<em> km</em></span>
          <!-- Bewusst "Luftlinie": es steht keine Isochrone dahinter (E6). -->
          <span class="lbl">Luftlinie, keine Fahrzeit</span>
        </div>
        <input
          type="range"
          min="1"
          max="80"
          step="1"
          :value="filters.radiusKm"
          aria-label="Umkreis in Kilometern"
          @input="set({ radiusKm: Number(($event.target as HTMLInputElement).value) })"
        >
      </div>
    </div>

    <div
      v-if="filters.mode === 'entdecken'"
      class="rail__group"
    >
      <span class="lbl">Wie bekannt?</span>
      <div class="rail__chips">
        <button
          v-for="level in CROWD"
          :key="level.id"
          class="chip"
          :aria-pressed="filters.crowd.includes(level.id)"
          @click="toggleIn('crowd', level.id)"
        >{{ level.label }}</button>
      </div>
    </div>

    <div class="rail__foot">
      <p>
        <b class="mono">{{ hitCount }}</b> von <b class="mono">{{ totalCount }}</b> Orten
        <template v-if="stand"><br>Stand {{ stand }}</template>
      </p>
      <button
        v-if="activeCount > 0"
        class="rail__reset"
        @click="reset()"
      >
        {{ activeCount }} Filter zurücksetzen
      </button>
      <LegalLinks compact />
    </div>
  </aside>
</template>

<style scoped>
.rail {
  flex: none;
  width: 288px;
  border-right: 1px solid var(--line);
  background: var(--surface-2);
  overflow-y: auto;
  padding: 4px 0 22px;
}

.rail__group {
  padding: 14px 16px;
  border-bottom: 1px solid var(--line);
}

.rail__group > .lbl {
  display: block;
  margin-bottom: 9px;
}

.rail__seg {
  display: flex;
  gap: 2px;
  background: var(--line);
  padding: 2px;
  border-radius: var(--r-pill);
}

.rail__seg button {
  flex: 1;
  padding: 5px 12px;
  border-radius: var(--r-pill);
  font-size: 12.5px;
  font-weight: 500;
  color: var(--ink-2);
}

.rail__seg button[aria-pressed='true'] {
  background: var(--surface);
  color: var(--ink);
  box-shadow: 0 1px 2px rgb(0 0 0 / 12%);
}

.rail__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.chip {
  border: 1px solid var(--line-2);
  background: var(--surface);
  border-radius: var(--r-pill);
  padding: 5px 11px;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--ink-2);
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.chip[aria-pressed='true'] {
  background: var(--ink);
  border-color: var(--ink);
  color: #fff;
}

.chip--dot::before {
  content: '';
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--dot, var(--ink-3));
  flex: none;
}

.switch {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 6px 0;
  width: 100%;
  text-align: left;
}

.switch span {
  font-size: 13px;
}

.switch small {
  display: block;
  color: var(--ink-3);
  font-size: 11px;
}

.switch--nested {
  padding-left: 14px;
  border-left: 2px solid var(--line-2);
}

.switch__track {
  flex: none;
  width: 38px;
  height: 21px;
  border-radius: var(--r-pill);
  background: var(--line-2);
  position: relative;
  transition: background 0.15s;
}

.switch__track::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 17px;
  height: 17px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 2px rgb(0 0 0 / 25%);
  transition: transform 0.15s;
}

.switch[aria-pressed='true'] .switch__track {
  background: var(--cobalt);
}

.switch[aria-pressed='true'] .switch__track::after {
  transform: translateX(17px);
}

.rail__slider {
  margin-top: 10px;
}

.rail__sliderhead {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}

.rail__val {
  font-family: var(--fd);
  font-size: 17px;
  font-weight: 600;
}

.rail__val em {
  font-family: var(--fb);
  font-style: normal;
  font-size: 11px;
  font-weight: 400;
  color: var(--ink-3);
}

input[type='range'] {
  appearance: none;
  width: 100%;
  height: 20px;
  background: none;
  cursor: pointer;
}

input[type='range']::-webkit-slider-runnable-track {
  height: 3px;
  background: var(--line-2);
  border-radius: 2px;
}

input[type='range']::-webkit-slider-thumb {
  appearance: none;
  width: 15px;
  height: 15px;
  margin-top: -6px;
  border-radius: 50%;
  background: var(--surface);
  border: 2px solid var(--cobalt);
}

input[type='range']::-moz-range-track {
  height: 3px;
  background: var(--line-2);
  border-radius: 2px;
}

input[type='range']::-moz-range-thumb {
  width: 13px;
  height: 13px;
  border: 2px solid var(--cobalt);
  border-radius: 50%;
  background: var(--surface);
}

.rail__foot {
  padding: 14px 16px;
  font-size: 11px;
  color: var(--ink-3);
  line-height: 1.6;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.rail__foot p {
  margin: 0;
}

.rail__foot b {
  font-family: var(--fm);
  font-weight: 500;
  color: var(--ink-2);
}

.rail__reset {
  align-self: flex-start;
  font-size: 12px;
  font-weight: 500;
  color: var(--cobalt);
  text-decoration: underline;
  text-underline-offset: 2px;
}
</style>
