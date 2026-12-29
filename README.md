# BVM Liga — 1. BV Mülheim Matchcenter & Live-Scoring

Mobile-first sports-broadcast Matchcenter, Live-Scoring-App, Multi-Saison-Archiv und PDF-Spielbericht-Generator für **1. BV Mülheim** (Senioren 1–7, BLV-NRW).

> 100 % eigenständige Codebasis, Icons (`lucide-react`), offizielles Vereinslogo (lokal gehostet) und Datenstruktur — kostenlos hostbar auf **GitHub Pages** oder jeder Vereins-Subdomain.

---

## Features

- **Multi-Saison-Archiv & Saison-Umschalter:** Zentrales Manifest (`public/data/seasons.json`) und sauber getrennte Saisonordner (`public/data/2026-27/`, `public/data/2025-26/`). Archivierte Saisons sind schreibgeschützt, zeigen im `Live`-Tab einen **Saisonrückblick** (S-U-N-Bilanz & letzter Spieltag) und unterstützen **Spielbericht als PDF** sowie teilbare Deep Links (`?season=2025-26`).
- **Teams (`#/` / `#/teams`):** Alle Mannschaften mit Tabelle, Bilanzen, Meldeliste, Spielplan und Aufstellungs-Planer. Der Planer prüft die wichtigsten BLV-NRW-Regeln (nur Teams mit 8 Spielen).
- **Live (`#/live`):** Aktive Begegnungen mit pulsierender Live-Anzeige und laufenden Feldern. An Tagen ohne Spiel steht groß **„Heute spielfrei“** und darunter, in wie vielen Tagen der nächste Spieltag ist. Zwei kleine Karten zeigen das nächste Spiel mit Halle und Route (Google Maps) und das letzte Ergebnis.
- **Spielplan (`#/spielplan`):** Ansichten Karten, Liste, Kalender, Wochenende und Hallen. Filter nach Mannschaft (BVM 1–7 und Jugend J1–M5), `Heim`/`Auswärts` und `Anstehend`/`Beendet`. `Beendet` sortiert neueste Spiele zuerst, alle anderen Filter chronologisch aufsteigend. Der Spielplan lässt sich als `.ics` in den Kalender übernehmen.
- **Spielbericht (`#/match/:tieId`):** 8 Spiele, bei Mini-Teams 6, in der Bundesliga 7 (Sätze bis 11, drei Gewinnsätze). Bei 8 Spielen gilt die BLV-NRW-Reihenfolge (`1. HD`, `2. HD`, `DD`, `1. HE`, `2. HE`, `3. HE`, `DE`, `GD`) mit strenger Regelprüfung (21 Punkte, ≥ 2 Punkte Vorsprung, Sudden-Death-Cap **30:28 / 30:29**, `kampflos`, beidseitig `w.o.`, `Aufgabe`).
- **Kapitän / Live-Eingabe (nur PIN, keine Benutzerkonten):** Einhändiger Court-Side-Zähler (`+1` / `-1`, Direkteingabe, Kader-Schnellauswahl, Sonderwertungen) mit **„Auf diesem Gerät merken“**. Für die Aufstellung stehen die Meldelisten beider Mannschaften zur Auswahl, auch mit „Spieler aus anderen Mannschaften“. In der Bundesliga zählt man nicht in der App: Die Ergebnisse kommen von badminton.de. Die Demo-PIN **`2026`** gilt nur, bis der Verein eine eigene PIN setzt (siehe [Kapitän-PIN](#kapitän-pin)).
- **Spielbericht als PDF:** Der A4-Bericht ist aufgebaut wie der offizielle Spielberichtsbogen des Badminton-Landesverbands NRW, für Senioren (8 Spiele) und Mini-Teams (6 Spiele). Für die Bundesliga hat er 7 Spiele und ist kein amtlicher Bogen. Sieger, gewonnene Sätze und das Endergebnis stehen fett. Beide Mannschaftsführer unterschreiben im Kapitän-Modus mit dem Finger auf dem Handy. Die Unterschriften bleiben auf diesem Gerät und stehen im PDF.
- **Kommentare von turnier.de:** Alle Kommentare zu einer Begegnung stehen vollständig im Spielbericht und im Spielplan unter „Details“. Der Abgleich speichert sie in `public/data/<saison>/comments.json`. Telefonnummern und E-Mail-Adressen übernimmt er nicht.
- **Öffentliches Feedback-Board (`#/feedback`):** Vereins-Feedback mit Echtzeit-Firestore-Sync, Auto-Flush lokaler Einträge und Status-Triage für Kapitäne.
- **PWA (Android & iOS):** Die App lässt sich auf dem Handy installieren. Nach dem ersten Besuch öffnen sich alle Seiten der aktuellen Saison auch ohne Internet, und das PDF lässt sich erstellen. Dafür speichert der Service Worker (`public/sw.js`) die App auf dem Gerät.
- **Neue Ergebnisse ohne Neustart:** Eine geöffnete App lädt neue Daten im Hintergrund nach. Das passiert, wenn man zur App zurückkehrt, wenn das Handy wieder online ist und sonst alle 10 bis 15 Minuten. Nach einer Veröffentlichung meldet die App „Neue Version verfügbar“.
- **DSGVO & Rechtliches:** Impressum- (`§ 5 DDG`) und Datenschutz-Vorlagen sowie umschaltbare Namensanzeige (`"full"` vs. `"firstNameInitial"`).

---

## Lokale Entwicklung & QA-Gate

```bash
npm install
npm run dev
```

Qualitäts- & Testbefehle:

```bash
npm run typecheck          # TypeScript Strict Check
npm run lint               # ESLint
npm run test:coverage      # Vitest Unit-Tests inkl. 80%-Coverage-Gate
npm run test:e2e           # Playwright E2E (Desktop 1280px + Mobile 375px)
npm run test:all           # Komplettes QA-Gate (wie in GitHub Actions)
npm run generate-icons     # PWA-Icons neu erzeugen
npm run sync:dry           # Dry-Run des turnier.de Sync-Skripts
npm run build              # Produktions-Build nach dist/
```

---

## Kapitän-PIN

*This part is in simple English for the person who looks after the app.*

The app has no user accounts. One PIN, the **Team-PIN**, opens the entry of results. The team captains (Mannschaftsführer) know it. Everybody else can only read.

> **Set your own PIN before the club uses the app.** The demo PIN `2026` stands in this file, so everybody can use it.

### How to set a new PIN

You need Node.js 24 on your computer.

1. Open a terminal (the window for typed commands) in the project folder. Type this command:
   ```bash
   npm run hash-pin
   ```
   Do not add the PIN to the command. The terminal keeps a list of old commands, and the PIN would stay in that list.
2. The command shows a suggestion, for example `hk7w-93mp-x2ab`. Press Enter to take it, or type your own PIN two times. You do not see your own PIN while you type.
3. Write the PIN down. The command does not store it, so nobody can look it up later.
4. Open the file `firestore.rules` and copy the whole text. Go to the [Firebase Console](https://console.firebase.google.com/), open **Firestore Database**, then **Regeln** (Rules). Replace the old text and click **Veröffentlichen** (Publish).
5. Send the two changed files to GitHub with `git push`: `public/data/club-config.json` and `firestore.rules`. The website uses the new PIN when GitHub has finished its checks.
6. Give the PIN to the captains, but not in a public group. A phone asks for it only once when the captain ticks **Auf diesem Gerät merken**.

Do step 5 directly after step 4. The database and the website need the same PIN. Results that a captain enters in between are not lost. They stay on the phone, and the app sends them when the captain has typed the new PIN.

Capital letters, spaces and hyphens do not matter: `HK7W 93MP X2AB` is the same PIN as `hk7w-93mp-x2ab`.

### What is public and what is secret

The phone turns the PIN into a long **key**. The database accepts a result only with the right key. To check the key, the app and the database use a **hash**. A hash is a check number: it is easy to calculate from the key, but there is no way back from the hash to the key.

| | Where it is | Who can read it |
|---|---|---|
| **PIN** | Only with the captains. It is in no file. | Only the captains |
| **Key** | On the phone of a captain. The phone sends it to the database with each result. | Nobody on the internet. Only the owner of the database can see it, in the Firebase Console. |
| **Hash** | In `club-config.json` and in `firestore.rules`, so also on the website and on GitHub | Everybody |

The two files with the hash can be public. The PIN must not be in any file, message on GitHub or screenshot.

### Why a short number is weak

Everybody can download the hash and guess PINs at home. For each guess, a program calculates the hash and compares it with the public one. The app cannot see or stop this. Our only protection is time: the way from the PIN to the hash has 600,000 rounds, so one guess takes about 0.2 seconds on an office computer.

| PIN | Possible PINs | Time for all guesses on one computer |
|---|---|---|
| 4 digits, such as `2026` | 10,000 | about 30 minutes |
| 6 digits | 1,000,000 | about 2 days |
| 12 digits | 1,000,000,000,000 | about 6,000 years |
| The suggestion with 12 letters and digits | 31 different characters in 12 places | billions of years |

Many computers together or a fast graphics card need much less time. So the command refuses a PIN with fewer than 10 characters, a number with fewer than 12 digits, and a PIN with fewer than 5 different characters. It cannot see whether a person can guess your PIN. Do not use the name of the club, a birthday or a simple row such as `123456789012`.

### For developers

- `node scripts/test-firestore-rules.mjs` checks the rules on your own computer. It needs the Firestore emulator (a small local copy of the database). The start of the file explains how.
- The browser tests use the demo PIN `2026` from `tests/e2e/data/club-config.json`. This copy does not change with a new PIN.
- Older versions used a document `config/access` in the database. The app and the rules do not need it any more. You can delete it in the Firebase Console.

---

## Neuen Saisonstart einrichten

1. In `public/data/seasons.json`:
   - Die bisherige Saison auf `"status": "archived"` umstellen (sie wird ab sofort schreibgeschützt und erscheint mit Archiv-Banner & Saisonrückblick).
   - Eine neue Saison anlegen, z. B.:
     ```json
     {
       "id": "2027-28",
       "label": "Saison 2027/28",
       "shortLabel": "2027/28",
       "status": "active",
       "turnierDeConfig": {
         "sourceType": "dbv-turnier",
         "tournamentId": "<NEUE_TURNIER_ID>",
         "clubId": "<NEUE_VEREINS_ID>"
       }
     }
     ```
   - Spielt eine Mannschaft in der Bundesliga, den Block `bundesliga` aus der alten Saison übernehmen. Liga und Adressen prüfen: Sie ändern sich nach einem Auf- oder Abstieg.
   - Beide IDs sind jede Saison neu (Vereins-ID 2025/26: 36, 2026/27: 30). Sie stehen in der Adresse der Vereinsseite: auf dbv.turnier.de die Ligen NRW der neuen Saison öffnen, dann den Verein. In `club.aspx?id=…&club=…` ist `id` die Turnier-ID und `club` die Vereins-ID.
2. `npm run sync:dbv` ausführen. Das Skript legt den Ordner `public/data/2027-28/` mit allen Dateien an.
3. In `src/services/data/localAdapter.ts` die Saison ändern: `DEFAULT_SEASON_ID` sowie `label` und `shortLabel` in `DEFAULT_SEASON_MANIFEST`. Ohne diesen Schritt öffnet die App zwar die neue Saison, lädt aber bei jedem Start zuerst die Dateien der alten.
4. In `public/data/club-config.json` das Feld `season` auf `2027/28` setzen.
5. In `firestore.rules` die Funktion `isActiveSeason(seasonId)` auf `['2027-28']` aktualisieren und in der Firebase Console veröffentlichen.
6. Optional eine neue Kapitän-PIN für die Saison setzen: `npm run hash-pin` (Schritte siehe [Kapitän-PIN](#kapitän-pin)).
7. `npm run test:all` ausführen. Fehlt Schritt 2, 3 oder 4, meldet das der Test `seedData.test.ts`.

`public/sw.js` und `.github/workflows/sync-data.yml` bleiben unverändert: Beide richten sich nach der Saison, die in `seasons.json` als `"active"` eingetragen ist.

---

## Umzug auf Vereins-Subdomain (`liga.1-bv-muelheim.de`)

Dank **Hash Routing** (`#/live`, `#/spielplan`, `#/match/...`) und zentralem `assetUrl()`-Helper (`VITE_BASE_PATH` default: `'./'`) funktioniert derselbe Build sowohl unter `github.io/bvm-liga/` als auch auf einer Root-Subdomain:

1. **DNS-Eintrag:** Bei der Vereins-Domain einen `CNAME`-Eintrag für `liga` auf `diprajkadlag.github.io` (oder auf Firebase/Cloudflare/Vereins-Webspace) setzen.
2. **GitHub Pages (Option A):** Unter **Settings → Pages → Custom domain** `liga.1-bv-muelheim.de` eintragen und *Enforce HTTPS* aktivieren. `VITE_BASE_PATH` bleibt `'./'` (oder `'/'`).
3. **Anderer Static Host (Option B):** `npm run build` ausführen (`VITE_BASE_PATH='/'` oder `'./'`) und den Inhalt von `dist/` auf das Webspace-Verzeichnis hochladen — **keine Rewrite-Regeln** für Deep Links erforderlich!
4. **Sobald der Vorstand zustimmt:**
   - In `src/config/clubConfig.ts` `isPrototypeMode: false` setzen.
   - In `index.html` das `<meta name="robots" content="noindex, nofollow" />` entfernen.
   - Platzhalter in `ImpressumPage.tsx` und `DatenschutzPage.tsx` durch die offiziellen Vereinsdaten ersetzen.

---

## Ausfallsichere `turnier.de` Synchronisation

`scripts/sync-schedule.mjs` holt Spielplan, Ergebnisse, Tabellen, Hallen, Meldelisten und Kommentare von dbv.turnier.de. GitHub startet das Skript mit `.github/workflows/sync-data.yml` jeden Tag gegen 7:00 und 22:30 Uhr, sonntags auch gegen 20:30 Uhr (im Sommer eine Stunde später). Zwischendurch geht es von Hand: auf GitHub unter **Actions → Sync Schedule & Official Results → Run workflow** oder am eigenen Rechner mit `npm run sync:dbv`.

Für jeden Gegner, gegen den noch ein Spiel ansteht, liest das Skript auch die Meldeliste. In den letzten 8 Tagen vor einem Spiel liest es die Liste bei jedem Lauf, sonst einmal pro Woche. In `public/data/<saison>/opponents.json` stehen davon nur Ranglistennummer und Name. Nach dem letzten Spiel gegen eine Mannschaft fällt ihre Liste weg.

So bleiben richtige Daten erhalten:
1. **Nur die aktive Saison:** Welche Saison, welches Turnier und welcher Verein gemeint sind, steht nur in `public/data/seasons.json`. Eine archivierte Saison ändert der automatische Abgleich nicht.
2. **Eine Seite lädt nicht oder nur zum Teil:** Das Skript versucht es noch zweimal. Danach behält diese Mannschaft oder dieses Spiel die gespeicherten Daten, und alles andere wird aktualisiert.
3. **In einer Liste fehlt zu viel:** Fehlen eine ganze Mannschaft, mehr als zwei Spiele einer Mannschaft, ein schon gespieltes Spiel oder mehr als zwei Ergebnisse auf einmal, ist das meistens ein Fehler der Seite. Dann bleiben die gespeicherten Daten, und auf der Seite des Laufs bei GitHub steht eine Warnung. Hat der Verein eine Mannschaft wirklich abgemeldet, löscht man ihren Eintrag in `public/data/<saison>/teams.json`. Der nächste Lauf entfernt dann auch ihre Spiele, ihre Tabelle und ihre Meldeliste.
4. **turnier.de ändert eine Tabelle:** Hat eine Tabelle neue oder umbenannte Spalten, stoppt der Lauf und speichert nichts. Die Meldung nennt die neuen Spalten. Dann muss jemand `scripts/sync-schedule.mjs` anpassen.
5. **Prüfung vor dem Speichern:** Erst wenn die Tests der Daten bestehen (zum Beispiel: gültige Ergebnisse, keine Spieler-IDs, keine Geburtsjahre), kommen die neuen Daten nach `main`.
6. **Einträge der Kapitäne:** Sie stehen nicht in diesen Dateien, sondern auf dem Handy oder in der Datenbank. Der Abgleich ändert sie nicht. Im Kapitän-Modus gibt es zusätzlich **Export JSON / Import JSON** als Sicherung von Hand.

**Bundesliga (Teams 1 und 2):** turnier.de zeigt dort keine Begegnungen. `scripts/sync-bundesliga.mjs` liest sie deshalb von badminton.de (Tabelle, Spielplan, Ergebnisse, Kader der Gegner), badmintonticker.de (Namen und Sätze) und der Vereinsseite (Hallen der nächsten Heimspiele). Fällt eine Seite aus, bleiben die gespeicherten Daten. Die Adressen stehen in `public/data/seasons.json` unter `bundesliga`. Mit `"gameDetails": false` liest das Skript keine Namen und Sätze mehr.

Telefonnummern, E-Mail-Adressen und Spieler-IDs aus Texten von turnier.de übernimmt das Skript nicht. In der App steht an dieser Stelle zum Beispiel „[Telefon siehe turnier.de]“.

Neue Daten kommen ohne Handarbeit auf die Webseite: `sync-data.yml` speichert sie in `main` und startet danach die Veröffentlichung (`deploy.yml`). Der Start ist nötig, weil GitHub nach einem Push des Bot-Kontos keinen anderen Workflow startet. Hat inzwischen jemand anderes etwas nach `main` gepusht, holt der Workflow diesen Stand und versucht den Push noch einmal.
