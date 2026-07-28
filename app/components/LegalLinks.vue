<script setup lang="ts">
/**
 * Die drei Pflichtlinks. Muss von jeder Seite aus erreichbar sein
 * ("ständig verfügbar"), deshalb steckt diese Komponente sowohl im Footer der
 * Inhaltsseiten als auch im Fuß der Filterschiene des Ergebnisraums, der keinen
 * Footer haben kann (docs/PLAN.md 11.2).
 */
withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })
</script>

<template>
  <nav
    class="legal-links"
    :class="{ 'legal-links--compact': compact }"
    aria-label="Rechtliches"
  >
    <NuxtLink to="/impressum">Impressum</NuxtLink>
    <NuxtLink to="/datenschutz">Datenschutz</NuxtLink>
    <NuxtLink to="/datenquellen">Datenquellen</NuxtLink>
  </nav>
</template>

<style scoped>
.legal-links {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}

.legal-links a {
  font-size: 13px;
  font-weight: 500;
  color: var(--ink-2);
  text-decoration: none;
}

.legal-links a:hover,
.legal-links a:focus-visible {
  color: var(--cobalt);
  text-decoration: underline;
}

.legal-links--compact {
  gap: 10px;
}

.legal-links--compact a {
  font-size: 11.5px;
  color: var(--ink-3);
}
</style>
