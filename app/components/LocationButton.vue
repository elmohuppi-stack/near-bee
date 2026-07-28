<script setup lang="ts">
/**
 * Standortfreigabe — ausdrücklich, nie automatisch.
 *
 * Der Browser fragt selbst um Erlaubnis; dieser Knopf löst das aus. Der Wert
 * bleibt im Speicher: keine Ablage, keine Übertragung (siehe
 * `useUserLocation`, docs/PLAN.md 11.2).
 */
const { location, state, message, request, clear } = useUserLocation()
</script>

<template>
  <div class="loc">
    <button
      v-if="!location"
      class="loc__btn"
      :disabled="state === 'asking'"
      @click="request()"
    >
      <span aria-hidden="true">◎</span>
      {{ state === 'asking' ? 'Standort wird ermittelt …' : 'Mein Standort' }}
    </button>

    <button
      v-else
      class="loc__btn loc__btn--on"
      @click="clear()"
    >
      <span aria-hidden="true">◉</span>
      Standort aktiv · abschalten
    </button>

    <p
      v-if="message"
      class="loc__msg"
      role="status"
    >{{ message }}</p>

    <p
      v-else-if="location"
      class="loc__msg"
    >
      Entfernungen ab deinem Standort · ±{{ Math.round(location.accuracy) }} m.
      Bleibt im Browser, wird nicht gespeichert.
    </p>
  </div>
</template>

<style scoped>
.loc {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.loc__btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 12px;
  border: 1px solid var(--line-2);
  border-radius: var(--r-pill);
  background: var(--surface);
  font-size: 12.5px;
  font-weight: 500;
  color: var(--ink-2);
  text-align: left;
}

.loc__btn:hover:not(:disabled) {
  border-color: var(--cobalt);
  color: var(--cobalt);
}

.loc__btn:disabled {
  opacity: 0.6;
  cursor: progress;
}

.loc__btn--on {
  border-color: var(--cobalt);
  color: var(--cobalt);
  background: var(--surface-2);
}

.loc__msg {
  margin: 0;
  font-size: 11px;
  line-height: 1.45;
  color: var(--ink-3);
}
</style>
