import { expect, test, type ConsoleMessage, type Page } from '@playwright/test'

/**
 * Der Test, der gefehlt hat.
 *
 * Ein fehlgeschlagener Client-Import (MapLibre ohne Default-Export) ließ das
 * Server-Rendering unberührt: curl bekam HTTP 200 mit korrekten Treffern,
 * während der Browser bei der Hydration mit 500 abstürzte. Deshalb prüft dieser
 * Test **Konsolenfehler** genauso hart wie sichtbaren Inhalt.
 */

/**
 * Wartet, bis Vue die Server-HTML hydratisiert hat.
 *
 * Ohne das klickt der Test auf einen Knopf, der sichtbar ist, aber noch keinen
 * Handler hat — die Server-HTML ist vollständig, die Interaktivität nicht. Das
 * ist derselbe Effekt, den ein sehr schneller Nutzer erlebt.
 */
async function waitForHydration(page: Page) {
  await page.waitForLoadState('networkidle')
}

/** Sammelt Konsolenfehler und fehlgeschlagene Requests einer Seite. */
function collectProblems(page: Page) {
  const problems: string[] = []

  page.on('console', (message: ConsoleMessage) => {
    if (message.type() !== 'error') return
    const text = message.text()
    // Fremde Kartenkacheln dürfen zicken, ohne den Test zu kippen — sie sind
    // eine externe Abhängigkeit, kein Fehler unseres Codes.
    if (/tiles?\.|openfreemap|maptiler|Failed to load resource/i.test(text)) return
    problems.push(`console: ${text}`)
  })

  page.on('pageerror', (error) => {
    problems.push(`pageerror: ${error.message}`)
  })

  return problems
}

test('Startseite lädt ohne Client-Fehler und zeigt Treffer', async ({ page }) => {
  const problems = collectProblems(page)

  const response = await page.goto('/')
  expect(response?.status(), 'HTTP-Status der Startseite').toBe(200)

  // Genau der Fall, der durchgerutscht ist: SSR ok, Hydration kaputt.
  await expect(page.locator('text=Internal Server Error')).toHaveCount(0)

  const count = page.locator('.space__count')
  await expect(count).toBeVisible()
  await expect(count).not.toHaveText('0 Orte')

  await page.waitForTimeout(1500)
  expect(problems, `Client-Fehler:\n${problems.join('\n')}`).toEqual([])
})

test('Karten-Linse rendert ein Canvas', async ({ page }) => {
  const problems = collectProblems(page)
  await page.goto('/?lens=karte')

  // MapLibre erzeugt ein WebGL-Canvas. Fehlt es, ist die Karte nicht gestartet.
  await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible({ timeout: 15_000 })
  expect(problems, `Client-Fehler:\n${problems.join('\n')}`).toEqual([])
})

test('Klick auf eine Karte öffnet das Ortspanel', async ({ page }) => {
  const problems = collectProblems(page)
  await page.goto('/?lens=liste')

  await waitForHydration(page)
  const firstCard = page.locator('button.card').first()
  await expect(firstCard).toBeVisible()
  const name = await firstCard.locator('h3').innerText()

  await firstCard.click()

  // Panel über der Liste, nicht eine eigene Seite: die Auswahl steckt in der
  // URL, damit sie teilbar ist und der Zurück-Button sie schließt.
  const panel = page.locator('.panel')
  await expect(panel).toBeVisible()
  await expect(panel.locator('h2')).toHaveText(name)
  await expect(page).toHaveURL(/[?&]ort=/)

  // Quellenangabe ist bei ODbL Pflicht, nicht Zierde.
  await expect(panel.locator('text=OSM').first()).toBeVisible()

  // Escape schließt — im Mockup fehlte das.
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await expect(page).not.toHaveURL(/[?&]ort=/)

  expect(problems, `Client-Fehler:\n${problems.join('\n')}`).toEqual([])
})

test('Klick auf einen Kartenmarker öffnet dasselbe Panel', async ({ page }) => {
  const problems = collectProblems(page)
  await page.goto('/?lens=karte')

  await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible({ timeout: 15_000 })
  await waitForHydration(page)
  const pin = page.locator('.poi-pin').first()
  await expect(pin).toBeVisible({ timeout: 15_000 })

  // `dispatchEvent` statt `click()`: bei 400 Markern in dichter Lage überdeckt
  // ein Nachbarmarker den Mittelpunkt, und ein echter Klick landet daneben.
  // Dieser Test prüft die Verdrahtung; die Überdeckung selbst ist ein offener
  // Punkt und braucht Clustering (docs/PLAN.md 7.2).
  await pin.dispatchEvent('click')

  await expect(page.locator('.panel')).toBeVisible()
  await expect(page).toHaveURL(/[?&]ort=/)
  expect(problems, `Client-Fehler:\n${problems.join('\n')}`).toEqual([])
})

test('alte Ortsadresse leitet auf die Auswahl um', async ({ page }) => {
  await page.goto('/ort/osm%3Anode%2F10015195996')
  await expect(page).toHaveURL(/\?ort=/)
})

test('Filterzustand steckt in der URL und ist teilbar', async ({ page }) => {
  await page.goto('/?lens=liste&cat=kultur')
  const filtered = await page.locator('.space__count').innerText()

  await page.goto('/?lens=liste')
  const unfiltered = await page.locator('.space__count').innerText()

  expect(filtered).not.toBe(unfiltered)

  // Derselbe Link muss dieselbe Treffermenge ergeben — das ist der Kernnutzen
  // "teilbar" (docs/PLAN.md 1).
  await page.goto('/?lens=liste&cat=kultur')
  await expect(page.locator('.space__count')).toHaveText(filtered)
})

test('Rechtsseiten sind von der App aus erreichbar', async ({ page }) => {
  await page.goto('/')
  await waitForHydration(page)
  // Die Pflichtlinks stehen im Fuß der Filterschiene, weil der Ergebnisraum
  // keinen Seitenfuß hat (docs/PLAN.md 11.2).
  await page.locator('.rail__foot a', { hasText: 'Impressum' }).click()
  await expect(page.locator('h1')).toHaveText('Impressum')
  await expect(page.locator('text=Entwurf')).toBeVisible()
})

test('Standortfreigabe zentriert die Karte und rechnet Entfernungen neu', async ({
  page,
  context,
}) => {
  // Standort simulieren: Valloire, mitten im Datenbestand. Ein weit entfernter
  // Ort wäre kein guter Test — dort greift zu Recht der Umkreisfilter und die
  // Treffermenge wird leer (siehe eigener Test unten).
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 45.1636, longitude: 6.4297 })

  await page.goto('/?lens=karte')
  await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible({ timeout: 15_000 })
  await waitForHydration(page)

  // Vorher: Umkreis rechnet ab Gebietsmitte.
  await expect(page.locator('.rail__group', { hasText: 'Umkreis' })).toContainText(
    'ab Gebietsmitte',
  )
  await expect(page.locator('.here-pin')).toHaveCount(0)

  await page.locator('.loc__btn').click()

  // Nachher: Bezugspunkt ist der Standort, und die Karte zeigt "Du bist hier".
  await expect(page.locator('.rail__group', { hasText: 'Umkreis' })).toContainText(
    'ab Standort',
    { timeout: 10_000 },
  )
  await expect(page.locator('.here-pin')).toHaveCount(1)
  await expect(page.locator('.loc__btn')).toContainText('Standort aktiv')

  // Die Zusage der Datenschutzerklärung: nichts gespeichert, nichts übertragen.
  const stored = await page.evaluate(() => ({
    local: Object.keys(localStorage).length,
    session: Object.keys(sessionStorage).length,
  }))
  expect(stored.local, 'Standort darf nicht in localStorage landen').toBe(0)
  expect(stored.session, 'Standort darf nicht in sessionStorage landen').toBe(0)
})

test('Standort weit weg leert die Treffer und der Leerzustand nennt den Grund', async ({
  page,
  context,
}) => {
  // Grenoble, ~60 km westlich der Maurienne-Daten.
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 45.1885, longitude: 5.7245 })

  await page.goto('/?lens=liste')
  await waitForHydration(page)
  await page.locator('.loc__btn').click()

  // Der Leerzustand ist eine Rechnung, kein Satz: er muss den *verantwortlichen*
  // Filter benennen (docs/PLAN.md 7.5).
  const empty = page.locator('.space__empty')
  await expect(empty).toBeVisible({ timeout: 10_000 })
  await expect(empty).toContainText('Umkreis')
  await expect(empty).toContainText('ab Standort')
})
