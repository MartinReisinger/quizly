<script setup>
import { ArrowLeft } from '@lucide/vue';
import { de } from './language.js';
import { t } from './messages.js';

defineProps({ page: String });
defineEmits(['back', 'imprint']);

const privacy = de ? [
  ['Auf deinem Gerät',
    'Quizly speichert Lernsets, Ordner, Entwürfe, Lernfortschritt und Einstellungen in deinem Browser. Wer dasselbe Browserprofil nutzt, kann auf Gastdaten zugreifen. Wenn du die Websitedaten löschst, gehen Gastdaten und noch nicht synchronisierte Änderungen verloren.',
    'Die Sprachausgabe läuft nach dem Download der Stimmen auf deinem Gerät. Zum Vorlesen werden keine Kartentexte an einen Sprachdienst geschickt.'],
  ['Konto und Synchronisierung',
    'Mit einem Konto speichert Quizly deine E-Mail-Adresse, deinen Benutzernamen, Anmeldedaten und deine Bibliothek auf dem Server. Ein Sitzungscookie hält dich angemeldet. Resend verarbeitet deine E-Mail-Adresse und den Inhalt von Nachrichten mit Bestätigungscodes und Links zum Zurücksetzen des Passworts.',
    'Offline-Änderungen werden bei erneuter Verbindung synchronisiert. Gast-Lernsets werden erst auf deinen Wunsch ins Konto kopiert. Die Kontofunktionen dienen der Bereitstellung des angeforderten Dienstes gemäß Art. 6 Abs. 1 lit. b DSGVO.'],
  ['Teilen und Löschen',
    'Je nach Freigabe sehen Personen mit dem Link oder angemeldete Nutzer über die Suche deine Inhalte und deinen Benutzernamen. Die Freigabe eines Ordners umfasst seine Lernsets.',
    'Unter Einstellungen kannst du Daten exportieren und unter Konto dein Konto löschen. Dabei werden die Kontodaten und die Bibliothek vom aktiven Server gelöscht. Sicherungskopien, Gastdaten und Kopien auf anderen Geräten bleiben davon unberührt.'],
  ['Betrieb und Besucherstatistik',
    'Beim Abruf verarbeitet der Server Verbindungsdaten wie IP-Adresse, Zeitpunkt und angeforderte Seite. Für den sicheren Betrieb, die Fehlerbehebung und die Verbesserung der App nutzen wir selbst betriebenes Umami und GlitchTip (Art. 6 Abs. 1 lit. f DSGVO).',
    'Umami erhält Ansichten, Aktionen, Sprache, Bildschirmgröße und Ladezeiten. Auf ausgewählten Lern- und Bibliotheksseiten erfasst Quizly gerundete Klickpositionen und die Scrolltiefe. Kartentexte und Formulareingaben gehören nicht zur Statistik.',
    'GlitchTip erhält Fehlertyp, Programmbereich und gegebenenfalls die Stelle im Code. Bei Do Not Track oder Global Privacy Control sendet dein Browser weder Statistik noch Fehlerberichte. Serverfehler können weiterhin gemeldet werden.'],
  ['Kontakt und Rechte',
    'Die Kontaktdaten des Verantwortlichen findest du im Impressum. Je nach Voraussetzung hast du das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung, Datenübertragbarkeit und Widerspruch. Du kannst dich bei der österreichischen Datenschutzbehörde beschweren.'],
] : [
  ['On your device',
    'Quizly stores sets, folders, drafts, study progress and settings in your browser. Anyone using the same browser profile can access guest data. Clearing site data deletes guest work and any changes that have yet to sync.',
    'After you download a voice, speech runs on your device. Reading cards aloud does not send their text to a speech service.'],
  ['Accounts and sync',
    'With an account, Quizly stores your email address, username, sign-in credentials and library on the server. A session cookie keeps you signed in. Resend processes your email address and the contents of verification and password reset emails.',
    'Offline changes sync when you reconnect. Guest sets are copied to your account only when you choose to copy them. Account processing provides the service you request under Article 6(1)(b) GDPR.'],
  ['Sharing and deletion',
    'Depending on your sharing choice, people with the link or signed-in users searching Quizly can see your content and username. Sharing a folder includes its sets.',
    'You can export data in Settings and delete your account under Account. Deletion removes your account data and library from the active server. Backups, guest data and copies on other devices are unaffected.'],
  ['Site operation and usage statistics',
    'The server processes connection details such as IP address, request time and requested page. We use self-hosted Umami and GlitchTip to operate the service securely, diagnose errors and improve Quizly under Article 6(1)(f) GDPR.',
    'Umami receives screen names, actions, language, screen size and performance metrics. On selected library and study screens, Quizly records rounded click positions and scroll depth. Statistics exclude card text and form entries.',
    'GlitchTip receives the error type, affected component and code location when available. If you enable Do Not Track or Global Privacy Control, your browser sends neither statistics nor error reports. Server errors may still be reported.'],
  ['Contact and your rights',
    'The legal notice lists the data controller and how to get in touch. Where applicable, you can request access, correction, erasure, restriction or portability of your data and object to processing. You can complain to the Austrian Data Protection Authority.'],
];
</script>

<template>
  <section class="legal">
    <header class="bar">
      <button class="circle" :aria-label="t('Back')" @click="$emit('back')"><ArrowLeft /></button>
      <h1>{{ t(page === 'privacy' ? 'Privacy' : 'Legal notice') }}</h1>
    </header>
    <template v-if="page === 'privacy'">
      <section v-for="[title, ...paragraphs] in privacy" :key="title">
        <h2>{{ title }}</h2>
        <p v-for="paragraph in paragraphs" :key="paragraph">{{ paragraph }}</p>
      </section>
      <button @click="$emit('imprint')">{{ t('Legal notice') }}</button>
      <a href="https://dsb.gv.at/" target="_blank" rel="noopener noreferrer">
        {{ de ? 'Österreichische Datenschutzbehörde' : 'Austrian Data Protection Authority' }}
      </a>
    </template>
    <template v-else>
      <p>{{ de ? 'Quizly ist ein privates Projekt zum Lernen mit Karteikarten.' : 'Quizly is a private project for studying with flashcards.' }}</p>
      <a href="https://github.com/MartinReisinger/quizly" target="_blank" rel="noopener noreferrer">
        {{ de ? 'Quellcode auf GitHub' : 'Source code on GitHub' }}
      </a>
      <h2>{{ de ? 'Medieninhaber und Diensteanbieter' : 'Publisher and service provider' }}</h2>
      <details>
        <summary>{{ de ? 'Kontaktdaten' : 'Contact details' }}</summary>
        <p>Martin Reisinger<br />{{ de ? 'Linz, Österreich' : 'Linz, Austria' }}</p>
        <a href="https://martindev.at/" target="_blank" rel="noopener noreferrer">
          {{ de ? 'Kontaktformular auf martindev.at' : 'Contact form at martindev.at' }}
        </a>
      </details>
      <h2>{{ de ? 'Haftungshinweis' : 'Liability notice' }}</h2>
      <p>{{ de ? 'Nutzer erstellen ihre Lernsets selbst. Für deren Richtigkeit, Vollständigkeit und Aktualität sowie die Verfügbarkeit der App gibt es keine Gewähr.' : 'Users create their own study sets. Their accuracy, completeness and currency, as well as availability of the app, cannot be guaranteed.' }}</p>
    </template>
    <small>{{ de ? 'Stand Dezember 2026' : 'Updated December 2026' }}</small>
  </section>
</template>

<style scoped>
h2 { margin: 24px 0 8px; font-size: 17px; }
p { line-height: 1.55; margin: 10px 0; }
a, .legal > button, summary {
  display: block;
  padding: 12px 0;
  color: var(--link);
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}
summary { display: list-item; }
small { display: block; margin-top: 24px; color: var(--muted); }
</style>
