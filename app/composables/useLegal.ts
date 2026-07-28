/**
 * Repère — Rechtstexte als Daten.
 *
 * Betreiberangaben kommen ausschließlich aus Umgebungsvariablen
 * (`NUXT_PUBLIC_LEGAL_*`), damit keine personenbezogenen Daten im Repository
 * liegen. Solange Platzhalter aktiv sind, meldet `hasPlaceholders` das und die
 * Seiten blenden einen Entwurfshinweis ein (docs/PLAN.md 11.2).
 *
 * Die Datenschutzerklärung beschreibt bewusst **nur, was tatsächlich passiert**.
 * Deshalb hängen die Empfänger-Abschnitte an `features` — ein Text, der
 * Datenflüsse behauptet, die es noch nicht gibt, ist genauso falsch wie einer,
 * der bestehende verschweigt.
 */

export interface LegalSection {
  title: string
  paragraphs?: string[]
  items?: string[]
}

export interface LegalDocument {
  title: string
  intro: string
  sections: LegalSection[]
}

const PLACEHOLDER = '—— bitte ergänzen ——'

export function useLegal() {
  const config = useRuntimeConfig()
  const raw = config.public.legal
  const features = config.public.features

  const value = (v: string | undefined) => (v && v.trim().length > 0 ? v.trim() : PLACEHOLDER)

  const contact = {
    name: value(raw.name),
    addressLines: [value(raw.addressLine1), value(raw.addressLine2), value(raw.country)],
    email: value(raw.email),
    contentResponsible: value(raw.contentResponsible),
    website: raw.website?.trim() || '',
    updatedAt: '27.07.2026',
  }

  const hasPlaceholders = computed(() =>
    [contact.name, contact.email, contact.contentResponsible, ...contact.addressLines].some(
      (v) => v === PLACEHOLDER,
    ),
  )

  const draftHint = (subject: string) =>
    hasPlaceholders.value
      ? ` Vor dem Livegang müssen die noch offenen Platzhalter für ${subject} durch die echten Angaben ersetzt werden.`
      : ''

  const imprint = computed<LegalDocument>(() => ({
    title: 'Impressum',
    intro:
      'Anbieterkennzeichnung nach § 5 DDG für diese Website.' +
      draftHint('Betreiber, Anschrift und E-Mail'),
    sections: [
      {
        title: 'Anbieter',
        paragraphs: [contact.name, ...contact.addressLines, contact.website].filter(Boolean),
      },
      {
        title: 'Kontakt',
        paragraphs: [`E-Mail: ${contact.email}`],
      },
      {
        title: 'Verantwortlich für die Inhalte',
        paragraphs: [contact.contentResponsible, ...contact.addressLines],
      },
      {
        title: 'Haftung für Inhalte',
        paragraphs: [
          'Die Inhalte dieser Website werden mit Sorgfalt erstellt. Ein Teil der angezeigten Informationen stammt jedoch aus offenen Fremdquellen (OpenStreetMap, Wikidata, Wikipedia, Wikivoyage) und wird automatisiert verarbeitet. Für Richtigkeit, Vollständigkeit und Aktualität wird deshalb keine Gewähr übernommen. Öffnungszeiten, Zugänglichkeit und Saisonangaben können veraltet sein — verlassen Sie sich bei einer Anreise nicht allein auf diese Angaben.',
          'Beschreibungstexte können maschinell aus den Fakten der genannten Quellen gebildet worden sein. Solche Texte sind im Detail eines Ortes als generiert ausgewiesen.',
        ],
      },
      {
        title: 'Haftung für Links',
        paragraphs: [
          'Diese Website verlinkt auf externe Angebote, unter anderem auf Quellenseiten und auf Kartendienste für die Routenführung. Für deren Inhalte sind ausschließlich die jeweiligen Betreiber verantwortlich.',
        ],
      },
      {
        title: 'Urheberrecht und Lizenzen der Daten',
        paragraphs: [
          'Die von uns erstellten Inhalte unterliegen dem deutschen Urheberrecht. Die verarbeiteten Geo- und Sachdaten stehen unter eigenen offenen Lizenzen und sind pro Ort ausgewiesen; eine Gesamtübersicht steht auf der Seite „Datenquellen".',
          'Kartendaten © OpenStreetMap-Mitwirkende, ODbL 1.0. Die aus diesen Daten abgeleitete Ortsdatenbank steht ebenfalls unter der ODbL 1.0. Beschreibungen aus Wikipedia und Wikivoyage stehen unter CC BY-SA. Bilder aus Wikimedia Commons tragen ihre Lizenz je Datei.',
        ],
      },
      {
        title: 'Verbraucherstreitbeilegung',
        paragraphs: [
          'Es besteht keine Verpflichtung und keine Bereitschaft, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen, soweit dies nicht gesetzlich vorgeschrieben ist.',
          `Stand: ${contact.updatedAt}`,
        ],
      },
    ],
  }))

  const privacy = computed<LegalDocument>(() => {
    /** Empfänger — der Kern dieser Erklärung. Nur aufführen, was wirklich
     *  aufgerufen wird. */
    const recipients: string[] = [
      'Kartenanbieter: Für die Anzeige der Karte werden Kartenausschnitte direkt von einem externen Anbieter abgerufen. Dieser erhält dabei zwangsläufig Ihre IP-Adresse und die angeforderten Kartenbereiche. Ohne diesen Abruf lässt sich keine Karte darstellen.',
      'Wikimedia Foundation: Bilder werden direkt von Wikimedia Commons geladen. Beim Laden eines Bildes erhält Wikimedia Ihre IP-Adresse.',
      'Open-Meteo: Für die Wetteranzeige werden die Koordinaten des betrachteten Gebiets an Open-Meteo übermittelt — nicht Ihr Standort, sondern die Lage des angezeigten Bereichs.',
      'Hosting-Anbieter: Der Server, der diese Website ausliefert, verarbeitet technische Verbindungsdaten (siehe „Server-Logs").',
    ]

    if (features.chat) {
      recipients.splice(
        1,
        0,
        'Anthropic (KI-Antworten): Nur wenn Sie die Rückfrage-Funktion zu einem Ort benutzen, werden Ihre Frage und die zu diesem Ort vorliegenden Sachdaten an Anthropic übermittelt, um die Antwort zu erzeugen. Ohne Ihre Frage findet keine Übermittlung statt. Übermitteln Sie in diesem Feld keine personenbezogenen Daten.',
      )
    }

    return {
      title: 'Datenschutz',
      intro:
        'Diese Erklärung beschreibt, welche Daten bei der Nutzung dieser Website verarbeitet werden. Sie beschreibt den tatsächlichen technischen Stand der Anwendung.' +
        draftHint('Betreiber, Anschrift und Kontaktadresse'),
      sections: [
        {
          title: 'Verantwortliche Stelle',
          paragraphs: [
            contact.name,
            ...contact.addressLines,
            `Kontakt für Datenschutzanfragen: ${contact.email}`,
          ],
        },
        {
          title: 'Das Wichtigste zuerst',
          items: [
            'Diese Website hat keine Benutzerkonten. Es gibt keine Registrierung, keine Anmeldung und kein Passwort.',
            'Es werden keine Analyse-, Werbe- oder Trackingdienste eingesetzt und keine Cookies zu diesen Zwecken gesetzt.',
            'Es wird kein Nutzungsprofil gebildet und nichts an Werbenetzwerke weitergegeben.',
          ],
        },
        {
          title: 'Was ausschließlich auf Ihrem Gerät bleibt',
          paragraphs: [
            'Folgendes wird lokal in Ihrem Browser gespeichert und nicht an uns oder Dritte übertragen. Sie können es jederzeit über die Website-Daten Ihres Browsers löschen.',
          ],
          items: [
            'Ihre Merkliste (gespeicherte Orte) in der Browser-Datenbank IndexedDB.',
            'Die letzte abgerufene Wettervorhersage, damit sie ohne Netz noch mit Altersangabe lesbar bleibt.',
            'Bereits angesehene Orte und deren Bilder im Browser-Cache, damit sie ohne Netz lesbar bleiben.',
            'Der aktuelle Filterzustand steckt in der Adresszeile, damit ein Link teilbar ist. Wenn Sie einen solchen Link weitergeben, geben Sie damit die enthaltenen Filter weiter — sonst nichts.',
          ],
        },
        {
          title: 'An wen tatsächlich Daten übermittelt werden',
          paragraphs: [
            'Damit die Website funktioniert, ruft Ihr Browser Inhalte von folgenden Stellen ab. Bei jedem solchen Abruf wird technisch notwendig Ihre IP-Adresse an die betreffende Stelle übermittelt.',
          ],
          items: recipients,
        },
        {
          title: 'Standortfreigabe',
          paragraphs: [
            'Wenn Sie die Funktion „mein Standort" benutzen, fragt der Browser Sie ausdrücklich um Erlaubnis. Ihr Standort wird nur im Browser verwendet, um die Karte zu positionieren und Entfernungen zu berechnen. Er wird nicht gespeichert und nicht an uns oder Dritte übertragen. Ohne Ihre Erlaubnis findet keine Standortermittlung statt.',
          ],
        },
        {
          title: 'Server-Logs',
          paragraphs: [
            'Beim Aufruf der Website fallen auf dem Server technische Daten an: IP-Adresse, Zeitpunkt, angeforderte Adresse, übertragene Datenmenge, Referrer und Browserkennung. Diese Daten dienen ausschließlich dem sicheren und stabilen Betrieb sowie der Abwehr von Missbrauch und werden nach spätestens 14 Tagen gelöscht. Eine Zusammenführung mit anderen Daten findet nicht statt.',
          ],
        },
        {
          title: 'Rechtsgrundlagen',
          items: [
            'Bereitstellung der abgerufenen Inhalte und Funktionen: Art. 6 Abs. 1 lit. b DSGVO beziehungsweise Art. 6 Abs. 1 lit. f DSGVO.',
            'Sicherer und stabiler Betrieb, Missbrauchsabwehr: Art. 6 Abs. 1 lit. f DSGVO. Unser berechtigtes Interesse liegt im Schutz der Anwendung vor Störung und Überlast.',
            'Standortfreigabe: Art. 6 Abs. 1 lit. a DSGVO — Ihre Einwilligung, die Sie jederzeit über die Browsereinstellungen widerrufen können.',
          ],
        },
        {
          title: 'Ihre Rechte',
          paragraphs: [
            'Da wir keine Benutzerkonten führen, liegen uns in der Regel keine Daten vor, die einer Person zugeordnet werden könnten. Ihnen stehen dennoch die folgenden Rechte zu:',
          ],
          items: [
            'Auskunft über die zu Ihrer Person verarbeiteten Daten (Art. 15 DSGVO).',
            'Berichtigung unrichtiger Daten (Art. 16 DSGVO).',
            'Löschung oder Einschränkung der Verarbeitung (Art. 17, 18 DSGVO).',
            'Widerspruch gegen Verarbeitungen auf Grundlage berechtigter Interessen (Art. 21 DSGVO).',
            'Datenübertragbarkeit, soweit die Voraussetzungen vorliegen (Art. 20 DSGVO).',
            'Beschwerde bei einer Datenschutz-Aufsichtsbehörde (Art. 77 DSGVO).',
          ],
        },
        {
          title: 'Kontakt',
          paragraphs: [
            `Für Anfragen zum Datenschutz erreichen Sie uns unter: ${contact.email}`,
            `Stand: ${contact.updatedAt}`,
          ],
        },
      ],
    }
  })

  return { contact, hasPlaceholders, imprint, privacy }
}
