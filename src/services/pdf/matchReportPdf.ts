import {
  clubConfig as brandConfig,
} from '../../config/clubConfig';
import { resolveFetchUrl } from '../../utils/assetUrl';
import { summarizeTie } from '../../domain/aggregation';
import { formatPlayerPair } from '../../domain/privacy';
import { evaluateDiscipline } from '../../domain/scoring';
import {
  formatGermanDate,
  formatGermanTime,
  formatGermanTimestamp,
  formatIsoDateForFilename,
} from '../../domain/timezone';
import {
  DISCIPLINE_META,
  getDisciplineOrderForTie,
  type ClubConfig,
  type Team,
  type Tie,
  type Venue,
} from '../../types/domain';

/**
 * Replaces Unicode characters outside jsPDF's built-in Helvetica WinAnsi
 * encoding while preserving German umlauts (ä, ö, ü, Ä, Ö, Ü, ß) verbatim.
 */
export function sanitizeForPdf(value: string): string {
  const transliterated = value
    .replace(/[\u2013\u2014]/g, '-') // en/em dash
    .replace(/\u2026/g, '...') // ellipsis
    .replace(/[\u201C\u201D\u201E]/g, '"') // quotes
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\u00A0/g, ' ') // non-breaking space
    .replace(/\u2192/g, '->')
    .replace(/Ł/g, 'L')
    .replace(/ł/g, 'l')
    .replace(/Đ/g, 'D')
    .replace(/đ/g, 'd')
    .replace(/Ø/g, 'O')
    .replace(/ø/g, 'o')
    .replace(/Ş|Ș/g, 'S')
    .replace(/ş|ș/g, 's')
    .replace(/Ğ/g, 'G')
    .replace(/ğ/g, 'g')
    .replace(/İ/g, 'I')
    .replace(/ı/g, 'i')
    .replace(/Ž/g, 'Z')
    .replace(/ž/g, 'z')
    .replace(/Š/g, 'S')
    .replace(/š/g, 's')
    .replace(/Č|Ć/g, 'C')
    .replace(/č|ć/g, 'c')
    .replace(/Ń/g, 'N')
    .replace(/ń/g, 'n')
    .replace(/Ź|Ż/g, 'Z')
    .replace(/ź|ż/g, 'z')
    .replace(/Ś/g, 'S')
    .replace(/ś/g, 's')
    .replace(/Ą/g, 'A')
    .replace(/ą/g, 'a')
    .replace(/Ę/g, 'E')
    .replace(/ę/g, 'e')
    .replace(/Ț/g, 'T')
    .replace(/ț/g, 't')
    .replace(/Ř/g, 'R')
    .replace(/ř/g, 'r')
    .replace(/Ů/g, 'U')
    .replace(/ů/g, 'u')
    .replace(/Ě/g, 'E')
    .replace(/ě/g, 'e');
  // Preserve German umlauts & WinAnsi Latin-1 characters, strip combining marks on remaining chars
  return transliterated.replace(/[^\x20-\x7E\xA1-\xFF]/g, (ch) =>
    ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7E\xA1-\xFF]/g, ''),
  );
}

export interface GenerateMatchReportOptions {
  tie: Tie;
  team?: Team;
  venue?: Venue;
  clubConfig: ClubConfig;
}

const STATUS_LABEL_DE: Record<Tie['status'], string> = {
  scheduled: 'Geplant',
  live: 'LIVE',
  completed: 'Beendet',
  postponed: 'Verlegt',
  cancelled: 'Abgesagt',
};

/**
 * Generates and triggers download of an official-style A4 German "Spielbericht"
 * PDF 100% client-side. Dynamically imports `jspdf` & `jspdf-autotable` so the
 * initial app bundle incurs 0 KB PDF overhead.
 */
interface EmbeddedClubLogo {
  dataUrl: string;
  format: 'PNG' | 'JPEG' | 'WEBP';
  width: number;
  height: number;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

interface JsPdfWithAutoTable {
  lastAutoTable?: { finalY?: number };
}

/**
 * Loads the compact white-flattened club logo (`public/club-logo-pdf.png`),
 * falling back to `public/club-logo.png`, over same-origin fetch so jsPDF
 * embeds it cleanly with zero CORS issues and tiny PDF file size.
 */
async function loadLocalClubLogoForPdf(): Promise<EmbeddedClubLogo | null> {
  if (!brandConfig.useOfficialLogo || typeof fetch !== 'function') {
    return null;
  }

  const candidatePaths = [
    brandConfig.pdfLogoPath || brandConfig.logoPath,
    brandConfig.logoPath,
  ];

  for (const relPath of candidatePaths) {
    try {
      const logoUrl = resolveFetchUrl(relPath);
      const response = await fetch(logoUrl);
      if (!response.ok) continue;

      const buffer = await response.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      if (bytes.length < 24) continue;

      const lowerPath = relPath.toLowerCase();
      let format: EmbeddedClubLogo['format'] = 'PNG';
      let mime = 'image/png';
      if (lowerPath.endsWith('.jpg') || lowerPath.endsWith('.jpeg')) {
        format = 'JPEG';
        mime = 'image/jpeg';
      } else if (lowerPath.endsWith('.webp')) {
        format = 'WEBP';
        mime = 'image/webp';
      }

      let width = 1;
      let height = 1;
      const isPng =
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47 &&
        bytes[4] === 0x0d &&
        bytes[5] === 0x0a &&
        bytes[6] === 0x1a &&
        bytes[7] === 0x0a;
      if (isPng) {
        const view = new DataView(buffer);
        const parsedW = view.getUint32(16, false);
        const parsedH = view.getUint32(20, false);
        if (parsedW > 0 && parsedH > 0) {
          width = parsedW;
          height = parsedH;
        }
        format = 'PNG';
        mime = 'image/png';
      }

      return {
        dataUrl: `data:${mime};base64,${uint8ToBase64(bytes)}`,
        format,
        width,
        height,
      };
    } catch {
      // Try next fallback candidate
    }
  }

  return null;
}

export async function generateMatchReportPdf({
  tie,
  team,
  venue,
  clubConfig,
}: GenerateMatchReportOptions): Promise<string> {
  const [{ jsPDF }, { default: autoTable }, logo] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
    loadLocalClubLogoForPdf(),
  ]);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const summary = summarizeTie(tie);
  const disciplineOrder = getDisciplineOrderForTie(tie, team?.scoringFormat);
  const totalMatches = disciplineOrder.length;
  const nameMode = clubConfig.privacy.playerNameMode;
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;

  // --- Header Banner ---
  doc.setFillColor(15, 23, 42); // Slate 900
  doc.rect(0, 0, pageWidth, 28, 'F');
  doc.setFillColor(147, 4, 4); // Authentic 1. BV Mülheim Crimson (#930404)
  doc.rect(0, 28, pageWidth, 2.2, 'F');

  let titleX = marginX;
  if (logo) {
    const badgeSize = 17;
    const badgeY = 5.5;
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(marginX, badgeY, badgeSize, badgeSize, 2.2, 2.2, 'F');

    const maxInner = 13.6;
    const aspect = logo.width / logo.height;
    const drawW = aspect >= 1 ? maxInner : maxInner * aspect;
    const drawH = aspect >= 1 ? maxInner / aspect : maxInner;
    const imgX = marginX + (badgeSize - drawW) / 2;
    const imgY = badgeY + (badgeSize - drawH) / 2;
    doc.addImage(
      logo.dataUrl,
      logo.format,
      imgX,
      imgY,
      drawW,
      drawH,
      'club-logo',
      'FAST',
    );
    titleX = marginX + badgeSize + 4;
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(sanitizeForPdf(`${clubConfig.clubName} - Spielbericht`), titleX, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  const subHeader = [
    team?.division ?? 'BLV-NRW Ligabetrieb',
    `Saison ${tie.season}`,
    `Spieltag ${tie.matchday}`,
  ].join('  |  ');
  doc.text(sanitizeForPdf(subHeader), titleX, 20.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text(
    sanitizeForPdf(`Status: ${STATUS_LABEL_DE[tie.status]}`),
    pageWidth - marginX,
    13,
    { align: 'right' },
  );

  // --- Match Metadata Box ---
  let y = 39;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(
    sanitizeForPdf(`${tie.homeTeamName}   vs.   ${tie.awayTeamName}`),
    pageWidth / 2,
    y,
    { align: 'center' },
  );

  y += 6.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  const dateLine = `${formatGermanDate(tie.scheduledAt)}  |  ${formatGermanTime(tie.scheduledAt)}`;
  doc.text(sanitizeForPdf(dateLine), pageWidth / 2, y, { align: 'center' });

  y += 5;
  const venueDisplay = tie.venueOverride ?? venue;
  const venueLine = venueDisplay
    ? `${venueDisplay.name}, ${venueDisplay.street}, ${venueDisplay.postalCode} ${venueDisplay.city}`
    : 'Spielort nicht angegeben';
  doc.text(sanitizeForPdf(venueLine), pageWidth / 2, y, { align: 'center' });

  if (tie.tieWalkover) {
    y += 6;
    doc.setTextColor(185, 28, 28);
    doc.setFont('helvetica', 'bold');
    const setsTotal = totalMatches * 2;
    const ptsTotal = totalMatches * 42;
    const woText =
      tie.tieWalkover === 'home_walkover_win'
        ? `Mannschaftskampf kampflos für Heim gewertet (${totalMatches}:0 / ${setsTotal}:0 / ${ptsTotal}:0)`
        : `Mannschaftskampf kampflos für Gast gewertet (0:${totalMatches} / 0:${setsTotal} / 0:${ptsTotal})`;
    doc.text(sanitizeForPdf(woText), pageWidth / 2, y, { align: 'center' });
  }

  // --- Discipline Scorecard Table (8-match standard or 6-match Mini) ---
  const rows = disciplineOrder.map((code) => {
    const meta = DISCIPLINE_META[code];
    const match = tie.disciplines.find((d) => d.code === code);
    if (!match) {
      return [meta.shortLabel, 'Offen', 'Offen', '-', '-', '-', '0:0'];
    }
    const ev = evaluateDiscipline(match);
    const homeStr = formatPlayerPair(match.homePlayers, nameMode);
    const awayStr = formatPlayerPair(match.awayPlayers, nameMode);

    let s1 = ev.displaySets[0] ?? '-';
    let s2 = ev.displaySets[1] ?? '-';
    let s3 = ev.displaySets[2] ?? '-';
    let pts = ev.isDecided
      ? `${ev.matchPoints[0]}:${ev.matchPoints[1]}`
      : '-';

    if (match.outcome === 'home_walkover_win') {
      s1 = '21:0';
      s2 = '21:0';
      s3 = 'kampflos';
      pts = '1:0';
    } else if (match.outcome === 'away_walkover_win') {
      s1 = '0:21';
      s2 = '0:21';
      s3 = 'kampflos';
      pts = '0:1';
    } else if (match.outcome === 'double_walkover') {
      s1 = '-';
      s2 = '-';
      s3 = 'beids. w.o.';
      pts = '0:0';
    }

    return [
      sanitizeForPdf(meta.shortLabel),
      sanitizeForPdf(homeStr),
      sanitizeForPdf(awayStr),
      sanitizeForPdf(s1),
      sanitizeForPdf(s2),
      sanitizeForPdf(s3),
      sanitizeForPdf(pts),
    ];
  });

  autoTable(doc, {
    startY: y + 8,
    margin: { left: marginX, right: marginX },
    head: [['Disz.', 'Heim', 'Gast', 'Satz 1', 'Satz 2', 'Satz 3', 'Pkt.']],
    body: rows,
    theme: 'grid',
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'center',
    },
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      textColor: [15, 23, 42],
      cellPadding: 3,
      lineColor: [203, 213, 225],
      lineWidth: 0.25,
      valign: 'middle',
    },
    columnStyles: {
      0: { fontStyle: 'bold', halign: 'center', cellWidth: 16 },
      1: { halign: 'left', cellWidth: 46 },
      2: { halign: 'left', cellWidth: 46 },
      3: { halign: 'center', cellWidth: 18 },
      4: { halign: 'center', cellWidth: 18 },
      5: { halign: 'center', cellWidth: 22 },
      6: { fontStyle: 'bold', halign: 'center', cellWidth: 16 },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
  });

  const afterTableY =
    (doc as unknown as JsPdfWithAutoTable).lastAutoTable?.finalY ?? y + 90;

  // --- Summary Totals Box ---
  const boxY = afterTableY + 10;
  const boxW = pageWidth - marginX * 2;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(marginX, boxY, boxW, 28, 2, 2, 'FD');

  const cols = [
    { label: 'SPIELE', value: `${summary.homeMatches} : ${summary.awayMatches}` },
    { label: 'SÄTZE', value: `${summary.homeSets} : ${summary.awaySets}` },
    { label: 'BÄLLE', value: `${summary.homePoints} : ${summary.awayPoints}` },
    {
      label: 'TABELLENPKT.',
      value:
        summary.winner === 'pending'
          ? '- : -'
          : `${summary.leaguePoints.home} : ${summary.leaguePoints.away}`,
    },
  ];
  const colW = boxW / cols.length;
  cols.forEach((col, idx) => {
    const cx = marginX + colW * idx + colW / 2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(sanitizeForPdf(col.label), cx, boxY + 8, { align: 'center' });
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text(sanitizeForPdf(col.value), cx, boxY + 16.5, { align: 'center' });
  });

  const winnerText =
    summary.winner === 'home'
      ? `Sieger: ${tie.homeTeamName}`
      : summary.winner === 'away'
        ? `Sieger: ${tie.awayTeamName}`
        : summary.winner === 'draw'
          ? 'Ergebnis: Unentschieden'
          : 'Ergebnis: Spiel noch offen / live';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  if (summary.winner === 'draw') {
    doc.setTextColor(180, 83, 9);
  } else if (summary.winner === 'pending') {
    doc.setTextColor(71, 85, 105);
  } else {
    doc.setTextColor(5, 150, 105);
  }
  doc.text(sanitizeForPdf(winnerText), pageWidth / 2, boxY + 24, {
    align: 'center',
  });

  // --- Notes Section (if any discipline has notes) ---
  const disciplineNotes = disciplineOrder.map((code) => {
    const match = tie.disciplines.find((d) => d.code === code);
    if (!match?.note?.trim()) return null;
    return `${DISCIPLINE_META[code].shortLabel}: ${match.note.trim()}`;
  }).filter((n): n is string => Boolean(n));

  let notesEndY = boxY + 36;
  if (disciplineNotes.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Hinweise / Sonderwertungen:', marginX, notesEndY);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    notesEndY += 4.5;
    for (const note of disciplineNotes) {
      doc.text(sanitizeForPdf(`- ${note}`), marginX, notesEndY, {
        maxWidth: boxW,
      });
      notesEndY += 4.5;
    }
  }

  // --- Signature Footer (guard against long notes pushing signatures off page) ---
  let sigY = Math.max(notesEndY + 24, 245);
  if (notesEndY > 235) {
    doc.addPage();
    sigY = 42;
  }
  const sigLineW = 72;
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.35);
  doc.line(marginX, sigY, marginX + sigLineW, sigY);
  doc.line(pageWidth - marginX - sigLineW, sigY, pageWidth - marginX, sigY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Unterschrift Mannschaftsführer Heim',
    marginX + sigLineW / 2,
    sigY + 5,
    { align: 'center' },
  );
  doc.text(
    'Unterschrift Mannschaftsführer Gast',
    pageWidth - marginX - sigLineW / 2,
    sigY + 5,
    { align: 'center' },
  );

  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  const footerNote = brandConfig.isPrototypeMode
    ? `Erstellt am ${formatGermanTimestamp()} mit BVM Liga (${clubConfig.clubFullName})  |  ${brandConfig.prototypeNoticeText}`
    : `Erstellt am ${formatGermanTimestamp()} mit BVM Liga (${clubConfig.clubFullName})`;
  doc.text(sanitizeForPdf(footerNote), pageWidth / 2, 284, {
    align: 'center',
  });

  const shortTeam = (team?.shortName ?? tie.teamId).replace(/\s+/g, '');
  const filename = `Spielbericht_${shortTeam}_ST${tie.matchday}_${formatIsoDateForFilename(tie.scheduledAt)}.pdf`;
  doc.save(filename);
  return filename;
}
