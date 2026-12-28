import { assetUrl } from '../../utils/assetUrl';

export interface DocChapterChip {
  num: string;
  label: string;
  targetId: string;
}

export interface DocTocItem {
  num: string;
  id: string;
  title: string;
  isSub?: boolean;
}

export type DocScreenshotKey =
  | 'teamsHome'
  | 'teamDetails'
  | 'spielplanKarten'
  | 'spielplanKalender'
  | 'matchDetail'
  | 'liveTab'
  | 'lineupPlanner'
  | 'captainScoring';

export interface DocScreenshotMeta {
  src: string;
  alt: string;
  caption: string;
}

export const DOC_CHAPTER_CHIPS: DocChapterChip[] = [
  { num: '1', label: 'App aufs Handy', targetId: 'doc-1' },
  { num: '2', label: 'Teams & Mein Team', targetId: 'doc-2-1' },
  { num: '3', label: 'Spielplan & Hallen', targetId: 'doc-3-1' },
  { num: '4', label: 'Live & Planer', targetId: 'doc-4-1' },
  { num: '5', label: 'PDF & Kalender', targetId: 'doc-5' },
  { num: '6', label: 'Saison & Offline', targetId: 'doc-6' },
  { num: '7', label: 'Feedback', targetId: 'doc-7' },
  { num: '8', label: 'Kapitän & Scoring', targetId: 'doc-8-1' },
];

export const DOC_TOC_ITEMS: DocTocItem[] = [
  { num: '1', id: 'doc-1', title: 'App aufs Handy holen' },
  {
    num: '2.1',
    id: 'doc-2-1',
    title: 'Startseite „Teams“ & Meine Mannschaft',
    isSub: true,
  },
  {
    num: '2.2',
    id: 'doc-2-2',
    title: 'Tabelle, Bilanzen & Meldeliste',
    isSub: true,
  },
  {
    num: '3.1',
    id: 'doc-3-1',
    title: 'Spielplan, Ansichten & Filter',
    isSub: true,
  },
  {
    num: '3.2',
    id: 'doc-3-2',
    title: 'Kalender, Wochenende & Hallen',
    isSub: true,
  },
  {
    num: '3.3',
    id: 'doc-3-3',
    title: 'Spielbericht im Detail',
    isSub: true,
  },
  {
    num: '4.1',
    id: 'doc-4-1',
    title: 'Spieltag live verfolgen',
    isSub: true,
  },
  {
    num: '4.2',
    id: 'doc-4-2',
    title: 'Aufstellungs-Planer & BLV-NRW Regelcheck',
    isSub: true,
  },
  {
    num: '5',
    id: 'doc-5',
    title: 'Spielbericht als PDF, .ics & Teilen',
  },
  {
    num: '6',
    id: 'doc-6',
    title: 'Saison-Archiv, Design & Datenstand',
  },
  {
    num: '7',
    id: 'doc-7',
    title: 'Feedback & Verbesserungsvorschläge',
  },
  {
    num: '8.1',
    id: 'doc-8-1',
    title: 'Kapitän-Modus entsperren',
    isSub: true,
  },
  {
    num: '8.2',
    id: 'doc-8-2',
    title: 'Live-Spiele & Ergebnisse eintragen',
    isSub: true,
  },
];

export const DOC_SCREENSHOTS: Record<DocScreenshotKey, DocScreenshotMeta> = {
  teamsHome: {
    src: assetUrl('docs/01-teams-home.webp'),
    alt: 'BVM Liga Startseite Mannschaften mit Meine Mannschaft wählen, Kategoriefilter und aufgeklapptem Team-Banner',
    caption: 'Startseite „Teams“ mit Filter & aufgeklapptem Team-Banner',
  },
  teamDetails: {
    src: assetUrl('docs/02-team-details.webp'),
    alt: 'BVM Liga Team-Tabelle Kreisliga Nord 1 mit Team-Auswahl und hervorgehobener Zeile von 1. BV Mülheim 7',
    caption: 'Team-Tabelle mit markierter BVM-Zeile & Unter-Reitern',
  },
  spielplanKarten: {
    src: assetUrl('docs/03-spielplan-karten.webp'),
    alt: 'BVM Liga Spielplan Kartenansicht mit Team-Dropdown, Ansichten-Leiste und Filtern',
    caption: 'Spielplan „Karten“ mit Ansichten, Filtern & Vereinswappen',
  },
  spielplanKalender: {
    src: assetUrl('docs/04-spielplan-kalender.webp'),
    alt: 'BVM Liga Monatskalender Januar 2027 mit Nächster Spieltag und grauer anstehender Spielkarte darunter',
    caption: 'Kalender mit „Nächster Spieltag“ & anstehender Karte',
  },
  matchDetail: {
    src: assetUrl('docs/05-match-detail.webp'),
    alt: 'BVM Liga Spielbericht mit Teilen, .ics Kalender-Button, PDF-Export und Spielstand-Kopfzeile',
    caption: 'Spielbericht mit PDF, .ics, Teilen & Gesamtergebnis',
  },
  liveTab: {
    src: assetUrl('docs/06-live-tab.webp'),
    alt: 'BVM Liga Live-Tab mit scrollbarer Datumsleiste, Team-Auswahl und Vorschau auf das nächste Spiel',
    caption: 'Live-Tab mit scrollbarer Datumsleiste & Vorschau',
  },
  lineupPlanner: {
    src: assetUrl('docs/07-lineup-planner.webp'),
    alt: 'BVM Liga Aufstellungs-Planer mit HD-Platzziffernsummen-Vergleich, Auto-Sortieren und Disziplin-Auswahl',
    caption: 'Aufstellungs-Planer mit Live-HD-Summen & Auto-Sortieren',
  },
  captainScoring: {
    src: assetUrl('docs/08-captain-scoring.webp'),
    alt: 'BVM Liga Kapitän-Steuerung mit Status-Schalter, Aufstellungs-Assistent, Gegner-Link und Live-Link',
    caption: 'Kapitän-Steuerung für Aufstellung, Gegner-Link & Status',
  },
};
