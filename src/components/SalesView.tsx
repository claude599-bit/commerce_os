import React, { useEffect, useState } from 'react';
import { AlertTriangle, Ban, CheckCircle2, Clock, Receipt, RefreshCw } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatXAF } from '../lib/money';
import { localDb, type OfflineSyncQueueItem } from '../offline/db';
import type { Workspace } from '../types/commerce';
import { TicketModal, type TicketSaleData } from './TicketModal';

interface Props {
  workspace: Workspace;
  onSyncNow: () => Promise<void>;
}

interface SaleRow {
  sale: {
    id: string;
    saleNo: string;
    saleDate: string;
    status: string;
    grandTotal: string;
    paidTotal: string;
    balanceDue: string;
    voidReason: string | null;
  };
  customerName: string | null;
  cashierName: string | null;
}

export const SalesView: React.FC<Props> = ({ workspace, onSyncNow }) => {
  const [salesList, setSalesList] = useState<SaleRow[]>([]);
  const [offlineItems, setOfflineItems] = useState<OfflineSyncQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTicket, setSelectedTicket] = useState<TicketSaleData | null>(null);
  const [voidTarget, setVoidTarget] = useState<SaleRow | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadSales = async () => {
    setLoading(true);
    try {
      const localQueue = await localDb.syncQueue
        .where('businessId')
        .equals(workspace.business.id)
        .filter((i) => i.status !== 'posted')
        .toArray();
      setOfflineItems(localQueue);

      const res = await authFetch(`/api/businesses/${workspace.business.id}/sales`);
      if (res.ok) {
        const data = await res.json();
        setSalesList(data.sales || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSales();
  }, [workspace.business.id]);

  const openTicket = async (saleId: string, customerName: string | null) => {
    const res = await authFetch(`/api/businesses/${workspace.business.id}/sales/${saleId}`);
    if (!res.ok) return;
    const data = await res.json();
    setSelectedTicket({
      saleNo: data.sale.saleNo,
      saleDate: data.sale.saleDate,
      status: data.sale.status,
      subtotal: data.sale.subtotal,
      discountTotal: data.sale.discountTotal,
      grandTotal: data.sale.grandTotal,
      paidTotal: data.sale.paidTotal,
      balanceDue: data.sale.balanceDue,
      voidReason: data.sale.voidReason,
      customerName: data.customer?.fullName || customerName,
      items: data.items,
      payments: data.payments,
    });
  };

  const handleVoidSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget) return;
    setError(null);
    try {
      const res = await authFetch(
        `/api/businesses/${workspace.business.id}/sales/${voidTarget.sale.id}/void`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: voidReason }),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Annulation impossible.');
      setVoidTarget(null);
      setVoidReason('');
      await loadSales();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const removeOfflineItem = async (id?: number) => {
    if (id === undefined) return;
    await localDb.syncQueue.delete(id);
    await loadSales();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Ventes & Tickets</h1>
          <p className="text-xs text-slate-500 mt-1">
            Historique immuable des ventes validées, annulées et file locale hors ligne
          </p>
        </div>
        <button
          type="button"
          onClick={loadSales}
          className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualiser
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Offline Pending / Conflicts Queue */}
      {offlineItems.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
              <Clock className="w-4 h-4" />
              Opérations hors ligne en attente ou en conflit ({offlineItems.length})
            </div>
            <button
              type="button"
              onClick={async () => {
                await onSyncNow();
                await loadSales();
              }}
              className="rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800 cursor-pointer"
            >
              Synchroniser maintenant
            </button>
          </div>
          <div className="divide-y divide-amber-200/70">
            {offlineItems.map((item) => (
              <div
                key={item.clientEventId}
                className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-slate-900">
                    {item.status === 'queued'
                      ? 'En attente de synchronisation'
                      : item.status === 'conflict'
                        ? 'Conflit détecté par le serveur'
                        : 'Rejeté'}
                    {' · '}
                    <span className="font-mono">{formatXAF(item.estimatedTotal)}</span>
                  </div>
                  <div className="text-slate-600 mt-0.5">
                    {new Date(item.occurredAtClient).toLocaleString('fr-FR')}
                    {item.message ? ` · ${item.message}` : ''}
                  </div>
                </div>
                {(item.status === 'conflict' || item.status === 'rejected') && (
                  <button
                    type="button"
                    onClick={() => removeOfflineItem(item.id)}
                    className="rounded-md border border-red-300 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    Annuler ce brouillon local
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Server Sales Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                <th className="px-4 py-3 text-left font-medium">N° Ticket</th>
                <th className="px-4 py-3 text-left font-medium">Date</th>
                <th className="px-4 py-3 text-left font-medium">Client</th>
                <th className="px-4 py-3 text-left font-medium">Statut</th>
                <th className="px-4 py-3 text-right font-medium">Total Net</th>
                <th className="px-4 py-3 text-right font-medium">Payé</th>
                <th className="px-4 py-3 text-right font-medium">Reste Dû</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {salesList.map((row) => (
                <tr key={row.sale.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                    {row.sale.saleNo}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                    {new Date(row.sale.saleDate).toLocaleString('fr-FR')}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-800">
                    {row.customerName || 'Comptant'}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {row.sale.status === 'posted' ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Validée
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                        <Ban className="w-3.5 h-3.5" />
                        Annulée
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                    {formatXAF(row.sale.grandTotal)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-emerald-700 tabular-nums">
                    {formatXAF(row.sale.paidTotal)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-amber-700 tabular-nums">
                    {Number(row.sale.balanceDue) > 0 ? formatXAF(row.sale.balanceDue) : '—'}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                    <button
                      type="button"
                      onClick={() => openTicket(row.sale.id, row.customerName)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline cursor-pointer"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      Ticket
                    </button>
                    {row.sale.status === 'posted' && workspace.permissions.canVoidSale && (
                      <button
                        type="button"
                        onClick={() => setVoidTarget(row)}
                        className="text-xs font-medium text-red-700 hover:underline cursor-pointer"
                      >
                        Annuler
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!loading && salesList.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500">
                    Aucune vente enregistrée pour le moment.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Void Sale Modal */}
      {voidTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <form
            onSubmit={handleVoidSale}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center gap-2 text-red-700">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="text-base font-semibold">
                Annuler la vente {voidTarget.sale.saleNo}
              </h3>
            </div>
            <p className="text-xs text-slate-600">
              L’annulation génère un mouvement inverse de stock et de caisse/créance sans effacer le document d’origine.
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Motif d’annulation obligatoire *
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Ex. Erreur de saisie quantité, retour client..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="flex-1 rounded-lg border border-slate-200 py-2 text-sm font-medium text-slate-700 cursor-pointer"
              >
                Fermer
              </button>
              <button
                type="submit"
                className="flex-1 rounded-lg bg-red-700 py-2 text-sm font-semibold text-white hover:bg-red-800 cursor-pointer"
              >
                Confirmer l’annulation
              </button>
            </div>
          </form>
        </div>
      )}

      {selectedTicket && (
        <TicketModal
          businessName={workspace.business.name}
          branchName={workspace.branches[0]?.name || 'Boutique'}
          phone={workspace.business.phone}
          address={workspace.business.address}
          receiptFooter={workspace.settings?.receiptFooter}
          ticket={selectedTicket}
          onClose={() => setSelectedTicket(null)}
        />
      )}
    </div>
  );
};
