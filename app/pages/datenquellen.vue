<script setup lang="ts">
/**
 * Attribution. Nach ODbL und CC BY-SA verpflichtend und **im UI erreichbar**,
 * nicht nur im Impressum (docs/PLAN.md 11.1). Pro Ort stehen die konkreten
 * Quellen zusätzlich in der Leseansicht.
 */
useHead({ title: 'Datenquellen · Repère' })

const config = useRuntimeConfig()

const sources = [
  {
    name: 'OpenStreetMap',
    license: 'ODbL 1.0',
    what: 'Orte, Typ, Koordinaten, Öffnungszeiten, Höhenangaben',
    note: '© OpenStreetMap-Mitwirkende',
    url: 'https://www.openstreetmap.org/copyright',
  },
  {
    name: 'Wikidata',
    license: 'CC0 1.0',
    what: 'Baujahr, Bauherr, Denkmalstatus, UNESCO-Status, Höhlenmaße',
    note: 'Gemeinfrei zur Verfügung gestellt',
    url: 'https://www.wikidata.org/wiki/Wikidata:Licensing',
  },
  {
    name: 'Wikipedia und Wikivoyage',
    license: 'CC BY-SA',
    what: 'Beschreibungstexte',
    note: 'Texte bleiben pro Ort ihrer Quelle zugeordnet und werden nicht relizenziert',
    url: 'https://creativecommons.org/licenses/by-sa/4.0/deed.de',
  },
  {
    name: 'Wikimedia Commons',
    license: 'je Datei',
    what: 'Bilder',
    note: 'Urheber und Lizenz stehen an jedem einzelnen Bild',
    url: 'https://commons.wikimedia.org/wiki/Commons:Licensing',
  },
  {
    name: 'Open-Meteo',
    license: 'CC BY 4.0',
    what: 'Wettervorhersage',
    note: 'Nur online abgerufen, nicht gespeichert',
    url: 'https://open-meteo.com/en/license',
  },
  {
    name: 'Basiskarte',
    license: 'aus OpenStreetMap abgeleitet',
    what: 'Kartendarstellung',
    note: config.public.mapAttribution,
    url: 'https://openfreemap.org/',
  },
]
</script>

<template>
  <article class="sources">
    <h1>Datenquellen</h1>
    <p class="sources__intro">
      Diese App zeigt fast ausschließlich Daten aus offenen Quellen. Jede davon
      verlangt eine Nennung — hier stehen sie vollständig, im Detail eines Ortes
      zusätzlich die konkret verwendeten.
    </p>

    <ul class="sources__list">
      <li
        v-for="source in sources"
        :key="source.name"
      >
        <div class="sources__head">
          <h2>{{ source.name }}</h2>
          <span class="tag tag--mono">{{ source.license }}</span>
        </div>
        <p class="sources__what">{{ source.what }}</p>
        <p class="sources__note">{{ source.note }}</p>
        <a
          :href="source.url"
          target="_blank"
          rel="noopener noreferrer"
        >Lizenzbedingungen</a>
      </li>
    </ul>

    <section class="sources__derived">
      <h2>Weitergabe der abgeleiteten Datenbank</h2>
      <p>
        Aus den OpenStreetMap-Daten entsteht in dieser App eine eigene
        Ortsdatenbank. Bei der ODbL greift dafür die Share-alike-Pflicht: Diese
        abgeleitete Datenbank steht deshalb ebenfalls unter der
        <strong>ODbL 1.0</strong>. Der Programmcode der App steht getrennt davon
        unter der MIT-Lizenz.
      </p>
    </section>
  </article>
</template>

<style scoped>
.sources {
  max-width: 68ch;
  margin: 0 auto;
  padding: 32px 20px 64px;
}

h1 {
  font-family: var(--fd);
  font-size: 34px;
  line-height: 1.05;
  text-transform: uppercase;
  letter-spacing: 0.01em;
  font-weight: 700;
  margin: 0 0 16px;
}

.sources__intro {
  font-size: 15px;
  line-height: 1.6;
  color: var(--ink-2);
  margin: 0 0 28px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--line);
}

.sources__list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.sources__list > li {
  padding: 16px 0;
  border-bottom: 1px solid var(--line);
}

.sources__head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}

.sources__head h2 {
  font-family: var(--fd);
  font-size: 17px;
  letter-spacing: 0.04em;
  font-weight: 600;
  margin: 0;
}

.sources__what {
  font-size: 14px;
  color: var(--ink-2);
  margin: 0 0 4px;
}

.sources__note {
  font-size: 12.5px;
  color: var(--ink-3);
  margin: 0 0 6px;
}

.sources__derived {
  margin-top: 28px;
}

.sources__derived h2 {
  font-family: var(--fd);
  font-size: 15px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  font-weight: 600;
  color: var(--ink-2);
  margin: 0 0 8px;
}

.sources__derived p {
  font-size: 14px;
  line-height: 1.65;
  color: var(--ink-2);
  margin: 0;
}
</style>
