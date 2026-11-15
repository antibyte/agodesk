# UI-Polish „Showpiece" — Motion, Zustände, Effekte, Aurora-Look

Status: approved · implemented · Date: 2026-11-15

Eine Polish-Runde über die ganze Oberfläche: Jedes Ein- und Ausblenden bekommt Bewegung, jedes Bedienelement bekommt Feedback, der Chat fühlt sich live an, und der Aurora-Standard-Look wird aufgefrischt. Dazu kommen drei auffällige Effekte: Cursor-Spotlight, Sende-Animation und animierter Theme-Wechsel.

Grundlage ist ein Lese-Audit von `app.css`, `themes.css` und den Svelte-Komponenten (Stand `1f271db`). Die großen Dateien wurden gezielt gelesen, einige kleinere nur per Suche geprüft. Nichts davon lief im Browser. Zeilenangaben stammen aus diesem Audit und werden im Plan gegen den Code verifiziert.

## Goals

1. Chrome erscheint und verschwindet nie mehr als harter Schnitt. Dauern und Kurven kommen aus Tokens.
2. Der Chat fühlt sich live an: Neue Nachrichten erscheinen sofort, Streaming ist als Caret sichtbar.
3. Jedes interaktive Element hat Hover, Pressed, Fokus-Ring und einen weich überblendeten Disabled-Zustand.
4. Der Aurora-Standard-Look bekommt mehr Tiefe (Glas, Verlaufskanten). Alle anderen Themes behalten ihre Optik.
5. Drei Showpiece-Effekte: Cursor-Spotlight, Sende-Animation, Theme-Wechsel als Kreis-Reveal.
6. Jede neue Bewegung respektiert beide Schalter: die OS-Einstellung und „Bewegung reduzieren" in der App.

## Non-goals

- Settings-IA, Onboarding-Inhalt und Schrittfolge.
- Optik der Themes Minimal, Blossom, Cyberpunk, Papyrus, Chaos, Blackgloss, Radioactive. Sie erben nur die gemeinsamen Übergänge und Zustände.
- Verhalten und ARIA der Approval-Schiene und der Inbox (Chrome-Diät bleibt gültig).
- Neue Settings, neue i18n-Keys, Protokoll- oder Rust-Änderungen, neue Abhängigkeiten, neue Fonts oder Bilddateien.
- Canvas, WebGL, Partikel. `SpeechBackgroundVisualizer` bleibt unberührt.
- Chat bleibt beim Öffnen der Einstellungen nicht gemountet (heutiges Verhalten bleibt).
- Aufräumen von totem CSS, z-index-Skala, doppelten Token-Blöcken.
- Verhaltensfehler, die im Audit aufgefallen sind (siehe „Follow-ups").

## Decisions

| Topic | Choice |
| --- | --- |
| Umfang | **Showpiece**: Rundum-Politur plus auffällige Effekte und Aurora-Refresh. |
| Bestehende Tokens | `--transition-fast` und `--transition-base` behalten ihre Werte. Neue Tokens sind additiv. |
| Literale | Hart kodierte Dauern werden nur in Regeln ersetzt, die diese Runde ohnehin anfasst. Kein Massen-Refactor. |
| Exits | Kürzer als Enters. Nur `opacity` und `transform`, nie Höhe oder Breite. |
| Native Dialoge | Nur Eingangsanimation. Kein Exit, damit der DOM-Lebenszyklus bleibt. |
| Settings-Sektionen | Nur Eingang per CSS-Keyframe. Kein `out:`, weil sich sonst zwei `LlmProvidersSection`-Instanzen überlappen und OAuth-Cleanup zu früh läuft. |
| Denk-Orb | Verschwindet weiter ohne Outro. Ein Outro würde die Listenhöhe kurz ändern und Auto-Scroll stören. |
| Streaming-Anzeige | Caret an Textblöcken. Der bestehende 3-px-Balken bleibt als blockunabhängige Anzeige und blendet am Ende aus. |
| Theme-Wechsel | View Transitions API mit Kreis-Reveal ab der angeklickten Theme-Karte. Ohne API: sofortiger Wechsel wie heute. |
| Spotlight | Svelte-Action plus Tokens. Minimal schaltet es ab. Nie auf Nachrichten-Bubbles. |
| Aurora-Scope | Selektor `:root:not([data-ui-theme]), :root[data-ui-theme="aurora"]`. |
| Dauer-Animationen | Keine neuen. Einzige Ausnahme: das Caret, solange gestreamt wird. |

## 1. Motion-Fundament

Neue Tokens in `:root` (`app.css`), additiv zu den bestehenden:

| Token | Wert | Einsatz |
| --- | --- | --- |
| `--dur-1` | 120 ms | Mikro-Feedback, Exits kleiner Elemente |
| `--dur-2` | 180 ms | Zustandswechsel, Exits |
| `--dur-3` | 260 ms | Eingänge von Panels, Menüs, Sektionen |
| `--dur-4` | 420 ms | Große Eingänge, Theme-Wechsel |
| `--ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | Eingänge (die Kurve steht heute sechsmal als Literal im Code) |
| `--ease-in` | `cubic-bezier(0.4, 0, 1, 1)` | Exits |
| `--ease-standard` | `cubic-bezier(0.4, 0, 0.2, 1)` | Bewegung innerhalb des Bildes |

Minimal überschreibt die Dauern nach unten und nutzt `ease`, passend zu seinen bestehenden Overrides (`themes.css:82-84`).

`src/lib/services/motion.ts` bekommt eine Funktion, die beide Schalter auswertet (`matchMedia` und `data-reduce-motion`), und eine Hilfsfunktion, die eine Dauer bei reduzierter Bewegung auf 0 setzt. Alle Svelte-Transitions nutzen sie, auch die zwei bestehenden, die heute nur die OS-Einstellung lesen (`MessageList.svelte:118-121`, `SpeechBanner.svelte:31-35`).

`scroll-behavior: smooth` (`app.css:371`, `MessageList.svelte:216`) gilt nur noch ohne reduzierte Bewegung.

## 2. Übergänge

| Element | Eingang | Ausgang |
| --- | --- | --- |
| Toasts | wie heute (`spring-in`) | Fade plus kurzer Slide, `--dur-2`. Der Stapel rückt per `animate:flip` nach. |
| Header-Panels (History, Integrationen, Inbox) | wie heute (`panel-slide-in`) | Fly nach oben plus Fade, `--dur-2`. Scrim blendet mit. |
| Overflow-Menü (`StatusBar`) | Scale plus Fade aus der oberen rechten Ecke, `--dur-2` | Fade, `--dur-1` |
| Native Dialoge | Fade, Scale 0.97 → 1, 8 px Anstieg, `--dur-3`. `::backdrop` blendet ein. | keiner |
| `IntegrationEmbedModal` | nur der Scrim blendet ein | keiner. Die Shell bleibt ohne Animation, weil das native Overlay ihre Bounds misst. |
| Approval-Schiene | Banner steigt auf und blendet ein, `--dur-3` | keiner. Eine Freigabe verschwindet sofort; beim Wechsel der Art stünden sonst kurz zwei Banner übereinander. |
| Chat ↔ Einstellungen | wie heute | Die Settings-Shell blendet aus (`--dur-2`) und liegt währenddessen über der Chat-View, ohne das Layout zu verschieben. |
| Settings-Sektion | Fade plus 6 px Anstieg, `--dur-3`. Scroll springt auf den Anfang. | keiner |
| Speech-Sub-Tabs | wie Settings-Sektion | keiner |
| Onboarding-Schritt | Fly richtungsabhängig (vor: von rechts, zurück: von links). Fortschrittspunkte animieren. | Overlay blendet beim Schließen aus. |
| Composer: Anhang-Chips | wie heute (`spring-in`) | Scale plus Fade, Nachbarn rücken per `flip` nach |
| Composer: Drop-Overlay, Hinweis, Fehler, Transkript | Fade, `--dur-2` | Fade, `--dur-1` |
| Composer: Senden ↔ Stopp | Der neue Button poppt ein (Scale plus Fade). Kein Crossfade, damit nie zwei Buttons nebeneinander stehen. | — |
| Medien im Chat | Fade beim `load`-Event, Muster von `PersonaAvatar.svelte:123-138` | — |
| Provider-Details | Chevron dreht per CSS. Details blenden ein. | keiner |
| Dirty-Badge und Footer in den Einstellungen | Anstieg plus Fade | Fade |
| `SpeechBanner` | `fly` statt `fade`, damit der vorgesehene y-Versatz greift | ebenso |

Regeln für alle Exits:

- Panels mit `focusTrap` werden beim Start des Outros `inert`, und der Fokus geht an den auslösenden Button zurück. Sonst bleibt Tab im verschwindenden Panel gefangen.
- In der Approval-Schiene animiert das Kind, nicht die `aria-live`-Region.
- `.chat-view` nutzt `animation-fill-mode: backwards` statt `both`. Heute bleibt ein `transform` stehen und macht die View zum Containing Block für fixierte Kinder (`ChatView.svelte:1470`).
- Die Textarea-Höhe wird nie animiert (Autosize liest `scrollHeight`, `InputBox.svelte:139`).

## 3. Chat-Feel

- **Eingang neuer Nachrichten:** Der Stagger hängt heute am Listenindex (`MessageBubble.svelte:32`), neue Antworten ab Index 8 warten deshalb 320 ms. Künftig gilt: Eine einzeln eintreffende Nachricht animiert sofort. Kommen mehrere auf einmal (Kaltstart, Verlauf laden), staffeln sie sich ab dem Anfang des Schubs, gedeckelt bei 320 ms. Nachrichten, die bei der Rückkehr aus den Einstellungen schon da waren, animieren gar nicht.
- **Bubble-Animation:** `opacity`, `translate` und Scale 0.98 → 1, ohne den heutigen `filter: blur(4px)`. Nutzer-Bubbles kommen von unten rechts, Antworten von links.
- **Streaming-Caret:** blinkender Strich am Ende des letzten Textblocks (Absatz, Listenpunkt, Überschrift), rein per CSS. Bei reduzierter Bewegung steht er still.
- **Übergabe Orb → Antwort:** Die erste Streaming-Bubble erscheint an der Stelle des Orbs mit der normalen Bubble-Animation und ohne Verzögerung.
- **Code-Kopieren:** Das Icon wechselt mit kurzem Pop zur Bestätigung. Der Button bekommt Pressed und Fokus-Ring.

Die Entscheidung „animiert diese Nachricht, und mit welcher Verzögerung" liegt in einer reinen Funktion mit Unit-Test.

## 4. Zustände

- `.ui-btn`: `opacity` und `filter` kommen in die Transition-Liste. Damit blenden Disabled und der Brightness-Hover weich.
- `.ui-btn-ghost` wird Alias von `.ui-btn.ghost` (heute an 7 Stellen benutzt und ungestylt). `.ui-btn-icon` und `.ui-btn-link` bekommen Hover, Pressed und Fokus.
- Fehlende Zustände werden ergänzt bei: Composer-Icons, Fenster-Buttons (Min/Max), Overflow-Einträgen, Artifact-Tabs, Activity-Zeilen, Session-Einträgen, Katalog- und Webhost-Einträgen, Provider-Toggle, Toast-Schließen.
- Einstellungen: `accent-color` für Checkboxen, Radios und Slider. Radio-Karten bekommen Hover, Pressed und einen Fokus-Ring per `:focus-within`. Nav-Einträge bekommen Pressed, Speech-Sub-Tabs alle Zustände. Deaktivierte Felder werden abgedunkelt.
- Globaler Fallback: `:where(button, a, select, textarea, [role="button"], [role="tab"]):focus-visible` bekommt eine Outline in Akzentfarbe. `:where()` hält die Spezifität bei null, Komponenten können weiter überschreiben. Bewusst Outline statt `--focus-ring`: Der Ring ist ein `box-shadow` und würde von Komponenten-Schatten verdrängt, während ein mitgesetztes `outline: none` den Fokus dann ganz unsichtbar machte.
- `CompanionPresenceCard` verliert den Hover-Lift (die Karte ist nicht klickbar) und bekommt stattdessen das Spotlight.
- Scrollbar-Hover: `color-mix(… 160% …)` (`app.css:747`) ist ungültig und wird korrigiert.

## 5. Look-Fixes

- **System-Dark:** Im Block `app.css:312-363` fehlen acht Tokens (`--color-footnote`, `--surface-2`, `--edge-light`, `--shadow-1`, `--shadow-2`, `--accent-glow`, `--color-panel-shadow`, `--color-bubble-shadow`). Bei „System" plus dunklem OS greifen vermutlich die hellen Werte. Vor dem Fix im Browser nachstellen.
- **Undefinierte Tokens:** `--text`, `--surface`, `--success`, `--danger`, `--color-error`, `--ui-accent` werden durch die definierten `--color-*`-Tokens ersetzt.
- **Verwaiste Klassen:** `.toggle-field`, `.radio-field`, `.field-help`, `.status-block`, `.status-warning`, `.field-grid`, `.root-list`, `.root-item`, `.meta-list`, `.help.warning`, `.catalog-loading`, `.catalog-empty`, `.ui-chip.compact` und die `data-tone`-Varianten der Health-Karten bekommen Regeln. Jede wird vorher einzeln geprüft, ob sie wirklich ungestylt ist.
- **Dialoge:** einheitliche Überschriftengröße, einheitliche Abbrechen-Variante, `aria-modal` auch am OAuth-Dialog.
- **Aurora:** `::selection` in Akzentfarbe (fehlt heute nur dort).
- **Skeleton:** wandernder Schimmer statt reinem Opacity-Puls.

## 6. Showpiece-Effekte

### Cursor-Spotlight

Ein weicher Lichtkegel folgt dem Mauszeiger über ausgewählte Flächen und hellt Kante und Füllung leicht auf.

- Action `use:spotlight` in `src/lib/actions/spotlight.ts`. Sie schreibt die Zeigerposition pro Frame als `--spot-x` und `--spot-y` auf das Element. Die Darstellung ist reines CSS.
- Die Lichtebene ist ein von der Action eingefügtes Kindelement, kein Pseudo-Element. Cyberpunk, Blackgloss und Papyrus belegen `::before` und `::after` auf Rahmen bereits.
- Tokens: `--spotlight-color` (Standard: Companion-Farbe), `--spotlight-size`, `--spotlight-strength`. Minimal setzt die Stärke auf 0.
- Flächen: Composer, `CompanionPresenceCard`, Auswahlkarten in den Einstellungen (Theme, Preset, Sound, Sprache, Speech-Provider), Health-Karten, Provider-Karten, Katalog-Einträge, Sprachkarten im Onboarding.
- Nicht auf: Nachrichten-Bubbles, große Formular-Sektionen, Schiene, Banner.
- Nur für Maus und Stift. Bei reduzierter Bewegung gibt es kein Tracking, nur einen statischen Hover-Schein.

### Sende-Animation

- Ein Abbild des Sende-Icons startet vom Button nach oben rechts und blendet aus (`--dur-4`). Es ist ein eigenes Element, weil der Sende-Button beim Senden dem Stopp-Button weichen kann.
- Um den Composer läuft einmal ein Ring in Akzentfarbe nach außen (`--dur-4`). Der Ring ist eine Outline, damit der Schatten des Composers stehen bleibt.
- Die neue Nutzer-Bubble steigt von unten rechts auf (siehe Abschnitt 3).
- Läuft nur bei tatsächlichem Senden. Bei reduzierter Bewegung entfällt sie.

### Theme-Wechsel

- `applyUiTheme` und der Hell/Dunkel-Wechsel laufen in `document.startViewTransition`, wenn der Nutzer in den Einstellungen umschaltet.
- Das neue Theme breitet sich als Kreis von der angeklickten Karte aus (`--dur-4`). Ohne bekannte Klickposition gibt es einen Crossfade.
- Ohne API-Unterstützung, beim App-Start und bei reduzierter Bewegung bleibt der Wechsel sofort.

### Companion-Orb

- Die Orb-Farbe überblendet zwischen den Companion-Zuständen, am Orb der Statusleiste und an der Presence-Card. Wo die Farbe in einem Verlauf steckt, wird dafür eine lokale Property `--orb-color` per `@property` registriert. Transitioniert wird nur an diesen Elementen, nicht an `:root`.
- Primär-Buttons blenden ihren Glow bereits durch die Zustands-Arbeit aus Abschnitt 4 weich ein.

### Aurora-Refresh

Gilt nur für Aurora.

- **Kantenlicht:** Generische Glasflächen (`.glass-panel`, `.ui-card`, Dialoge) bekommen eine zweifarbige 1-px-Innenkante: hell oben und links, Akzent unten und rechts. Das läuft über `box-shadow`, ohne Pseudo-Element und ohne `position` zu setzen, damit schwebende Panels nicht verrutschen.
- **Verlaufsring:** Composer und Antwort-Bubbles bekommen einen echten 1-px-Verlaufsring. Am Composer wird er bei Fokus kräftiger.
- **Glastiefe:** `backdrop-filter` bekommt zusätzlich `saturate`. Schatten werden zweilagig (enger Kontaktschatten plus weicher Umgebungsschatten). Das innere Kantenlicht oben wird kräftiger.
- **Bubbles:** Antworten als Glas mit Verlaufskante. Nutzer-Bubbles mit Aurora-Verlauf, innerem Glanzlicht und weichem farbigem Schatten. Textkontrast bleibt bei mindestens 4,5 : 1.
- **Körnung:** eine einzige statische SVG-Noise-Ebene (Data-URI) auf dem Fensterhintergrund gegen Banding.

## 7. Reduzierte Bewegung und Performance

- CSS-Animationen und -Transitions sind durch die bestehenden Regeln abgedeckt (`app.css:774-782`, `880-886`). Neue Theme-spezifische Animationen kommen zusätzlich in die bestehenden Kill-Listen.
- JS-getriebene Bewegung (Svelte-Transitions, Spotlight-Tracking, View Transition) läuft über den Helfer aus Abschnitt 1.
- Animiert werden nur `opacity`, `transform` und Custom Properties. Keine neuen `backdrop-filter`-Flächen.
- Das Entfernen des Blur aus der Bubble-Animation entlastet lange Chats (die Liste ist nicht virtualisiert).

## 8. Umsetzung in Phasen

Jede Phase ist ein eigener Commit und einzeln rücknehmbar.

1. Fundament: Tokens, Motion-Helfer, Tests.
2. Zustände und Look-Fixes (reines CSS).
3. Übergänge.
4. Chat-Feel.
5. Showpiece-Effekte.
6. Aurora-Refresh.
7. Durchsicht aller acht Themes.

## 9. Verifikation

- `npm run check`, `npm run lint`, `npm test` und `cargo check` (in `src-tauri`) nach jeder Phase bzw. am Ende.
- `chrome-placement.test.ts` prüft Quelltext-Strings in `ChatView`, `StatusBar`, `InputBox` und den drei Bannern. Diese Strings bleiben unverändert.
- Neue Unit-Tests: Motion-Helfer, Eingangs-Regel für Nachrichten, Koordinaten-Rechnung des Spotlights.
- Sichtprüfung per Playwright-Screenshots gegen den Vite-Dev-Server mit gestubbtem Tauri-IPC: vorher/nachher für alle acht Themes, jeweils Chat, Streaming, Einstellungen, Dialog, Onboarding. Das Skript liegt außerhalb des Repos.
- Das Gefühl der Animationen in der echten Tauri-App beurteilt der Nutzer.

## Follow-ups (nicht Teil dieser Runde)

Im Audit aufgefallen, aus dem Code geschlossen und nicht nachgestellt:

- Escape in Provider-Editor, Provider-Katalog und OAuth-Dialog schließt vermutlich die gesamten Einstellungen (`ChatView.svelte:1051-1074`).
- „Zurück" und Escape verwerfen ungespeicherte Änderungen ohne Rückfrage, die Theme-Vorschau bleibt aktiv (`SettingsView.svelte:1652-1656`).
- Ein Klick auf den Innenabstand eines Dialogs schließt ihn (`dialogModal.ts:25-29`). Beim OAuth-Dialog bricht das den Login ab.
- `SpeechBackgroundVisualizer` ignoriert beide Schalter für reduzierte Bewegung.
- Fredoka wird in `index.html:16` geladen und nie benutzt. Fünf Cyberpunk-Keyframes und mehrere Klassen in `app.css` sind tot.

Bei der Umsetzung dazugekommen:

- Einstellungen → Lokaler Agent friert bei leerer Provider-Liste rund 31 s ein, gemessen auch vor dieser Runde (`bd9e05d`). Vermutete Ursache ist eine Effekt-Schleife um `SettingsView.svelte:630`; nicht bestätigt.
- In der Nutzer-Bubble liegen Zeitstempel (rund 3,0 : 1) und Inline-Code (rund 3,9 : 1) weiter unter 4,5 : 1. Der Fix gehört in `MessageBubble.svelte` und `ChatMessageBody.svelte`.
- Minimal: Die Schattenliste des Composers ist ungültig, weil das Theme `--accent-glow: none` setzt (`InputBox.svelte`). Außerdem überlappt der unterste von drei Toasts den Sende-Button.
- Die gestaffelte Kaltstart-Animation in `app.css` (`.cold-start-shell > :global(...)`) ist toter Code und lief nie.
- Nutzer-Bubbles haben in allen Themes eine feste, breite Form, auch bei kurzen Nachrichten.

## Umsetzung

Stand `8cee853`. Abweichungen von dieser Spec, jeweils mit Grund:

| Punkt | Umgesetzt als | Grund |
| --- | --- | --- |
| Körnung (Aurora) | entfallen | Bei 3,5 % nicht als Textur erkennbar, im Dunkeln nur eine Aufhellung. Eine Noise-Ebene liegt bereits auf jedem Theme. |
| Verlaufsring | nur am Composer; blendet bei Fokus aus | Antworten sind in Aurora ungerahmter Text. Bei Fokus zeichnet der Composer schon eigene Linien. |
| Spotlight-Ebene | hinter dem Inhalt statt davor | Davor fiel Text in Aurora hell unter 4,5 : 1. |
| Spotlight-Farbe | Aurora: Akzentfarbe; sechs Themes mit eigenen Werten | Die Companion-Farbe wird im Fehlerzustand rot. In Papyrus und Cyberpunk wirkte sie nicht als Licht. |
| Sende-Ring | Web Animation statt CSS-Klassen | Vier Themes animieren den Composer bereits per CSS; eine zweite CSS-Animation hätte sie ersetzt. |
| Nutzer-Bubble | eigener, dunklerer Verlauf | Weißer Text lag auf dem hellen Verlauf bei 1,8 : 1. |
| Orb-Farbe | nur der Orb der Statusleiste | Der Schein der Presence-Card nutzt die Companion-Farbe nicht in einem Verlauf; ihr Schatten blendet bereits. |
| Onboarding | Schritte fliegen nur vorwärts ein | Es gibt keinen Zurück-Button. |
| `SpeechBanner` | unberührt | Die Komponente ist nirgends eingebunden. |
| Health-Karten | Rand je Status getönt | Statt eines farbigen Streifens links; „Check" bleibt neutral. |

Über die Spec hinaus:

- Glasflächen in der Chat-Ansicht zeichnen wieder weich. Eingangsanimationen mit `both` oder `forwards` hatten den Blur ihrer Kinder blockiert.
- Icon-Buttons ohne Variante zeigten das graue Standard-Feld des Browsers; sie sind jetzt transparent.
- Das Overflow-Menü hat einen fast deckenden Hintergrund, weil es in der Statusleiste nicht weichzeichnen kann.
- Header-Panels geben den Fokus beim Schließen an ihren Auslöser zurück.
- Automatisches Nachscrollen ist sofort statt weich (`ec67b87`). Vorher blitzte der „Nach unten"-Button beim Streaming auf.

Geprüft mit `npm run check`, `npm run lint`, `npm test` (474 von 474), `npm run format:check:src` und `cargo check`. Sichtprüfung über 110 Vorher/Nachher-Bilder in headless Edge; die echte Tauri-App wurde nicht getestet.
