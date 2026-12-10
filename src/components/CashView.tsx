import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  LockOpen,
  RotateCcw,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatXAF } from '../lib/money';
import type { CashSessionSummary, Workspace } from '../types/commerce';

interface Props {
  workspace: Workspace;
  branchId: string;
}

export const CashView: React.FC<Props> = ({ workspace, branchId }) => {
  const effectiveBranchId = branchId === 'all' ? workspace.branches[0]?.id || '' : branchId;
  const branchRegisters = workspace.registers.filter((r) => r.branchId === effectiveBranchId);

  const [sessions, setSessions] = useState<CashSessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Open session form
  const [showOpenForm, setShowOpenForm] = useState(false);
  const [registerId, setRegisterId] = useState(branchRegisters[0]?.id || workspace.registers[0]?.id || '');
  const [openingFloat, setOpeningFloat] = useState('25000');
  const [openingNote, setOpeningNote] = useState('');

  // Close session modal
  const [closingTarget, setClosingTarget] = useState<CashSessionSummary | null>(null);
  const [countedCash, setCountedCash] = useState('');
  const [closingNote, setClosingNote] = useState('');

  const loadSessions = async () => {
    setLoading(true);
    try {
      const res = await authFetch(`/api/businesses/${workspace.business.id}/cash-sessions`);
      if (res.ok) {
        const data = await res.json();
        setSessions(data.sessions || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSessions();
  }, [workspace.business.id]);

  const handleOpenSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await authFetch(`/api/businesses/${workspace.business.id}/cash-sessions/open`, {
        method: 'POST',
        body: JSON.stringify({
          branchId: effectiveBranchId,
          registerId: registerId || workspace.registers[0]?.id,
          openingFloat: Number(openingFloat) || 0,
          openingNote: openingNote || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Ouverture impossible.');
      setShowOpenForm(false);
      setOpeningNote('');
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const handleCloseSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closingTarget) return;
    setError(null);
    try {
      const res = await authFetch(
        `/api/businesses/${workspace.business.id}/cash-sessions/${closingTarget.session.id}/close`,
        {
          method: 'POST',
          body: JSON.stringify({
            countedCash: Number(countedCash) || 0,
            closingNote: closingNote.trim() || null,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Clôture impossible.');
      setClosingTarget(null);
      setCountedCash('');
      setClosingNote('');
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const handleReopen = async (sessionId: string) => {
    const reason = window.prompt('Motif de réouverture de la session (audit obligatoire) :');
    if (!reason || reason.trim().length < 3) return;
    setError(null);
    try {
      const res = await authFetch(
        `/api/businesses/${workspace.business.id}/cash-sessions/${sessionId}/reopen`,
        {
          method: 'POST',
          body: JSON.stringify({ reason }),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Réouverture impossible.');
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const liveVariancePreview =
    closingTarget && countedCash !== ''
      ? Math.round(Number(countedCash) || 0) - closingTarget.liveExpectedCash
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Caisse & Rapprochement espèces
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Solde théorique = fonds initial + encaissements espèces − sorties espèces (hors Mobile Money)
          </p>
        </div>

        {(workspace.permissions.canCloseOwnCashSession ||
          workspace.permissions.canCloseAnyCashSession) && (
          <button
            type="button"
            onClick={() => setShowOpenForm(true)}
            className="flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 cursor-pointer"
          >
            <LockOpen className="w-4 h-4" />
            Ouvrir une caisse
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Sessions Cards */}
      {loading && sessions.length === 0 ? (
        <div className="h-32 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : (
        <div className="space-y-4">
          {sessions.map((item) => {
            const isOpen = item.session.status === 'open' || item.session.status === 'reopened_for_review';
            const variance = Number(item.session.variance || 0);
            return (
              <div
                key={item.session.id}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-semibold text-slate-900">
                        {item.registerName}
                      </span>
                      <span className="text-xs text-slate-500">· {item.branchName}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span>Ouverte par {item.openedByName || 'Équipe'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{new Date(item.session.openedAt).toLocaleString('fr-FR')}</span>
                      <span aria-hidden="true">·</span>
                      {isOpen ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <LockOpen className="w-3.5 h-3.5" />
                          {item.session.status === 'reopened_for_review'
                            ? 'Rouverte pour révision'
                            : 'Ouverte'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                          <Lock className="w-3.5 h-3.5" />
                          Clôturée
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {isOpen && (
                      <button
                        type="button"
                        onClick={() => {
                          setClosingTarget(item);
                          setCountedCash(String(item.liveExpectedCash));
                        }}
                        className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                      >
                        Clôturer la caisse
                      </button>
                    )}
                    {!isOpen && workspace.permissions.canCloseAnyCashSession && (
                      <button
                        type="button"
                        onClick={() => handleReopen(item.session.id)}
                        className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Rouvrir pour révision
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 text-xs">
                  <div>
                    <div className="text-slate-500">Fonds initial</div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {formatXAF(item.session.openingFloat)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Entrées / Sorties espèces</div>
                    <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                      <span className="text-emerald-700">+{formatXAF(item.cashInflows)}</span>
                      {' / '}
                      <span className="text-red-700">−{formatXAF(item.cashOutflows)}</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Solde théorique</div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
                      {formatXAF(isOpen ? item.liveExpectedCash : item.session.expectedCash)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Compté & Écart</div>
                    {isOpen ? (
                      <div className="mt-0.5 text-slate-500">En attente de clôture</div>
                    ) : (
                      <div className="mt-0.5 font-mono text-sm font-bold tabular-nums">
                        {formatXAF(item.session.countedCash)}{' '}
                        <span
                          className={
                            variance === 0
                              ? 'text-emerald-700'
                              : variance < 0
                                ? 'text-red-700'
                                : 'text-amber-700'
                          }
                        >
                          ({variance > 0 ? `+${formatXAF(variance)}` : formatXAF(variance)})
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {item.session.closingNote && (
                  <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                    <strong>Motif clôture :</strong> {item.session.closingNote}
                  </div>
                )}
              </div>
            );
          })}
          {!loading && sessions.length === 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Aucune session de caisse ouverte ou clôturée pour le moment.
            </div>
          )}
        </div>
      )}

      {/* Open Session Modal */}
      {showOpenForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <form
            onSubmit={handleOpenSession}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-semibold text-slate-900">Ouvrir une session de caisse</h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Registre</label>
              <select
                value={registerId}
                onChange={(e) => setRegisterId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {workspace.registers.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Fonds de caisse initial (FCFA)
              </label>
              <input
                type="number"
                min="0"
                required
                inputMode="numeric"
                value={openingFloat}
                onChange={(e) => setOpeningFloat(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Note (facultatif)</label>
              <input
                type="text"
                value={openingNote}
                onChange={(e) => setOpeningNote(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowOpenForm(false)}
                className="flex-1 rounded-lg border border-slate-200 py-2 text-sm font-medium text-slate-700 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="flex-1 rounded-lg bg-teal-700 py-2 text-sm font-semibold text-white cursor-pointer"
              >
                Ouvrir
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Close Session Modal */}
      {closingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <form
            onSubmit={handleCloseSession}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Clôturer {closingTarget.registerName}
            </h3>

            <div className="rounded-lg bg-slate-50 p-3.5 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Fonds initial</span>
                <span className="font-mono tabular-nums">{formatXAF(closingTarget.session.openingFloat)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Encaissements espèces</span>
                <span className="font-mono text-emerald-700 tabular-nums">+{formatXAF(closingTarget.cashInflows)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Décaissements espèces</span>
                <span className="font-mono text-red-700 tabular-nums">−{formatXAF(closingTarget.cashOutflows)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1.5 font-bold text-slate-900 text-sm">
                <span>Solde théorique attendu</span>
                <span className="font-mono tabular-nums">{formatXAF(closingTarget.liveExpectedCash)}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Montant compté dans le tiroir (FCFA) *
              </label>
              <input
                type="number"
                min="0"
                required
                inputMode="numeric"
                value={countedCash}
                onChange={(e) => setCountedCash(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 font-mono text-base font-semibold"
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm">
              <span className="text-slate-600">Écart calculé</span>
              <span
                className={`font-mono font-bold tabular-nums flex items-center gap-1 ${
                  liveVariancePreview === 0
                    ? 'text-emerald-700'
                    : liveVariancePreview < 0
                      ? 'text-red-700'
                      : 'text-amber-700'
                }`}
              >
                {liveVariancePreview === 0 && <CheckCircle2 className="w-4 h-4" />}
                {liveVariancePreview > 0 ? `+${formatXAF(liveVariancePreview)}` : formatXAF(liveVariancePreview)}
              </span>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Motif d’écart {liveVariancePreview !== 0 ? '(obligatoire)' : '(facultatif)'}
              </label>
              <input
                type="text"
                required={liveVariancePreview !== 0}
                minLength={liveVariancePreview !== 0 ? 3 : undefined}
                value={closingNote}
                onChange={(e) => setClosingNote(e.target.value)}
                placeholder="Ex. Monnaie manquante, erreur rendu..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setClosingTarget(null)}
                className="flex-1 rounded-lg border border-slate-200 py-2.5 text-sm font-medium text-slate-700 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="flex-1 rounded-lg bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                Soumettre la clôture
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
