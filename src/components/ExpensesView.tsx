import React, { useEffect, useState } from 'react';
import { PlusCircle, ReceiptText } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatXAF } from '../lib/money';
import {
  PAYMENT_METHOD_LABELS,
  type CashSessionSummary,
  type PaymentMethod,
  type Workspace,
} from '../types/commerce';

interface Props {
  workspace: Workspace;
  branchId: string;
}

export const ExpensesView: React.FC<Props> = ({ workspace, branchId }) => {
  const effectiveBranchId = branchId === 'all' ? workspace.branches[0]?.id || '' : branchId;
  const [categories, setCategories] = useState<Array<{ id: string; name: string; kind: string }>>([]);
  const [list, setList] = useState<
    Array<{
      expense: {
        id: string;
        expenseNo: string;
        title: string;
        amount: string;
        paymentMethod: string;
        expenseDate: string;
      };
      categoryName: string;
      kind: string;
      actorName: string | null;
    }>
  >([]);
  const [openSession, setOpenSession] = useState<CashSessionSummary | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    const [expRes, sessRes] = await Promise.all([
      authFetch(`/api/businesses/${workspace.business.id}/expenses`),
      authFetch(`/api/businesses/${workspace.business.id}/cash-sessions`),
    ]);
    if (expRes.ok) {
      const d = await expRes.json();
      setCategories(d.categories || []);
      setList(d.expenses || []);
      if (!categoryId && d.categories?.[0]?.id) setCategoryId(d.categories[0].id);
    }
    if (sessRes.ok) {
      const s = await sessRes.json();
      const open = (s.sessions || []).find(
        (x: CashSessionSummary) =>
          x.session.status === 'open' && x.session.branchId === effectiveBranchId,
      );
      setOpenSession(open || null);
    }
  };

  useEffect(() => {
    loadData();
  }, [workspace.business.id, effectiveBranchId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await authFetch(`/api/businesses/${workspace.business.id}/expenses`, {
        method: 'POST',
        body: JSON.stringify({
          branchId: effectiveBranchId,
          categoryId,
          cashSessionId: method === 'cash' ? openSession?.session.id ?? null : null,
          title,
          amount: Number(amount),
          paymentMethod: method,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Enregistrement impossible.');
      setShowModal(false);
      setTitle('');
      setAmount('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Dépenses & Retraits
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Toute dépense payée en espèces est automatiquement déduite du solde théorique de la caisse ouverte
          </p>
        </div>

        {workspace.permissions.canRecordExpense && (
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            Nouvelle dépense
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                <th className="px-4 py-3 text-left font-medium">N°</th>
                <th className="px-4 py-3 text-left font-medium">Date</th>
                <th className="px-4 py-3 text-left font-medium">Libellé</th>
                <th className="px-4 py-3 text-left font-medium">Catégorie</th>
                <th className="px-4 py-3 text-left font-medium">Mode</th>
                <th className="px-4 py-3 text-right font-medium">Montant</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map(({ expense, categoryName, kind }) => (
                <tr key={expense.id}>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">{expense.expenseNo}</td>
                  <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                    {new Date(expense.expenseDate).toLocaleString('fr-FR')}
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-slate-900">{expense.title}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {categoryName}
                    {kind === 'owner_withdrawal' ? ' (Retrait propriétaire)' : ''}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {PAYMENT_METHOD_LABELS[expense.paymentMethod] || expense.paymentMethod}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-bold text-red-700 tabular-nums">
                    −{formatXAF(expense.amount)}
                  </td>
                </tr>
              ))}
              {list.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                    Aucune dépense enregistrée.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <ReceiptText className="w-4 h-4 text-teal-700" />
              Enregistrer une dépense
            </h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Catégorie</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Libellé *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex. Facture ENEO, transport marchandises..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Montant (FCFA) *</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Moyen de paiement</label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="cash">Espèces</option>
                  <option value="mtn_momo">MTN MoMo</option>
                  <option value="orange_money">Orange Money</option>
                  <option value="bank_transfer">Virement</option>
                </select>
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="flex-1 rounded-lg border border-slate-200 py-2 text-sm font-medium text-slate-700 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="flex-1 rounded-lg bg-teal-700 py-2 text-sm font-semibold text-white cursor-pointer"
              >
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
