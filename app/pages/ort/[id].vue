<script setup lang="ts">
/**
 * Alte Vollseiten-Adresse. Die Ortsdetails leben jetzt als Panel über der Karte
 * (wie im Klickdummy) — eine ganze Seite für einen Ort mit drei Fakten war
 * absurd und nahm den Kartenkontext weg.
 *
 * Bestehende Links bleiben gültig: sie leiten auf die Auswahl im Ergebnisraum.
 */
const route = useRoute()
const id = decodeURIComponent(String(route.params.id))
await navigateTo({ path: '/', query: { ort: id } }, { redirectCode: 302, replace: true })
</script>

<template>
  <div />
</template>
