# BVM Liga — 1. BV Mülheim Matchcenter & Live-Scoring

Mobile-first sports-broadcast Matchcenter, Live-Scoring-App und PDF-Spielbericht-Generator für **1. BV Mülheim** (Senioren 1–7, Fokus auf **1. BV Mülheim 7**, BLV-NRW).

> 100 % eigenständige Codebasis, Icons (`lucide-react`), Geometrie-Wappen und Datenstruktur — kostenlos hostbar auf **GitHub Pages**.

---

## Features

- **Live (`#/` / `#/live`):** Aktive Begegnungen mit pulsierender Live-Anzeige, Tabellen-Scores (`tabular-nums`) und laufenden Feldern. An spielfreien Tagen erscheint der **„Heute spielfrei“**-Hero mit Countdown zum nächsten Spiel, Google-Maps-Hallenlink und Recap des letzten Spieltags.
- **Spielplan (`#/spielplan`):** URL-synchronisierte Filter nach Team (`1. BV Mülheim 7` als Standard), `Heim`/`Auswärts` und `Anstehend`/`Beendet`.
- **8-Disziplinen-Spielbericht (`#/match/:tieId`):** Authentische BLV-NRW-Reihenfolge (`1. HD`, `2. HD`, `DD`, `1. HE`, `2. HE`, `3. HE`, `DE`, `GD`) mit strenger Regelprüfung (21 Punkte, ≥ 2 Punkte Vorsprung, Sudden-Death-Cap **30:28 / 30:29**, `kampflos`, beidseitig `w.o.`, `Aufgabe`).
- **Kapitän / Live-Eingabe (PIN-geschützt):** Einhändiger Court-Side-Zähler (`+1` / `-1` + Direkteingabe + Kader-Schnellauswahl + Sonderwertungen). Standard-Demo-PIN: **`2026`**.
- **Spielbericht als PDF:** 100 % client-seitiger A4-Export über dynamisch geladenes `jspdf` + `jspdf-autotable` (0 KB Einfluss auf den Initial-Load).
- **Hybrid-Datenarchitektur:** Zero-Backend Lokal-Modus (`public/data/*.json` + `localStorage` + JSON Export/Import), optionaler **Firebase Firestore Spark Free Tier** Echtzeit-Sync sowie automatisierte **GitHub Actions**.
- **Phase-2-ready:** `Jugend`-Teams können ohne Refactoring über `"enableYouthCategory": true` aktiviert werden.
- **DSGVO & Rechtliches:** Impressum- (`§ 5 DDG`) und Datenschutz-Vorlagen sowie umschaltbare Namensanzeige (`"full"` vs. `"firstNameInitial"`).

---

## Als Smartphone-App installieren (PWA — Android & iOS)

BVM Liga ist eine vollständige, offline-fähige **Progressive Web App (PWA)** mit Service Worker, Web-App-Manifest und App-Icons (`192×192`, `512×512`, `maskable` & Apple Touch Icon):

- **Android (Chrome / Edge / Samsung Internet):** Website öffnen → im Banner auf **„Installieren“** tippen (oder Browser-Menü `⋮` → **„App installieren“**). BVM Liga erscheint wie eine native App auf dem Startbildschirm und läuft im Vollbildmodus.
- **iPhone / iPad (Safari):** Website öffnen → **Teilen-Symbol** → **„Zum Home-Bildschirm“**.
- **Offline-Hallenbetrieb:** Bereits geladene Spielpläne und die App-Oberfläche werden durch `public/sw.js` zwischengespeichert und funktionieren auch bei schlechtem Empfang in der Sporthalle.
- **App-Icons neu erzeugen:** `npm run generate-icons`

---

## Lokale Entwicklung

```bash
npm install
npm run dev
```

Qualitäts- & Testbefehle:

```bash
npm run typecheck   # TypeScript Strict Check
npm run lint        # ESLint
npm test            # Vitest Unit- & Komponententests
npm run sync:dry    # Dry-Run des Sync-Skripts
npm run build       # Produktions-Build nach dist/
```

---

## Kapitän-PIN pro Saison rotieren

1. Neuen SHA-256-Hash erzeugen:
   ```bash
   npm run hash-pin -- 4815
   ```
   Optional mit neuem Saison-Salt:
   ```bash
   npm run hash-pin -- 4815 --salt bvm-liga-2027-28
   ```
2. Den ausgegebenen `Hash` (und ggf. `Salt`) in `public/data/club-config.json` unter `pinAuth.defaultPinHash` eintragen.
3. Optional können unter `pinAuth.teamPinHashes` eigene PINs pro Mannschaft (z. B. `"bvm-7"`) vergeben werden.

> **Sicherheitshinweis:** In einer rein statischen SPA dient eine client-seitige PIN dem Schutz vor versehentlichen Änderungen. Für echten Schreibschutz im öffentlichen Cloud-Betrieb empfiehlt sich in `firestore.rules` die Aktivierung von Firebase Authentication (siehe unten).

---

## Datenschutz- & Phase-2-Schalter (`public/data/club-config.json`)

- **Namensanzeige:** `"privacy": { "playerNameMode": "full" }` oder `"firstNameInitial"` (z. B. `L. Weber`).
- **Jugend-Kategorie (Phase 2):** `"enableYouthCategory": true` schaltet automatisch den `Senioren | Jugend`-Umschalter im Tab `Teams` frei.

---

## Zero-Backend Lokal-Modus (Standard)

Ohne weitere Konfiguration läuft die App sofort im **Lokal-Modus**:
- Baseline-Daten liegen in `public/data/{club-config,venues,teams,ties}.json`.
- Kapitän-Änderungen werden direkt im Browser (`localStorage`) gepuffert.
- Über **Export JSON** im Kapitän-Panel lädt der Kapitän eine validierte `ties.json` herunter und kann sie direkt in `public/data/ties.json` im Repository committen.

---

## Optional: Echtzeit-Cloud-Modus (Firebase Firestore Spark Free Tier)

1. Im [Firebase Console](https://console.firebase.google.com/) ein kostenloses **Spark**-Projekt anlegen.
2. Eine **Web-App** registrieren und die `firebaseConfig`-Werte kopieren.
3. **Cloud Firestore** im Produktionsmodus erstellen (Region `eur3` / Frankfurt empfohlen) und die Regeln aus `firestore.rules` veröffentlichen.
4. Lokal in `.env.local` (siehe `.env.example`) oder **mit einem Befehl** per Skript konfigurieren (schreibt `.env.local`, setzt alle 6 GitHub Secrets via `gh` und startet das Deployment automatisch):
   ```bash
   npm run setup-firebase -- --apiKey=AIza... --authDomain=... --projectId=... --storageBucket=... --messagingSenderId=... --appId=...
   ```
   (Alternativ mit JSON-Datei: `npm run setup-firebase -- --file=firebase-config.json`.)
5. Sobald `VITE_FIREBASE_API_KEY` und `VITE_FIREBASE_PROJECT_ID` beim Build vorhanden sind, schaltet BVM Liga automatisch auf Echtzeit-Synchronisation (`onSnapshot` + IndexedDB-Offline-Puffer + atomare Disziplin-Updates) um.
6. *Empfehlung für Produktivbetrieb:* Firebase Auth (E-Mail/Passwort für Kapitäne) aktivieren und in `firestore.rules` `return request.auth != null;` einkommentieren.

---

## GitHub Pages & Automatisierung

1. Repository auf GitHub erstellen und pushen (`main`-Branch).
2. In GitHub unter **Settings → Pages → Source** auf **GitHub Actions** umstellen.
3. Der Workflow `.github/workflows/deploy.yml` führt bei jedem Push auf `main` automatisch `typecheck`, `lint`, `test`, `build` und das Deployment aus.
4. Der Sync-Workflow `.github/workflows/sync-data.yml` läuft automatisch am Wochenende und Montagmorgen (sowie manuell via `workflow_dispatch`) und holt standardmäßig die offiziellen 2026/27 Daten von `dbv.turnier.de` (`SYNC_SOURCE_TYPE=dbv-turnier`, `id=D6F7A756-39F3-4CB4-8F27-0E30E0421F4A`, `club=30`). Lokal ausführbar mit:
   ```bash
   npm run sync:dbv
   ```
   Alternativ können `SYNC_SOURCE_TYPE` (`json` | `csv` | `turnier`) und `SYNC_SOURCE_URL` als Repository Variables gesetzt werden.
   Der Merge überschreibt **niemals** `lockedByCaptain: true`.
