import React, { useEffect, useState } from 'react';
import { Lock, Settings, ShieldCheck, UserPlus } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { ROLE_LABELS, type BusinessRole, type Workspace } from '../types/commerce';

interface Props {
  workspace: Workspace;
  onRefreshWorkspace: () => Promise<void>;
}

export const TeamSettingsView: React.FC<Props> = ({ workspace, onRefreshWorkspace }) => {
  const [members, setMembers] = useState<
    Array<{
      membership: {
        id: string;
        role: BusinessRole;
        status: string;
        invitedEmail: string | null;
        invitedName: string | null;
        permissionOverrides: Record<string, unknown>;
      };
      user: { email: string; fullName: string | null } | null;
    }>
  >([]);
  const [audits, setAudits] = useState<
    Array<{
      log: { id: string; action: string; entityType: string; reason: string | null; createdAt: string };
      actorName: string | null;
      actorEmail: string | null;
    }>
  >([]);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<'manager' | 'cashier' | 'stock_manager' | 'accountant'>('cashier');
  const [maxDiscountPct, setMaxDiscountPct] = useState('5');
  const [maxCreditXaf, setMaxCreditXaf] = useState('50000');

  const [allowNegativeStock, setAllowNegativeStock] = useState(
    workspace.settings?.allowNegativeStock ?? false,
  );
  const [defaultDiscountLimit, setDefaultDiscountLimit] = useState(
    workspace.settings?.defaultDiscountLimit ?? '10',
  );
  const [receiptFooter, setReceiptFooter] = useState(
    workspace.settings?.receiptFooter ?? '',
  );
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadTeam = async () => {
    try {
      const res = await authFetch(`/api/businesses/${workspace.business.id}/team`);
      if (res.ok) {
        const d = await res.json();
        setMembers(d.members || []);
        setAudits(d.audits || []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    loadTeam();
  }, [workspace.business.id]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMsg(null);
    try {
      const res = await authFetch(`/api/businesses/${workspace.business.id}/team/invite`, {
        method: 'POST',
        body: JSON.stringify({
          email: inviteEmail,
          fullName: inviteName || undefined,
          role: inviteRole,
          permissionOverrides: {
            maxDiscountPct: Number(maxDiscountPct) || 5,
            maxCreditXaf: Number(maxCreditXaf) || 0,
          },
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Invitation impossible.');
      setInviteEmail('');
      setInviteName('');
      setMsg('Invitation enregistrée. L’accès s’activera dès la connexion Google de l’employé.');
      await loadTeam();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const handleToggleSuspend = async (membershipId: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'suspended' ? 'active' : 'suspended';
    await authFetch(`/api/businesses/${workspace.business.id}/team/${membershipId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    await loadTeam();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMsg(null);
    try {
      const res = await authFetch(`/api/businesses/${workspace.business.id}/settings`, {
        method: 'PATCH',
        body: JSON.stringify({
          allowNegativeStock,
          defaultDiscountLimit: Number(defaultDiscountLimit),
          receiptFooter,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Enregistrement impossible.');
      setMsg('Paramètres de l’entreprise mis à jour.');
      await onRefreshWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Équipe, Journal d’audit & Paramètres
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Contrôle d’accès RBAC évalué côté serveur à chaque opération sensible
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
          {error}
        </div>
      )}
      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Team Members & Invite */}
        <div className="lg:col-span-7 space-y-6">
          {workspace.permissions.canManageTeam && (
            <form
              onSubmit={handleInvite}
              className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
            >
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-teal-700" />
                Inviter un employé
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    E-mail Google de l’employé *
                  </label>
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="caissier@exemple.com"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Nom complet</label>
                  <input
                    type="text"
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Rôle</label>
                  <select
                    value={inviteRole}
                    onChange={(e) =>
                      setInviteRole(
                        e.target.value as 'manager' | 'cashier' | 'stock_manager' | 'accountant',
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="cashier">Caissier</option>
                    <option value="manager">Gérant</option>
                    <option value="stock_manager">Magasinier</option>
                    <option value="accountant">Comptable</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Plafond remise (%)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={maxDiscountPct}
                      onChange={(e) => setMaxDiscountPct(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Plafond crédit (XAF)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={maxCreditXaf}
                      onChange={(e) => setMaxCreditXaf(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-sm"
                    />
                  </div>
                </div>
              </div>
              <button
                type="submit"
                className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 cursor-pointer"
              >
                Envoyer l’invitation
              </button>
            </form>
          )}

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 font-semibold text-sm text-slate-900">
              Membres du commerce ({members.length})
            </div>
            <div className="divide-y divide-slate-100">
              {members.map(({ membership, user }) => (
                <div key={membership.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-slate-900">
                      {user?.fullName || membership.invitedName || membership.invitedEmail}
                    </div>
                    <div className="text-xs text-slate-500">
                      {user?.email || membership.invitedEmail} ·{' '}
                      <span className="font-medium text-slate-700">
                        {ROLE_LABELS[membership.role]}
                      </span>{' '}
                      · {membership.status === 'active' ? 'Actif' : membership.status}
                    </div>
                  </div>
                  {membership.role !== 'owner' && workspace.permissions.canManageTeam && (
                    <button
                      type="button"
                      onClick={() => handleToggleSuspend(membership.id, membership.status)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      {membership.status === 'suspended' ? 'Réactiver' : 'Suspendre'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Business Settings & Privacy Notice */}
        <div className="lg:col-span-5 space-y-6">
          {workspace.permissions.canConfigureBusiness && (
            <form
              onSubmit={handleSaveSettings}
              className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
            >
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Settings className="w-4 h-4 text-teal-700" />
                Règles de gestion
              </h2>
              <label className="flex items-start gap-3 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowNegativeStock}
                  onChange={(e) => setAllowNegativeStock(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-teal-700"
                />
                <span>
                  <strong>Autoriser le stock négatif</strong> (déconseillé au MVP — par défaut les ventes au-delà du stock disponible sont bloquées côté serveur)
                </span>
              </label>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Plafond remise par défaut (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={defaultDiscountLimit}
                  onChange={(e) => setDefaultDiscountLimit(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Pied de page du ticket de caisse
                </label>
                <input
                  type="text"
                  value={receiptFooter}
                  onChange={(e) => setReceiptFooter(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                Enregistrer les règles
              </button>
            </form>
          )}

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2 text-xs text-slate-600">
            <div className="font-semibold text-slate-900 flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-teal-700" />
              Conformité Cameroun (Loi n° 2024/017 & OHADA)
            </div>
            <p>
              Les données collectées (clients, fournisseurs, employés) sont limitées aux besoins opérationnels du commerce conformément à la loi camerounaise n° 2024/017 du 23 décembre 2024.
            </p>
            <p>
              Les indicateurs financiers affichés sont des outils d’aide à la gestion estimatifs et ne remplacent pas une comptabilité certifiée OHADA ni une facturation fiscale normalisée.
            </p>
          </div>
        </div>
      </div>

      {/* Audit Log */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2 font-semibold text-sm text-slate-900">
          <ShieldCheck className="w-4 h-4 text-teal-700" />
          Journal d’audit immuable (50 dernières opérations sensibles)
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-4 py-2.5 text-left font-medium">Horodatage</th>
                <th className="px-4 py-2.5 text-left font-medium">Acteur</th>
                <th className="px-4 py-2.5 text-left font-medium">Action</th>
                <th className="px-4 py-2.5 text-left font-medium">Cible</th>
                <th className="px-4 py-2.5 text-left font-medium">Motif</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {audits.map(({ log, actorName, actorEmail }) => (
                <tr key={log.id}>
                  <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString('fr-FR')}
                  </td>
                  <td className="px-4 py-2.5 text-slate-900">
                    {actorName || actorEmail || 'Système'}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-800">{log.action}</td>
                  <td className="px-4 py-2.5 text-slate-600">{log.entityType}</td>
                  <td className="px-4 py-2.5 text-slate-600">{log.reason || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
