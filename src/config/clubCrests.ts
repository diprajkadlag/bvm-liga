export type CrestPattern = 'split' | 'sash' | 'stripes' | 'chevron' | 'ring';

export interface ClubCrestSpec {
  readonly slug: string;
  readonly clubName: string;
  readonly monogram: string;
  readonly primary: string;
  readonly secondary: string;
  readonly textOnPrimary: string;
  readonly pattern: CrestPattern;
  readonly localLogoPath?: string;
  readonly logoBackdrop?: 'light' | 'dark';
}

const RAW_OPPONENT_CRESTS: Record<string, Omit<ClubCrestSpec, 'slug' | 'clubName'>> = {
  '1. BC Beuel': {
    monogram: 'BB',
    primary: '#0F2A4A',
    secondary: '#F59E0B',
    textOnPrimary: '#FFFFFF',
    pattern: 'sash',
    localLogoPath: 'logos/1-bc-beuel.svg',
  },
  '1. BC Herten': {
    monogram: 'BH',
    primary: '#1E3A8A',
    secondary: '#FFFFFF',
    textOnPrimary: '#FFFFFF',
    pattern: 'split',
    localLogoPath: 'logos/1-bc-herten.png',
  },
  '1. BC Recklinghausen': {
    monogram: 'BR',
    primary: '#000000',
    secondary: '#FFFFFF',
    textOnPrimary: '#FFFFFF',
    pattern: 'split',
    localLogoPath: 'logos/1-bc-recklinghausen.webp',
  },
  '1. BC Sbr.-Bischmisheim': {
    monogram: 'SB',
    primary: '#104988',
    secondary: '#FFFFFF',
    textOnPrimary: '#FFFFFF',
    pattern: 'sash',
    localLogoPath: 'logos/1-bc-sbr-bischmisheim.webp',
  },
  '1. BC Wipperfeld': {
    monogram: 'BW',
    primary: '#15803D',
    secondary: '#FDE047',
    textOnPrimary: '#FFFFFF',
    pattern: 'chevron',
    localLogoPath: 'logos/1-bc-wipperfeld.png',
  },
  '1. CfB Köln': {
    monogram: 'CK',
    primary: '#B91C1C',
    secondary: '#FFFFFF',
    textOnPrimary: '#FFFFFF',
    pattern: 'stripes',
    localLogoPath: 'logos/1-cfb-koeln.png',
  },
  '1. Essener BC': {
    monogram: 'EB',
    primary: '#1E293B',
    secondary: '#EF4444',
    textOnPrimary: '#FFFFFF',
    pattern: 'sash',
    localLogoPath: 'logos/1-essener-bc.png',
  },
  'Badminton Club Kleve': {
    monogram: 'BK',
    primary: '#2B3A6F',
    secondary: '#FFFFFF',
    textOnPrimary: '#FFFFFF',
    pattern: 'ring',
    localLogoPath: 'logos/badminton-club-kleve.webp',
  },
  'BC 89 Bottrop': {
    monogram: '89',
    primary: '#0369A1',
    secondary: '#F8FAFC',
    textOnPrimary: '#FFFFFF',
    pattern: 'ring',
    localLogoPath: 'logos/bc-89-bottrop.png',
  },
  'BC Herringen': {
    monogram: 'BH',
    primary: '#0F766E',
    secondary: '#FDE68A',
    textOnPrimary: '#FFFFFF',
    pattern: 'split',
    localLogoPath: 'logos/bc-herringen.png',
  },
  'BC Hohenlimburg': {
    monogram: 'HL',
    primary: '#1D4ED8',
    secondary: '#FACC15',
    textOnPrimary: '#FFFFFF',
    pattern: 'chevron',
    localLogoPath: 'logos/bc-hohenlimburg.png',
  },
  'BC Phönix Hövelhof': {
    monogram: 'PH',
    primary: '#D0332C',
    secondary: '#181717',
    textOnPrimary: '#FFFFFF',
    pattern: 'sash',
    localLogoPath: 'logos/bc-phoenix-hoevelhof.webp',
  },
  'BC PreussenPark': {
    monogram: 'PP',
    primary: '#007EA7',
    secondary: '#FFFFFF',
    textOnPrimary: '#FFFFFF',
    pattern: 'ring',
    localLogoPath: 'logos/bc-preussenpark.webp',
  },
  'BC RW Borbeck': {
    monogram: 'RB',
    primary: '#DC2626',
    secondary: '#FFFFFF',
    textOnPrimary: '#FFFFFF',
    pattern: 'stripes',
    localLogoPath: 'logos/bc-rw-borbeck.png',
  },
  'BC Westfalia Herne': {
    monogram: 'WH',
    primary: '#000000',
    secondary: '#FFFFFF',
    textOnPrimary: '#FFFFFF',
    pattern: 'chevron',
    localLogoPath: 'logos/bc-westfalia-herne.webp',
  },
  'Blau-Weiss Wittorf-NMS': {
    monogram: 'BW',
    primary: '#007BC4',
    secondary: '#FFFFFF',
    textOnPrimary: '#FFFFFF',
    pattern: 'sash',
    localLogoPath: 'logos/blau-weiss-wittorf-nms.webp',
  },
  'Bottroper BG': {
    monogram: 'BG',
    primary: '#181816',
    secondary: '#FFFFFF',
    textOnPrimary: '#FFFFFF',
    pattern: 'split',
    localLogoPath: 'logos/bottroper-bg.webp',
  },
  'BV RW Wesel': {
    monogram: 'RW',
    primary: '#B91C1C',
    secondary: '#F8FAFC',
    textOnPrimary: '#FFFFFF',
    pattern: 'sash',
    localLogoPath: 'logos/bv-rw-wesel.png',
  },
  'BVH Dorsten': {
    monogram: 'BD',
    primary: '#17803F',
    secondary: '#181515',
    textOnPrimary: '#FFFFFF',
    pattern: 'split',
    localLogoPath: 'logos/bvh-dorsten.webp',
  },
  'DJK Adler Oberhausen': {
    monogram: 'AO',
    primary: '#111827',
    secondary: '#E11D48',
    textOnPrimary: '#FFFFFF',
    pattern: 'chevron',
    localLogoPath: 'logos/djk-adler-oberhausen.png',
  },
  'DJK BV Essen-Werden': {
    monogram: 'EW',
    primary: '#007A50',
    secondary: '#FFFFFF',
    textOnPrimary: '#FFFFFF',
    pattern: 'ring',
    localLogoPath: 'logos/djk-bv-essen-werden.webp',
  },
  'DSC Kaiserberg': {
    monogram: 'DK',
    primary: '#1E40AF',
    secondary: '#FFFFFF',
    textOnPrimary: '#FFFFFF',
    pattern: 'split',
    localLogoPath: 'logos/dsc-kaiserberg.png',
  },
  'Eintracht Emmerich': {
    monogram: 'EE',
    primary: '#7C2D12',
    secondary: '#FDBA74',
    textOnPrimary: '#FFFFFF',
    pattern: 'stripes',
    localLogoPath: 'logos/eintracht-emmerich.jpg',
  },
  'Gladbecker FC': {
    monogram: 'GF',
    primary: '#DB081A',
    secondary: '#FFFFFF',
    textOnPrimary: '#FFFFFF',
    pattern: 'chevron',
    localLogoPath: 'logos/gladbecker-fc.webp',
  },
  'Homberger TV': {
    monogram: 'HT',
    primary: '#047857',
    secondary: '#FFFFFF',
    textOnPrimary: '#FFFFFF',
    pattern: 'split',
    localLogoPath: 'logos/homberger-tv.svg',
  },
  'MTV Rheinwacht Dinslaken': {
    monogram: 'RD',
    primary: '#0E7490',
    secondary: '#F8FAFC',
    textOnPrimary: '#FFFFFF',
    pattern: 'sash',
    localLogoPath: 'logos/mtv-rheinwacht-dinslaken.png',
  },
  'OSC BG Essen-Werden': {
    monogram: 'OW',
    primary: '#203B82',
    secondary: '#FEE10C',
    textOnPrimary: '#FFFFFF',
    pattern: 'split',
    localLogoPath: 'logos/osc-bg-essen-werden.webp',
  },
  'OSC Rheinhausen': {
    monogram: 'OR',
    primary: '#1E3A5F',
    secondary: '#38BDF8',
    textOnPrimary: '#FFFFFF',
    pattern: 'ring',
    localLogoPath: 'logos/osc-rheinhausen.svg',
  },
  'PSV Gelsenkirchen-Buer': {
    monogram: 'PB',
    primary: '#15803D',
    secondary: '#1E293B',
    textOnPrimary: '#FFFFFF',
    pattern: 'split',
    localLogoPath: 'logos/psv-gelsenkirchen-buer.png',
  },
  'SC Münster 08': {
    monogram: '08',
    primary: '#065F46',
    secondary: '#F8FAFC',
    textOnPrimary: '#FFFFFF',
    pattern: 'ring',
    localLogoPath: 'logos/sc-muenster-08.png',
  },
  'SC Union 08 Lüdinghausen': {
    monogram: 'UL',
    primary: '#0C4A6E',
    secondary: '#FACC15',
    textOnPrimary: '#FFFFFF',
    pattern: 'chevron',
    localLogoPath: 'logos/sc-union-08-luedinghausen.png',
  },
  'SG Duisburg-Süd': {
    monogram: 'DS',
    primary: '#007DC4',
    secondary: '#FFCF00',
    textOnPrimary: '#FFFFFF',
    pattern: 'split',
    localLogoPath: 'logos/sg-duisburg-sued.webp',
  },
  'SG Neukirchen-Vluyn': {
    monogram: 'NV',
    primary: '#D40000',
    secondary: '#333333',
    textOnPrimary: '#FFFFFF',
    pattern: 'split',
    localLogoPath: 'logos/sg-neukirchen-vluyn.webp',
  },
  'Spvgg Sterkrade-Nord': {
    monogram: 'SN',
    primary: '#1D4ED8',
    secondary: '#FFFFFF',
    textOnPrimary: '#FFFFFF',
    pattern: 'stripes',
    localLogoPath: 'logos/spvgg-sterkrade-nord.webp',
  },
  'SSV WBG Bochum': {
    monogram: 'WB',
    primary: '#003C71',
    secondary: '#60A5FA',
    textOnPrimary: '#FFFFFF',
    pattern: 'sash',
    localLogoPath: 'logos/ssv-wbg-bochum.png',
  },
  'STC Blau-Weiss Solingen': {
    monogram: 'BS',
    primary: '#0E2C56',
    secondary: '#43B0E0',
    textOnPrimary: '#FFFFFF',
    pattern: 'ring',
    localLogoPath: 'logos/stc-blau-weiss-solingen.webp',
  },
  'SV Berliner Brauereien': {
    monogram: 'BB',
    primary: '#17348E',
    secondary: '#FFFFFF',
    textOnPrimary: '#FFFFFF',
    pattern: 'split',
    localLogoPath: 'logos/sv-berliner-brauereien.webp',
  },
  'SV Fun-Ball Dortelweil': {
    monogram: 'FD',
    primary: '#3F4F55',
    secondary: '#EF7C00',
    textOnPrimary: '#FFFFFF',
    pattern: 'chevron',
    localLogoPath: 'logos/sv-fun-ball-dortelweil.webp',
  },
  'SV Rees': {
    monogram: 'SR',
    primary: '#334155',
    secondary: '#FACC15',
    textOnPrimary: '#FFFFFF',
    pattern: 'split',
    localLogoPath: 'logos/sv-rees.jpg',
  },
  'SV Straelen': {
    monogram: 'SS',
    primary: '#FFEC00',
    secondary: '#004B26',
    textOnPrimary: '#004B26',
    pattern: 'ring',
    localLogoPath: 'logos/sv-straelen.webp',
  },
  'Tbd. Osterfeld': {
    monogram: 'TO',
    primary: '#CC1417',
    secondary: '#FFFFFF',
    textOnPrimary: '#FFFFFF',
    pattern: 'chevron',
    localLogoPath: 'logos/tbd-osterfeld.webp',
  },
  'TSV Heimaterde MH': {
    monogram: 'TH',
    primary: '#010101',
    secondary: '#FFFFFF',
    textOnPrimary: '#FFFFFF',
    pattern: 'sash',
    localLogoPath: 'logos/tsv-heimaterde-mh.webp',
  },
  'TSV Trittau': {
    monogram: 'TT',
    primary: '#015EA3',
    secondary: '#DA301D',
    textOnPrimary: '#FFFFFF',
    pattern: 'split',
    localLogoPath: 'logos/tsv-trittau.webp',
  },
  'TSV Viktoria Mülheim': {
    monogram: 'VM',
    primary: '#3E5B98',
    secondary: '#F1EFEF',
    textOnPrimary: '#FFFFFF',
    pattern: 'chevron',
    localLogoPath: 'logos/tsv-viktoria-muelheim.webp',
  },
  'TuS Friedrichsdorf': {
    monogram: 'TF',
    primary: '#008031',
    secondary: '#020101',
    textOnPrimary: '#FFFFFF',
    pattern: 'ring',
    localLogoPath: 'logos/tus-friedrichsdorf.webp',
  },
  'TV Datteln': {
    monogram: 'TD',
    primary: '#D90204',
    secondary: '#FCDA04',
    textOnPrimary: '#FFFFFF',
    pattern: 'split',
    localLogoPath: 'logos/tv-datteln.webp',
  },
  'TV Refrath': {
    monogram: 'TR',
    primary: '#1D4ED8',
    secondary: '#E0F2FE',
    textOnPrimary: '#FFFFFF',
    pattern: 'sash',
    localLogoPath: 'logos/tv-refrath.png',
  },
  'TV Stoppenberg': {
    monogram: 'TS',
    primary: '#3730A3',
    secondary: '#FFFFFF',
    textOnPrimary: '#FFFFFF',
    pattern: 'stripes',
    localLogoPath: 'logos/tv-stoppenberg.webp',
  },
  'VfB GW Mülheim': {
    monogram: 'GW',
    primary: '#15803D',
    secondary: '#FFFFFF',
    textOnPrimary: '#FFFFFF',
    pattern: 'stripes',
    localLogoPath: 'logos/vfb-gw-muelheim.png',
  },
  'VfL Gladbeck 1921': {
    monogram: 'VG',
    primary: '#B91C1C',
    secondary: '#111827',
    textOnPrimary: '#FFFFFF',
    pattern: 'split',
    localLogoPath: 'logos/vfl-gladbeck-1921.png',
  },
};

const FALLBACK_PALETTES: readonly { primary: string; secondary: string }[] = [
  { primary: '#334155', secondary: '#94A3B8' },
  { primary: '#1E3A8A', secondary: '#93C5FD' },
  { primary: '#065F46', secondary: '#6EE7B7' },
  { primary: '#7C2D12', secondary: '#FDBA74' },
  { primary: '#5B21B6', secondary: '#C4B5FD' },
  { primary: '#0E7490', secondary: '#67E8F9' },
];

const PATTERNS: readonly CrestPattern[] = [
  'split',
  'sash',
  'stripes',
  'chevron',
  'ring',
];

function slugifyClub(name: string): string {
  return name
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Strips trailing team numbers or youth/schüler/mini codes
 * (e.g. `"1. BV Mülheim 7"` or `"Tbd. Osterfeld M1"` -> `"1. BV Mülheim"` / `"Tbd. Osterfeld"`).
 */
export function extractClubName(teamName: string): string {
  return teamName
    .trim()
    .replace(/\s+(?:[JSM]\d+|U\d+|\d{1,2}|I|II|III|IV|V|VI|VII)$/i, '')
    .trim();
}

export function isBvmClub(teamName: string): boolean {
  return /^1\.\s*BV\s*Mülheim\b/i.test(teamName.trim());
}

function buildFallbackMonogram(clubName: string): string {
  const tokens = clubName
    .replace(/[^A-Za-zÄÖÜäöüß0-9\s-]/g, '')
    .split(/[\s-]+/)
    .filter((t) => t.length > 0 && !/^\d+$/.test(t));
  if (tokens.length >= 2) {
    return `${tokens[0]![0]!}${tokens[1]![0]!}`.toUpperCase();
  }
  return clubName.slice(0, 2).toUpperCase() || 'BC';
}

export function getKnownOpponentClubNames(): string[] {
  return Object.keys(RAW_OPPONENT_CRESTS);
}

export function getClubCrestSpec(teamName: string): ClubCrestSpec {
  const clubName = extractClubName(teamName);
  if (isBvmClub(clubName)) {
    return {
      slug: '1-bv-muelheim',
      clubName: '1. BV Mülheim',
      monogram: 'BM',
      primary: '#930404',
      secondary: '#FFFFFF',
      textOnPrimary: '#FFFFFF',
      pattern: 'ring',
      localLogoPath: 'club-logo.png',
    };
  }

  const exact = RAW_OPPONENT_CRESTS[clubName];
  if (exact) {
    return {
      slug: slugifyClub(clubName),
      clubName,
      ...exact,
    };
  }

  // Case-insensitive match fallback
  const lower = clubName.toLowerCase();
  for (const [key, spec] of Object.entries(RAW_OPPONENT_CRESTS)) {
    if (key.toLowerCase() === lower) {
      return { slug: slugifyClub(key), clubName: key, ...spec };
    }
  }

  const hash = hashString(clubName);
  const palette = FALLBACK_PALETTES[hash % FALLBACK_PALETTES.length]!;
  return {
    slug: slugifyClub(clubName) || 'club',
    clubName,
    monogram: buildFallbackMonogram(clubName),
    primary: palette.primary,
    secondary: palette.secondary,
    textOnPrimary: '#FFFFFF',
    pattern: PATTERNS[hash % PATTERNS.length]!,
  };
}
