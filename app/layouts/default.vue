<script setup lang="ts">
/**
 * Layout für Inhalts- und Leseseiten: Kopf, Inhalt, Footer mit den
 * Pflichtlinks.
 *
 * Der Ergebnisraum benutzt bewusst ein anderes Layout (`app`), weil ein Footer
 * dort Höhe kostet, die Karte und Liste brauchen — die Pflichtlinks stehen
 * stattdessen im Fuß der Filterschiene (docs/PLAN.md 11.2).
 */
</script>

<template>
  <div class="shell">
    <header class="shell__top">
      <NuxtLink
        to="/"
        class="shell__brand"
      >
        <b>Repère</b>
        <span>Orte mit Geschichte</span>
      </NuxtLink>
    </header>

    <main class="shell__main">
      <slot />
    </main>

    <SiteFooter />
  </div>
</template>

<style scoped>
.shell {
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  background: var(--surface);
}

.shell__top {
  border-bottom: 1px solid var(--line);
  background: var(--surface);
  flex: none;
}

.shell__brand {
  max-width: 1440px;
  margin: 0 auto;
  padding: 13px 20px;
  display: flex;
  align-items: baseline;
  gap: 9px;
  text-decoration: none;
  color: inherit;
}

.shell__brand b {
  font-family: var(--fd);
  font-size: 19px;
  letter-spacing: 0.13em;
  text-transform: uppercase;
  font-weight: 700;
  line-height: 1;
}

.shell__brand span {
  font-size: 11px;
  color: var(--ink-3);
  letter-spacing: 0.06em;
}

.shell__main {
  flex: 1;
  min-height: 0;
}
</style>
