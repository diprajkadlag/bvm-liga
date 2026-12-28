import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FeedbackEntrySchema } from '../domain/schemas';
import { CaptainAuthProvider } from '../context/CaptainAuthContext';
import { LeagueDataProvider } from '../context/LeagueDataContext';
import { PwaInstallProvider } from '../context/PwaInstallContext';
import { FeedbackPage } from '../pages/FeedbackPage';
import {
  FEEDBACK_LOCAL_KEY,
  formatOpenFeedbackForChat,
  submitFeedback,
  subscribeFeedback,
} from '../services/feedback/feedbackService';
import type { FeedbackEntry } from '../types/feedback';

// Force zero-network Local Mode inside unit tests
vi.mock('../services/data/firebaseAdapter', async (importOriginal) => {
  const mod =
    await importOriginal<typeof import('../services/data/firebaseAdapter')>();
  return {
    ...mod,
    getFirebaseEnvConfig: () => null,
  };
});

describe('Feedback schema, chat formatter & FeedbackPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('validates FeedbackEntrySchema bounds strictly', () => {
    const valid = FeedbackEntrySchema.safeParse({
      id: 'fb-1',
      authorName: 'Lukas',
      category: 'bug',
      area: 'Spielbericht / PDF',
      message: 'PDF-Button reagiert langsam.',
      status: 'open',
      createdAt: '2026-12-27T17:00:00Z',
    });
    expect(valid.success).toBe(true);

    expect(
      FeedbackEntrySchema.safeParse({
        id: 'fb-2',
        authorName: '',
        category: 'bug',
        message: 'Test message',
        status: 'open',
        createdAt: '2026-12-27T17:00:00Z',
      }).success,
    ).toBe(false);

    expect(
      FeedbackEntrySchema.safeParse({
        id: 'fb-3',
        authorName: 'Max',
        category: 'bug',
        message: 'Hi',
        status: 'open',
        createdAt: '2026-12-27T17:00:00Z',
      }).success,
    ).toBe(false);

    expect(
      FeedbackEntrySchema.safeParse({
        id: 'fb-4',
        authorName: 'Max',
        category: 'invalid',
        message: 'Valid length text',
        status: 'open',
        createdAt: '2026-12-27T17:00:00Z',
      }).success,
    ).toBe(false);
  });

  it('formats only open feedback grouped cleanly for chat', () => {
    const entries: FeedbackEntry[] = [
      {
        id: '1',
        authorName: 'Anna',
        category: 'bug',
        area: 'Spielplan',
        message: 'Filter springt kurz',
        status: 'open',
        createdAt: '2026-12-27T17:00:00Z',
      },
      {
        id: '2',
        authorName: 'Jonas',
        category: 'suggestion',
        message: 'Darkmode als Standard',
        status: 'done',
        createdAt: '2026-12-27T17:01:00Z',
      },
      {
        id: '3',
        authorName: 'Klara',
        category: 'improvement',
        message: 'Schrift auf Handy etwas größer',
        status: 'open',
        createdAt: '2026-12-27T17:02:00Z',
      },
    ];
    const md = formatOpenFeedbackForChat(entries);
    expect(md).toContain('Fehler / Bugs (1)');
    expect(md).toContain('**Anna** [Spielplan]: Filter springt kurz');
    expect(md).toContain('Verbesserungen (1)');
    expect(md).not.toContain('Jonas');
  });

  it('submits public feedback, displays it in the board, and filters by category', async () => {
    localStorage.setItem(
      FEEDBACK_LOCAL_KEY,
      JSON.stringify([
        {
          id: 'fb-existing',
          authorName: 'Heiko',
          category: 'praise',
          area: 'Allgemein',
          message: 'Sieht super aus!',
          status: 'open',
          createdAt: '2026-12-27T16:00:00Z',
        },
      ]),
    );

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => [],
      })),
    );

    render(
      <PwaInstallProvider>
        <LeagueDataProvider>
          <CaptainAuthProvider>
            <FeedbackPage />
          </CaptainAuthProvider>
        </LeagueDataProvider>
      </PwaInstallProvider>,
    );

    expect(await screen.findByText('Sieht super aus!')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Fehler \/ Bug/i }));
    await user.type(screen.getByLabelText(/Dein Name/i), 'Dipraj');
    await user.type(
      screen.getByLabelText(/Was können wir verbessern/i),
      'Test-Meldung für den Bugfilter',
    );
    await user.click(
      screen.getByRole('button', { name: /Feedback absenden/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByText('Test-Meldung für den Bugfilter'),
      ).toBeInTheDocument();
    });

    // Filter to Fehler only -> praise entry should disappear
    const filterGroup = screen.getByRole('group', { name: /Feedback filtern/i });
    const bugFilterBtn = Array.from(filterGroup.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Fehler',
    )!;
    await user.click(bugFilterBtn);

    await waitFor(() => {
      expect(screen.queryByText('Sieht super aus!')).not.toBeInTheDocument();
    });
    expect(
      screen.getByText('Test-Meldung für den Bugfilter'),
    ).toBeInTheDocument();
  });

  it('keeps feedback locally and returns meta cleanly in Local Mode without spurious unsyncedIds', async () => {
    const res = await submitFeedback({
      authorName: 'TestUser',
      category: 'suggestion',
      area: 'Live',
      message: 'Offline-sicher speichern',
    });
    expect(res.ok).toBe(true);
    expect(res.source).toBe('local');
    expect(res.entry?.authorName).toBe('TestUser');

    let capturedMeta: { source: string; unsyncedIds: string[] } | undefined;
    const unsub = subscribeFeedback((_entries, _source, meta) => {
      capturedMeta = meta;
    });
    unsub();

    expect(capturedMeta?.source).toBe('local');
    expect(capturedMeta?.unsyncedIds).toEqual([]);
  });

  it('renders the visual Dokumentation section, TOC, quick-jump chips, and screenshot lightbox', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => [],
      })),
    );

    render(
      <PwaInstallProvider>
        <LeagueDataProvider>
          <CaptainAuthProvider>
            <FeedbackPage />
          </CaptainAuthProvider>
        </LeagueDataProvider>
      </PwaInstallProvider>,
    );

    expect(
      await screen.findByRole('heading', { name: 'Dokumentation' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Als PDF speichern/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        name: 'Aufstellungs-Planer & BLV-NRW-Regelcheck',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Kapitän-Modus entsperren' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        name: 'Live-Spiele & Ergebnisse eintragen',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        name: 'Spielbericht als PDF, .ics & Teilen',
      }),
    ).toBeInTheDocument();

    const user = userEvent.setup();

    // 8 chapter quick-jump chips & 13 TOC items
    const quickNav = screen.getByRole('navigation', {
      name: /Ablauf auf einen Blick/i,
    });
    expect(quickNav.querySelectorAll('button')).toHaveLength(8);
    const tocNav = screen.getByRole('navigation', {
      name: /Inhaltsverzeichnis/i,
    });
    expect(tocNav.querySelectorAll('button')).toHaveLength(13);

    // Lightbox open & Escape close
    const zoomBtn = screen.getAllByRole('button', {
      name: /Bild vergrößern:/i,
    })[0]!;
    await user.click(zoomBtn);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Dokumentation ↓/i }));
  });
});
