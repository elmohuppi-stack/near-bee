// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2026-07-27',

  modules: ['@nuxt/eslint'],

  typescript: {
    strict: true,
    typeCheck: false, // run explicitly via `pnpm typecheck`
  },

  css: [
    // Self-hosted fonts. The mockup pulls these from Google Fonts; that is a
    // mockup-only shortcut and must not be copied (docs/PLAN.md 7.1).
    '@fontsource/saira-condensed/500.css',
    '@fontsource/saira-condensed/600.css',
    '@fontsource/saira-condensed/700.css',
    '@fontsource/public-sans/400.css',
    '@fontsource/public-sans/500.css',
    '@fontsource/public-sans/600.css',
    '@fontsource/ibm-plex-mono/400.css',
    '@fontsource/ibm-plex-mono/500.css',
    '~/assets/css/tokens.css',
    '~/assets/css/base.css',
  ],

  app: {
    head: {
      htmlAttrs: { lang: 'de' },
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: 'Sehenswürdigkeiten, Geschichte und besondere Orte entdecken.' },
      ],
    },
  },

  runtimeConfig: {
    // Server-only. Never exposed to the client (docs/PLAN.md 10: no API keys in the client).
    anthropicApiKey: '',

    public: {
      // Legal operator details. Empty here on purpose: they are supplied via
      // NUXT_PUBLIC_LEGAL_* environment variables so that no personal data lives
      // in the repository. While empty, the legal pages show a draft notice.
      legal: {
        name: '',
        addressLine1: '',
        addressLine2: '',
        country: 'Deutschland',
        email: '',
        contentResponsible: '',
        website: '',
      },
      // 'local' reads prebuilt files under /data/regions (v1); 'remote' reads
      // the bbox API with the lazy cache (v3). Same return type either way —
      // that is the whole point of the adapter (docs/PLAN.md 4).
      dataSource: 'local' as 'local' | 'remote',

      /** Gebiet, das v1 ausliefert. */
      defaultRegion: 'valmeinier',

      // Basemap source. OpenFreeMap needs no key (docs/PLAN.md O1 still open).
      mapStyleUrl: 'https://tiles.openfreemap.org/styles/liberty',
      mapAttribution: '© OpenStreetMap-Mitwirkende',

      // Feature switches. The privacy policy reads these so that it only ever
      // names data flows that actually exist — a policy claiming a recipient
      // that is not called yet is as wrong as one omitting a real recipient
      // (docs/PLAN.md 11.2).
      features: {
        chat: false, // role E, arrives in v2
      },
    },
  },

  vite: {
    optimizeDeps: {
      /**
       * MapLibre startet einen Web Worker und lädt ihn über einen relativen
       * Pfad. Vites Vorbündelung erzeugt `maplibre-gl.js`, aber nicht das
       * referenzierte `maplibre-gl-worker.mjs` — der 404 auf die Worker-Datei
       * verhindert, dass `map.on('load')` je feuert: Canvas entsteht, Kacheln
       * und Marker nicht. Ausnehmen lässt MapLibre seine Worker-Pfade selbst
       * auflösen.
       */
      exclude: ['maplibre-gl'],
    },
  },

  eslint: {
    config: {
      stylistic: false,
    },
  },
})
