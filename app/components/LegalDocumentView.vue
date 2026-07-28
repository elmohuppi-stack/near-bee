<script setup lang="ts">
import type { LegalDocument } from '~/composables/useLegal'

const props = defineProps<{
  document: LegalDocument
  showDraftNotice?: boolean
}>()

useHead({ title: `${props.document.title} · Repère` })
</script>

<template>
  <article class="legal">
    <h1>{{ document.title }}</h1>

    <p
      v-if="showDraftNotice"
      class="legal__draft"
      role="status"
    >
      <strong>Entwurf.</strong> Diese Seite enthält noch Platzhalter für die
      Betreiberangaben. Solange sie nicht ersetzt sind, erfüllt sie die
      gesetzlichen Anforderungen nicht.
    </p>

    <p class="legal__intro">{{ document.intro }}</p>

    <section
      v-for="section in document.sections"
      :key="section.title"
      class="legal__section"
    >
      <h2>{{ section.title }}</h2>
      <p
        v-for="paragraph in section.paragraphs"
        :key="paragraph"
      >
        {{ paragraph }}
      </p>
      <ul v-if="section.items">
        <li
          v-for="item in section.items"
          :key="item"
        >
          {{ item }}
        </li>
      </ul>
    </section>
  </article>
</template>

<style scoped>
.legal {
  max-width: 68ch;
  margin: 0 auto;
  padding: 32px 20px 64px;
}

h1 {
  font-family: var(--fd);
  font-size: 34px;
  line-height: 1.05;
  letter-spacing: 0.01em;
  font-weight: 700;
  text-transform: uppercase;
  margin: 0 0 16px;
}

h2 {
  font-family: var(--fd);
  font-size: 15px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  font-weight: 600;
  color: var(--ink-2);
  margin: 0 0 8px;
}

.legal__draft {
  border: 1px solid var(--state-soon-line);
  background: var(--state-soon-bg);
  color: var(--state-soon-ink);
  border-radius: var(--r);
  padding: 11px 14px;
  font-size: 13px;
  line-height: 1.5;
  margin: 0 0 20px;
}

.legal__intro {
  font-size: 15px;
  line-height: 1.6;
  color: var(--ink-2);
  margin: 0 0 28px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--line);
}

.legal__section {
  margin-bottom: 26px;
}

.legal__section p {
  font-size: 14px;
  line-height: 1.65;
  color: var(--ink-2);
  margin: 0 0 10px;
}

.legal__section ul {
  margin: 0;
  padding-left: 20px;
}

.legal__section li {
  font-size: 14px;
  line-height: 1.65;
  color: var(--ink-2);
  margin-bottom: 8px;
}
</style>
