# BVM Liga — 1. BV Mülheim Matchcenter & Live-Scoring

Mobile-first sports-broadcast Matchcenter, Live-Scoring-App, Multi-Saison-Archiv und PDF-Spielbericht-Generator für **1. BV Mülheim** (Senioren 1–7, BLV-NRW).

> 100 % eigenständige Codebasis, Icons (`lucide-react`), offizielles Vereinslogo (lokal gehostet) und Datenstruktur — kostenlos hostbar auf **GitHub Pages** oder jeder Vereins-Subdomain.

---

## Features

- **Multi-Saison-Archiv & Saison-Umschalter:** Zentrales Manifest (`public/data/seasons.json`) und sauber getrennte Saisonordner (`public/data/2026-27/`, `public/data/2025-26/`). Archivierte Saisons sind schreibgeschützt, zeigen im `Live`-Tab einen **Saisonrückblick** (S-U-N-Bilanz & letzter Spieltag) und unterstützen **Spielbericht als PDF** sowie teilbare Deep Links (`?season=2025-26`).
- **Live (`#/` / `#/live`):** Aktive Begegnungen mit pulsierender Live-Anzeige und laufenden Feldern. An spielfreien Tagen erscheint der **„Heute spielfrei“**-Hero mit Countdown, Hallenlink (Google Maps) und Recap.
- **Spielplan (`#/spielplan`):** Filter nach Team (`Alle Teams`, `M1–M7`), `Heim`/`Auswärts` und `Anstehend`/`Beendet`. `Beendet` sortiert neueste Spiele zuerst, alle anderen Filter chronologisch aufsteigend.
- **8-Disziplinen-Spielbericht (`#/match/:tieId`):** Authentische BLV-NRW-Reihenfolge (`1. HD`, `2. HD`, `DD`, `1. HE`, `2. HE`, `3. HE`, `DE`, `GD`) mit strenger Regelprüfung (21 Punkte, ≥ 2 Punkte Vorsprung, Sudden-Death-Cap **30:28 / 30:29**, `kampflos`, beidseitig `w.o.`, `Aufgabe`).
- **Kapitän / Live-Eingabe (nur PIN, keine Benutzerkonten):** Einhändiger Court-Side-Zähler (`+1` / `-1`, Direkteingabe, Kader-Schnellauswahl, Sonderwertungen) mit **„Auf diesem Gerät merken“**. Standard-Demo-PIN: **`2026`**.
- **Spielbericht als PDF:** 100 % client-seitiger, kompakter A4-Export (~22 KB) mit lokal eingebettetem, weiß-flachgelegtem Vereinslogo (`public/club-logo-pdf.png`).
- **Öffentliches Feedback-Board (`#/feedback`):** Vereins-Feedback mit Echtzeit-Firestore-Sync, Auto-Flush lokaler Einträge und Status-Triage für Kapitäne.
- **PWA (Android & iOS):** Offline-fähige Installation über Service Worker (`public/sw.js`).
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
npm run generate-pdf-logo  # Kompaktes RGB-Logo für PDF-Export neu erzeugen
npm run generate-icons     # PWA-Icons neu erzeugen
npm run sync:dry           # Dry-Run des turnier.de Sync-Skripts
npm run build              # Produktions-Build nach dist/
```

---

## Kapitän-PIN ohne Benutzerkonten (2-Schritt-Setup in Firestore)

BVM Liga nutzt bewusst **kein Firebase Auth / keine Benutzerkonten**. Der Schreibschutz basiert auf einem **SHA-256-Hash** (`pinToken`):

1. **Hash erzeugen:**
   ```bash
   npm run hash-pin -- 4815 --salt bvm-liga-2026-27
   ```
   Den ausgegebenen `Hash` (und ggf. `Salt`) in `public/data/club-config.json` unter `pinAuth.defaultPinHash` eintragen.
2. **Firestore `config/access` anlegen (2-Schritt-Schutz):**
   - In der Firebase Console unter **Firestore Database** ein neues Dokument `config/access` erstellen.
   - Feld hinzufügen: `pinHash` (`string`) = exakt derselbe SHA-256-Hash wie oben.
   - Die Regeln aus [firestore.rules](firestore.rules) veröffentlichen (`config/{docId}` ist clientseitig **nicht lesbar**, erlaubt aber serverseitige Hash-Prüfung auf `seasons/{seasonId}/ties/{tieId}`).

> Im PIN-Dialog kann jeder Kapitän **„Auf diesem Gerät merken“** aktivieren — gespeichert wird ausschließlich der SHA-256-Hash (niemals die Klartext-PIN).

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
         "tournamentId": "<NEUE_DBV_TURNIER_ID>",
         "clubId": "30"
       }
     }
     ```
2. Ordner `public/data/2027-28/` mit leeren `venues.json` (`[]`), `teams.json` (`[]`) und `ties.json` (`[]`) anlegen (oder direkt per `npm run sync:dbv` füllen).
3. In `firestore.rules` die Funktion `isActiveSeason(seasonId)` auf `['2027-28']` aktualisieren und in der Firebase Console veröffentlichen.
4. Optional neue Saison-PIN mit `npm run hash-pin` rotieren (in `club-config.json` und `config/access`).
5. Die neue Saison-Dateien in `public/sw.js` (`PRECACHE_PATHS`) aufnehmen und `SHELL_CACHE` hochzählen.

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

## Ausfallsichere `turnier.de` Synchronisation (3-fach-Schutz)

`scripts/sync-schedule.mjs` (gesteuert über `.github/workflows/sync-data.yml`):
1. **Nur aktive Saison:** Liest `public/data/seasons.json` und schreibt ausschließlich in `public/data/<activeSeasonId>/` — archivierte Saisons werden niemals verändert.
2. **Validierung vor dem Schreiben:** Prüft nicht-leere Arrays und Pflichtfelder vor jedem Dateischreiben (bricht bei `turnier.de`-Ausfall sauber mit Exit-Code ab) und schreibt atomar via `.tmp`-Datei + Rename.
3. **Nicht-destruktiver Merge:** Erhält bestehende Spielernamen, Satzergebnisse und alle `lockedByCaptain: true`-Begegnungen. Zusätzlich steht im Kapitän-Modus jederzeit **Export JSON / Import JSON** als manuelles Backup bereit.
