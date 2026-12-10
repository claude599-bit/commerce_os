import React, { useEffect, useState } from 'react';
import { Check, Share2, UserPlus, Users, Wallet } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatXAF } from '../lib/money';
import type {
  CashSessionSummary,
  CustomerRecord,
  PaymentMethod,
  SupplierRecord,
  Workspace,
} from '../types/commerce';

interface Props {
  workspace: Workspace;
  branchId: string;
}

export const ThirdPartiesView: React.FC<Props> = ({ workspace, branchId }) => {
  const effectiveBranchId = branchId === 'all' ? workspace.branches[0]?.id || '' : branchId;
  const [tab, setTab] = useState<'customers' | 'suppliers'>('customers');
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [openSession, setOpenSession] = useState<CashSessionSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Payment modal
  const [collectTarget, setCollectTarget] = useState<CustomerRecord | null>(null);
  const [paySupplierTarget, setPaySupplierTarget] = useState<SupplierRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('cash');
  const [payRef, setPayRef] = useState('');
  const [payNote, setPayNote] = useState('');

  // Create customer / supplier modals
  const [showNew, setShowNew] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newLimit, setNewLimit] = useState('50000');

  const loadData = async () => {
    try {
      const [custRes, suppRes, sessRes] = await Promise.all([
        authFetch(`/api/businesses/${workspace.business.id}/customers`),
        authFetch(`/api/businesses/${workspace.business.id}/suppliers`),
        authFetch(`/api/businesses/${workspace.business.id}/cash-sessions`),
      ]);
      if (custRes.ok) {
        const c = await custRes.json();
        setCustomers(c.customers || []);
      }
      if (suppRes.ok) {
        const s = await suppRes.json();
        setSuppliers(s.suppliers || []);
      }
      if (sessRes.ok) {
        const cs = await sessRes.json();
        const open = (cs.sessions || []).find(
          (x: CashSessionSummary) =>
            x.session.status === 'open' && x.session.branchId === effectiveBranchId,
        );
        setOpenSession(open || null);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    loadData();
  }, [workspace.business.id, effectiveBranchId]);

  const handleCreateParty = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const endpoint =
        tab === 'customers'
          ? `/api/businesses/${workspace.business.id}/customers`
          : `/api/businesses/${workspace.business.id}/suppliers`;
      const body =
        tab === 'customers'
          ? { fullName: newName, phone: newPhone || null, creditLimit: Number(newLimit) || null }
          : { name: newName, phone: newPhone || null };
      const res = await authFetch(endpoint, { method: 'POST', body: JSON.stringify(body) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Création impossible.');
      setShowNew(false);
      setNewName('');
      setNewPhone('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const handleCollectCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectTarget) return;
    setError(null);
    try {
      const res = await authFetch(
        `/api/businesses/${workspace.business.id}/payments/customer`,
        {
          method: 'POST',
          body: JSON.stringify({
            branchId: effectiveBranchId,
            customerId: collectTarget.id,
            method: payMethod,
            amount: Number(payAmount),
            cashSessionId: payMethod === 'cash' ? openSession?.session.id ?? null : null,
            externalReference: payRef || null,
            note: payNote || null,
            idempotencyKey: crypto.randomUUID(),
          }),
        },
      );
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Encaissement impossible.');
      setCollectTarget(null);
      setPayAmount('');
      setPayRef('');
      setPayNote('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const handlePaySupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paySupplierTarget) return;
    setError(null);
    try {
      const res = await authFetch(
        `/api/businesses/${workspace.business.id}/payments/supplier`,
        {
          method: 'POST',
          body: JSON.stringify({
            branchId: effectiveBranchId,
            supplierId: paySupplierTarget.id,
            method: payMethod,
            amount: Number(payAmount),
            cashSessionId: payMethod === 'cash' ? openSession?.session.id ?? null : null,
            externalReference: payRef || null,
            note: payNote || null,
            idempotencyKey: crypto.randomUUID(),
          }),
        },
      );
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Règlement impossible.');
      setPaySupplierTarget(null);
      setPayAmount('');
      setPayRef('');
      setPayNote('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const shareStatement = async (c: CustomerRecord) => {
    const text = `Relevé client — ${workspace.business.name}\nClient : ${c.fullName}\nSolde dû à ce jour : ${formatXAF(c.balanceDue)}\nMerci pour votre confiance.`;
    await navigator.clipboard.writeText(text);
    setCopiedId(c.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Clients & Fournisseurs
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Le recouvrement d’une dette client réduit la créance sans augmenter le chiffre d’affaires du jour
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNew(true)}
          className="flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          {tab === 'customers' ? 'Nouveau client' : 'Nouveau fournisseur'}
        </button>
      </div>

      <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit">
        <button
          type="button"
          onClick={() => setTab('customers')}
          className={`px-4 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
            tab === 'customers' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Clients & Créances ({customers.length})
        </button>
        {workspace.permissions.role !== 'cashier' && (
          <button
            type="button"
            onClick={() => setTab('suppliers')}
            className={`px-4 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
              tab === 'suppliers' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Fournisseurs & Dettes ({suppliers.length})
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
          {error}
        </div>
      )}

      {tab === 'customers' ? (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                  <th className="px-4 py-3 text-left font-medium">Client</th>
                  <th className="px-4 py-3 text-left font-medium">Téléphone</th>
                  <th className="px-4 py-3 text-right font-medium">Plafond Crédit</th>
                  <th className="px-4 py-3 text-right font-medium">Créance Due</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{c.fullName}</div>
                      <div className="text-xs text-slate-500 font-mono">{c.customerCode || '—'}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{c.phone || '—'}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {c.creditLimit ? formatXAF(c.creditLimit) : 'Illimité'}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono text-xs font-bold tabular-nums ${
                        c.balanceDue > 0 ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatXAF(c.balanceDue)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                      {c.balanceDue > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setCollectTarget(c);
                            setPayAmount(String(c.balanceDue));
                          }}
                          className="inline-flex items-center gap-1 rounded-md bg-teal-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 cursor-pointer"
                        >
                          <Wallet className="w-3.5 h-3.5" />
                          Encaisser dette
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => shareStatement(c)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:underline cursor-pointer"
                      >
                        {copiedId === c.id ? (
                          <Check className="w-3.5 h-3.5 text-teal-700" />
                        ) : (
                          <Share2 className="w-3.5 h-3.5" />
                        )}
                        {copiedId === c.id ? 'Copié' : 'Relevé'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                  <th className="px-4 py-3 text-left font-medium">Fournisseur</th>
                  <th className="px-4 py-3 text-left font-medium">Contact / Tél.</th>
                  <th className="px-4 py-3 text-right font-medium">Dette Restante</th>
                  <th className="px-4 py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {suppliers.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{s.name}</div>
                      <div className="text-xs text-slate-500 font-mono">{s.supplierCode || '—'}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {s.contactName ? `${s.contactName} · ` : ''}
                      {s.phone || '—'}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono text-xs font-bold tabular-nums ${
                        s.balanceOwed > 0 ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatXAF(s.balanceOwed)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {s.balanceOwed > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPaySupplierTarget(s);
                            setPayAmount(String(s.balanceOwed));
                          }}
                          className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                        >
                          Régler dette
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Collect Customer Debt OR Pay Supplier Modal */}
      {(collectTarget || paySupplierTarget) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <form
            onSubmit={collectTarget ? handleCollectCustomer : handlePaySupplier}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-semibold text-slate-900">
              {collectTarget
                ? `Encaisser règlement — ${collectTarget.fullName}`
                : `Régler fournisseur — ${paySupplierTarget?.name}`}
            </h3>
            <div className="text-xs text-slate-600">
              Solde actuel :{' '}
              <strong className="font-mono">
                {formatXAF(collectTarget ? collectTarget.balanceDue : paySupplierTarget?.balanceOwed)}
              </strong>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Montant (FCFA) *</label>
              <input
                type="number"
                min="1"
                required
                inputMode="numeric"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Moyen de paiement</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="cash">Espèces (caisse ouverte requise)</option>
                <option value="mtn_momo">MTN MoMo</option>
                <option value="orange_money">Orange Money</option>
                <option value="bank_transfer">Virement bancaire</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Référence / Note</label>
              <input
                type="text"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="N° transaction MoMo ou commentaire"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setCollectTarget(null);
                  setPaySupplierTarget(null);
                }}
                className="flex-1 rounded-lg border border-slate-200 py-2 text-sm font-medium text-slate-700 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="flex-1 rounded-lg bg-teal-700 py-2 text-sm font-semibold text-white cursor-pointer"
              >
                Confirmer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* New Customer / Supplier Modal */}
      {showNew && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <form
            onSubmit={handleCreateParty}
            className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-teal-700" />
              {tab === 'customers' ? 'Nouveau client' : 'Nouveau fournisseur'}
            </h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nom complet *</label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Téléphone</label>
              <input
                type="text"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            {tab === 'customers' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Plafond crédit (FCFA)</label>
                <input
                  type="number"
                  min="0"
                  value={newLimit}
                  onChange={(e) => setNewLimit(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
            )}
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNew(false)}
                className="flex-1 rounded-lg border border-slate-200 py-2 text-sm font-medium text-slate-700 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="flex-1 rounded-lg bg-teal-700 py-2 text-sm font-semibold text-white cursor-pointer"
              >
                Créer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
