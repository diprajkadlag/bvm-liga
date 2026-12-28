import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, Send, ShieldCheck } from 'lucide-react';
import {
  DISCIPLINE_META,
  getDisciplineOrderForTie,
  type DisciplineCode,
  type DisciplineMatch,
  type GuestLineup,
  type Tie,
} from '../../types/domain';
import { submitGuestLineup } from '../../services/data/guestLineupService';

interface OpponentLineupPanelProps {
  tie: Tie;
  seasonId: string;
  guestToken: string;
  isValidToken: boolean;
  existingGuestLineup: GuestLineup | null;
  disciplines: DisciplineMatch[];
  onSubmitted: (next: GuestLineup) => void;
}

export function OpponentLineupPanel({
  tie,
  seasonId,
  guestToken,
  isValidToken,
  existingGuestLineup,
  disciplines,
  onSubmitted,
}: OpponentLineupPanelProps) {
  const oppKey = tie.isHome ? 'awayPlayers' : 'homePlayers';
  const disciplineOrder = useMemo(
    () => getDisciplineOrderForTie(disciplines),
    [disciplines],
  );

  const [submittedBy, setSubmittedBy] = useState(
    existingGuestLineup?.submittedBy ?? '',
  );
  const [lineup, setLineup] = useState<Partial<Record<DisciplineCode, string[]>>>(() => {
    const init: Partial<Record<DisciplineCode, string[]>> = {};
    for (const code of disciplineOrder) {
      const meta = DISCIPLINE_META[code];
      const fromGuest = existingGuestLineup?.lineup[code];
      const fromDisc = disciplines.find((d) => d.code === code)?.[oppKey];
      init[code] = Array.from(
        { length: meta.playerSlots },
        (_, i) => fromGuest?.[i] ?? fromDisc?.[i] ?? '',
      );
    }
    return init;
  });
  const dirtyRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Hydrate form inputs once async guest lineup or discipline data arrives
  useEffect(() => {
    if (dirtyRef.current) return;
    if (existingGuestLineup?.submittedBy) {
      setSubmittedBy(existingGuestLineup.submittedBy);
    }
    setLineup(() => {
      const next: Partial<Record<DisciplineCode, string[]>> = {};
      for (const code of disciplineOrder) {
        const meta = DISCIPLINE_META[code];
        const fromGuest = existingGuestLineup?.lineup[code];
        const fromDisc = disciplines.find((d) => d.code === code)?.[oppKey];
        next[code] = Array.from(
          { length: meta.playerSlots },
          (_, i) => fromGuest?.[i] ?? fromDisc?.[i] ?? '',
        );
      }
      return next;
    });
  }, [existingGuestLineup, disciplines, disciplineOrder, oppKey]);

  const reuseNames = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const code of disciplineOrder) {
      for (const raw of lineup[code] ?? []) {
        const n = raw.trim();
        if (!n || seen.has(n)) continue;
        seen.add(n);
        out.push(n);
      }
    }
    return out;
  }, [lineup, disciplineOrder]);

  if (!isValidToken) {
    return (
      <section className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100">
        <div className="flex items-start gap-2.5">
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400"
            aria-hidden="true"
          />
          <div>
            <h2 className="font-black">
              Dieser Gegner-Link ist nicht mehr aktiv
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-amber-800 dark:text-amber-200">
              Der Link wurde vom Gastgeber gesperrt oder ist ungültig. Unten
              können Sie weiterhin den Live-Spielstand verfolgen.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const updateSlot = (code: DisciplineCode, slotIdx: number, val: string) => {
    dirtyRef.current = true;
    setLineup((prev) => {
      const next = [...(prev[code] ?? [])];
      next[slotIdx] = val;
      return { ...prev, [code]: next };
    });
  };

  const applyReuseChip = (code: DisciplineCode, name: string) => {
    dirtyRef.current = true;
    setLineup((prev) => {
      const next = [...(prev[code] ?? [])];
      if (next.includes(name)) return prev;
      const emptyIdx = next.findIndex((s) => !s.trim());
      if (emptyIdx !== -1) next[emptyIdx] = name;
      else next[next.length - 1] = name;
      return { ...prev, [code]: next };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const hasAny = disciplineOrder.some((code) =>
      (lineup[code] ?? []).some((n) => n.trim().length > 0),
    );
    if (!hasAny) {
      setNotice({
        type: 'err',
        text: 'Bitte mindestens einen Spielernamen eintragen.',
      });
      return;
    }

    setSaving(true);
    const payload: GuestLineup = {
      tieId: tie.id,
      season: tie.season,
      guestToken,
      lineup: Object.fromEntries(
        disciplineOrder.map((code) => [
          code,
          (lineup[code] ?? []).map((s) => s.trim().slice(0, 60)),
        ]),
      ),
      ...(submittedBy.trim() ? { submittedBy: submittedBy.trim().slice(0, 60) } : {}),
      updatedAt: new Date().toISOString(),
    };

    const res = await submitGuestLineup(seasonId, payload);
    setSaving(false);

    if (!res.ok) {
      setNotice({
        type: 'err',
        text: res.error ?? 'Aufstellung konnte nicht gespeichert werden.',
      });
      return;
    }

    dirtyRef.current = false;
    onSubmitted(payload);
    setNotice({
      type: 'ok',
      text:
        res.source === 'live'
          ? 'Vielen Dank! Ihre Aufstellung ist jetzt live beim Gastgeber sichtbar.'
          : 'Vielen Dank! Ihre Aufstellung wurde gespeichert.',
    });
  };

  return (
    <section className="overflow-hidden rounded-2xl border-2 border-emerald-500/70 bg-white shadow-sm dark:border-emerald-700 dark:bg-[#111827]">
      <div className="bg-slate-950 px-5 py-4 text-white sm:px-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Nur Aufstellung · Spielstände trägt der Gastgeber ein
        </span>
        <h2 className="mt-2 text-lg font-black tracking-tight sm:text-xl">
          Gegner-Aufstellung · {tie.opponentName}
        </h2>
        <p className="mt-0.5 text-xs text-slate-300">
          Tragen Sie hier bequem Ihre Spielerinnen und Spieler für die{' '}
          {disciplineOrder.length} Disziplinen ein.
        </p>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-4 sm:p-6">
        <div>
          <label
            htmlFor="guest-submitted-by"
            className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300"
          >
            Ihr Name (optional, z. B. Mannschaftsführer)
          </label>
          <input
            id="guest-submitted-by"
            type="text"
            maxLength={60}
            value={submittedBy}
            onChange={(e) => {
              dirtyRef.current = true;
              setSubmittedBy(e.target.value);
            }}
            placeholder="z. B. Thomas Müller"
            className="h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-sm text-slate-950 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>

        <div className="space-y-3">
          {disciplineOrder.map((code) => {
            const meta = DISCIPLINE_META[code];
            const values = lineup[code] ?? [];
            return (
              <div
                key={code}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50"
              >
                <div className="mb-2 flex items-center gap-2">
                  <span className="rounded-md bg-slate-950 px-2 py-0.5 text-xs font-extrabold text-white dark:bg-slate-800">
                    {meta.shortLabel}
                  </span>
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    {meta.fullLabel}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {values.map((val, slotIdx) => (
                    <input
                      key={`${code}-${slotIdx}`}
                      type="text"
                      maxLength={60}
                      aria-label={`${meta.shortLabel} Gegner Spieler ${slotIdx + 1}`}
                      value={val}
                      onChange={(e) => updateSlot(code, slotIdx, e.target.value)}
                      placeholder={`Spieler/in ${slotIdx + 1}`}
                      className="h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-950 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  ))}
                </div>

                {reuseNames.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {reuseNames
                      .filter((n) => !values.includes(n))
                      .slice(0, 6)
                      .map((name) => (
                        <button
                          key={`${code}-${name}`}
                          type="button"
                          onClick={() => applyReuseChip(code, name)}
                          className="touch-manipulation min-h-[34px] rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          + {name}
                        </button>
                      ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="press-scale touch-manipulation flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-base font-black text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-60"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          <span>{saving ? 'Wird gesendet…' : 'Aufstellung absenden'}</span>
        </button>

        {notice && (
          <div
            role="status"
            className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
              notice.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300'
            }`}
          >
            {notice.type === 'ok' && (
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{notice.text}</span>
          </div>
        )}
      </form>
    </section>
  );
}
