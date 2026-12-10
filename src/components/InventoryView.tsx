import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowDownLeft,
  ArrowUpRight,
  PackagePlus,
  Plus,
  Search,
  SlidersHorizontal,
  Truck,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatQty, formatXAF } from '../lib/money';
import type {
  CashSessionSummary,
  CatalogProduct,
  StockBalance,
  SupplierRecord,
  Workspace,
} from '../types/commerce';

interface Props {
  workspace: Workspace;
  branchId: string;
}

type SubTab = 'catalog' | 'receive' | 'adjust' | 'movements';

export const InventoryView: React.FC<Props> = ({ workspace, branchId }) => {
  const effectiveBranchId = branchId === 'all' ? workspace.branches[0]?.id || '' : branchId;
  const [subTab, setSubTab] = useState<SubTab>('catalog');

  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [balances, setBalances] = useState<StockBalance[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [openSession, setOpenSession] = useState<CashSessionSummary | null>(null);
  const [movements, setMovements] = useState<
    Array<{
      movement: {
        id: string;
        movementType: string;
        qtyDelta: string;
        unitCost: string;
        referenceType: string;
        reason: string | null;
        occurredAt: string;
      };
      productName: string;
      baseUnit: string;
      actorName: string | null;
    }>
  >([]);

  const [search, setSearch] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Create Product modal
  const [showNewProd, setShowNewProd] = useState(false);
  const [pName, setPName] = useState('');
  const [pSku, setPSku] = useState('');
  const [pBarcode, setPBarcode] = useState('');
  const [pCatId, setPCatId] = useState('');
  const [pUnit, setPUnit] = useState('unité');
  const [pPrice, setPPrice] = useState('');
  const [pCost, setPCost] = useState('');
  const [pMinStock, setPMinStock] = useState('5');
  const [pInitQty, setPInitQty] = useState('0');

  // Receive Purchase state
  const [recSupplierId, setRecSupplierId] = useState('');
  const [recInvoiceNo, setRecInvoiceNo] = useState('');
  const [recExtraCosts, setRecExtraCosts] = useState('0');
  const [recLines, setRecLines] = useState<
    Array<{ productId: string; quantityReceived: string; unitCost: string }>
  >([]);
  const [recPayAmount, setRecPayAmount] = useState('');
  const [recPayMethod, setRecPayMethod] = useState<'cash' | 'mtn_momo' | 'orange_money' | 'bank_transfer'>('mtn_momo');

  // Adjust Stock state
  const [adjProductId, setAdjProductId] = useState('');
  const [adjType, setAdjType] = useState<'adjustment_in' | 'adjustment_out' | 'opening'>('adjustment_out');
  const [adjQty, setAdjQty] = useState('1');
  const [adjReason, setAdjReason] = useState('');

  const loadAll = async () => {
    try {
      const [catRes, suppRes, movRes, sessRes] = await Promise.all([
        authFetch(`/api/businesses/${workspace.business.id}/catalog?branchId=${effectiveBranchId}`),
        authFetch(`/api/businesses/${workspace.business.id}/suppliers`),
        authFetch(`/api/businesses/${workspace.business.id}/stock-movements`),
        authFetch(`/api/businesses/${workspace.business.id}/cash-sessions`),
      ]);
      if (catRes.ok) {
        const d = await catRes.json();
        setCategories(d.categories || []);
        setProducts(d.products || []);
        setBalances(d.balances || []);
        if (!adjProductId && d.products?.[0]?.id) {
          setAdjProductId(d.products[0].id);
        }
        if (recLines.length === 0 && d.products?.[0]?.id) {
          setRecLines([
            {
              productId: d.products[0].id,
              quantityReceived: '10',
              unitCost: String(Number(d.products[0].purchaseCost) || 0),
            },
          ]);
        }
      }
      if (suppRes.ok) {
        const s = await suppRes.json();
        setSuppliers(s.suppliers || []);
      }
      if (movRes.ok) {
        const m = await movRes.json();
        setMovements(m.movements || []);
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
    loadAll();
  }, [workspace.business.id, effectiveBranchId]);

  const balMap = new Map<string, StockBalance>(balances.map((b) => [b.productId, b]));
  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  const filteredProducts = products.filter((p) => {
    const q = search.trim().toLowerCase();
    if (q && !p.name.toLowerCase().includes(q) && !(p.sku || '').toLowerCase().includes(q)) {
      return false;
    }
    if (lowOnly) {
      const bal = Number(balMap.get(p.id)?.qtyOnHand ?? 0);
      return p.isActive && bal <= Number(p.minStockQty);
    }
    return true;
  });

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await authFetch(`/api/businesses/${workspace.business.id}/products`, {
        method: 'POST',
        body: JSON.stringify({
          name: pName,
          sku: pSku || null,
          barcode: pBarcode || null,
          categoryId: pCatId || null,
          baseUnit: pUnit,
          salePrice: Number(pPrice),
          purchaseCost: Number(pCost) || 0,
          minStockQty: Number(pMinStock) || 0,
          initialStockQty: Number(pInitQty) || 0,
          branchId: effectiveBranchId,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Création impossible.');
      setShowNewProd(false);
      setPName('');
      setPSku('');
      setPBarcode('');
      setPPrice('');
      setPCost('');
      setPInitQty('0');
      setSuccessMsg(`Produit « ${d.name} » ajouté au catalogue.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const handleToggleArchive = async (p: CatalogProduct) => {
    setError(null);
    const res = await authFetch(`/api/businesses/${workspace.business.id}/products/${p.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !p.isActive }),
    });
    if (res.ok) {
      await loadAll();
    }
  };

  const handleReceivePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    try {
      const payAmt = Number(recPayAmount) || 0;
      const res = await authFetch(`/api/businesses/${workspace.business.id}/purchases`, {
        method: 'POST',
        body: JSON.stringify({
          branchId: effectiveBranchId,
          supplierId: recSupplierId || null,
          supplierInvoiceNo: recInvoiceNo || null,
          extraCosts: Number(recExtraCosts) || 0,
          discountTotal: 0,
          idempotencyKey: crypto.randomUUID(),
          lines: recLines.map((l) => ({
            productId: l.productId,
            quantityReceived: Number(l.quantityReceived),
            unitCost: Number(l.unitCost),
            discountAmount: 0,
          })),
          payment:
            payAmt > 0
              ? {
                  method: recPayMethod,
                  amount: payAmt,
                  cashSessionId: recPayMethod === 'cash' ? openSession?.session.id ?? null : null,
                }
              : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Réception impossible.');
      setSuccessMsg(
        `Achat ${data.purchase.purchaseNo} réceptionné · Stock et CMP mis à jour.`,
      );
      setRecInvoiceNo('');
      setRecExtraCosts('0');
      setRecPayAmount('');
      await loadAll();
      setSubTab('catalog');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await authFetch(`/api/businesses/${workspace.business.id}/stock/adjust`, {
        method: 'POST',
        body: JSON.stringify({
          branchId: effectiveBranchId,
          productId: adjProductId,
          movementType: adjType,
          quantity: Number(adjQty),
          reason: adjReason,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Ajustement impossible.');
      setSuccessMsg('Ajustement de stock enregistré et audité.');
      setAdjReason('');
      await loadAll();
      setSubTab('movements');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const recTotalPreview =
    recLines.reduce(
      (s, l) => s + (Number(l.quantityReceived) || 0) * (Number(l.unitCost) || 0),
      0,
    ) + (Number(recExtraCosts) || 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Catalogue, Stock & Achats
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Valorisation au Coût Moyen Pondéré (CMP) et journal immuable des mouvements
          </p>
        </div>

        <div className="flex items-center gap-2">
          {workspace.permissions.canManageCatalog && (
            <button
              type="button"
              onClick={() => setShowNewProd(true)}
              className="flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 cursor-pointer"
            >
              <PackagePlus className="w-4 h-4" />
              Nouveau produit
            </button>
          )}
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit overflow-x-auto max-w-full">
        {(
          [
            ['catalog', 'Catalogue & Niveaux'],
            ...(workspace.permissions.canReceivePurchase
              ? [['receive', 'Réception d’achat']]
              : []),
            ...(workspace.permissions.canAdjustStock
              ? [['adjust', 'Ajustement / Inventaire']]
              : []),
            ['movements', 'Mouvements'],
          ] as Array<[SubTab, string]>
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setSubTab(k)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
              subTab === k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          {successMsg}
        </div>
      )}

      {/* TAB 1: CATALOGUE */}
      {subTab === 'catalog' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filtrer par nom ou SKU..."
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={lowOnly}
                onChange={(e) => setLowOnly(e.target.checked)}
                className="rounded border-slate-300 text-teal-700"
              />
              Alertes stock bas uniquement
            </label>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                    <th className="px-4 py-3 text-left font-medium">Produit</th>
                    <th className="px-4 py-3 text-left font-medium">Catégorie</th>
                    <th className="px-4 py-3 text-right font-medium">Prix Vente</th>
                    <th className="px-4 py-3 text-right font-medium">CMP Actuel</th>
                    <th className="px-4 py-3 text-right font-medium">Stock Dispo</th>
                    <th className="px-4 py-3 text-right font-medium">Seuil Min</th>
                    <th className="px-4 py-3 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProducts.map((p) => {
                    const bal = balMap.get(p.id);
                    const qty = Number(bal?.qtyOnHand ?? 0);
                    const cmp = Number(bal?.avgUnitCost ?? p.purchaseCost);
                    const isLow = p.isActive && qty <= Number(p.minStockQty);
                    return (
                      <tr key={p.id} className={!p.isActive ? 'opacity-50 bg-slate-50' : ''}>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{p.name}</div>
                          <div className="text-xs text-slate-500 font-mono">
                            {p.sku || '—'} · {p.baseUnit}
                            {!p.isActive ? ' · Archivé' : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {p.categoryId ? catMap.get(p.categoryId) || '—' : 'Général'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {formatXAF(p.salePrice)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                          {formatXAF(cmp)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-mono text-xs font-bold tabular-nums ${
                            isLow ? 'text-red-700' : 'text-slate-900'
                          }`}
                        >
                          {formatQty(qty)} {p.baseUnit}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-slate-500 tabular-nums">
                          {formatQty(p.minStockQty)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {workspace.permissions.canManageCatalog && (
                            <button
                              type="button"
                              onClick={() => handleToggleArchive(p)}
                              className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                            >
                              <Archive className="w-3.5 h-3.5" />
                              {p.isActive ? 'Archiver' : 'Réactiver'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: RECEIVE PURCHASE */}
      {subTab === 'receive' && (
        <form
          onSubmit={handleReceivePurchase}
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 max-w-3xl"
        >
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Truck className="w-5 h-5 text-teal-700" />
            Réceptionner un achat fournisseur
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Fournisseur</label>
              <select
                value={recSupplierId}
                onChange={(e) => setRecSupplierId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Fournisseur comptant (sans fiche)</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                N° facture fournisseur
              </label>
              <input
                type="text"
                value={recInvoiceNo}
                onChange={(e) => setRecInvoiceNo(e.target.value)}
                placeholder="FAC-..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Frais accessoires (transport, FCFA)
              </label>
              <input
                type="number"
                min="0"
                value={recExtraCosts}
                onChange={(e) => setRecExtraCosts(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">Lignes reçues</span>
              <button
                type="button"
                onClick={() =>
                  setRecLines((prev) => [
                    ...prev,
                    {
                      productId: products[0]?.id || '',
                      quantityReceived: '1',
                      unitCost: String(Number(products[0]?.purchaseCost || 0)),
                    },
                  ])
                }
                className="flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Ajouter ligne
              </button>
            </div>

            {recLines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <select
                  value={line.productId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    const prod = products.find((p) => p.id === pid);
                    setRecLines((prev) =>
                      prev.map((l, i) =>
                        i === idx
                          ? { ...l, productId: pid, unitCost: String(Number(prod?.purchaseCost || 0)) }
                          : l,
                      ),
                    );
                  }}
                  className="sm:col-span-6 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.baseUnit})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="0.001"
                  step="any"
                  required
                  placeholder="Qté"
                  value={line.quantityReceived}
                  onChange={(e) =>
                    setRecLines((prev) =>
                      prev.map((l, i) => (i === idx ? { ...l, quantityReceived: e.target.value } : l)),
                    )
                  }
                  className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  placeholder="Coût unitaire"
                  value={line.unitCost}
                  onChange={(e) =>
                    setRecLines((prev) =>
                      prev.map((l, i) => (i === idx ? { ...l, unitCost: e.target.value } : l)),
                    )
                  }
                  className="sm:col-span-3 rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
                {recLines.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setRecLines((prev) => prev.filter((_, i) => i !== idx))}
                    className="sm:col-span-1 text-xs text-red-700 hover:underline cursor-pointer"
                  >
                    Retirer
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="rounded-lg bg-slate-50 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <div className="text-xs text-slate-500">Total achat estimé</div>
              <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                {formatXAF(recTotalPreview)}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Règlement immédiat (FCFA)
              </label>
              <input
                type="number"
                min="0"
                placeholder="0 (tout à crédit)"
                value={recPayAmount}
                onChange={(e) => setRecPayAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Mode paiement</label>
              <select
                value={recPayMethod}
                onChange={(e) =>
                  setRecPayMethod(e.target.value as 'cash' | 'mtn_momo' | 'orange_money' | 'bank_transfer')
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="mtn_momo">MTN MoMo</option>
                <option value="orange_money">Orange Money</option>
                <option value="cash">Espèces (caisse ouverte)</option>
                <option value="bank_transfer">Virement</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            className="rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 cursor-pointer"
          >
            Confirmer la réception et recalculer le CMP
          </button>
        </form>
      )}

      {/* TAB 3: ADJUST STOCK */}
      {subTab === 'adjust' && (
        <form
          onSubmit={handleAdjustStock}
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 max-w-xl"
        >
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <SlidersHorizontal className="w-5 h-5 text-teal-700" />
            Ajustement ou inventaire de stock
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Produit</label>
            <select
              value={adjProductId}
              onChange={(e) => setAdjProductId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (actuel : {formatQty(balMap.get(p.id)?.qtyOnHand ?? 0)} {p.baseUnit})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
              <select
                value={adjType}
                onChange={(e) =>
                  setAdjType(e.target.value as 'adjustment_in' | 'adjustment_out' | 'opening')
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="adjustment_out">Sortie (casse / perte / vol)</option>
                <option value="adjustment_in">Entrée (surplus inventaire)</option>
                <option value="opening">Stock initial</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Quantité</label>
              <input
                type="number"
                min="0.001"
                step="any"
                required
                value={adjQty}
                onChange={(e) => setAdjQty(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Motif obligatoire (audit) *
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              placeholder="Ex. 2 bouteilles cassées lors du rangement, comptage inventaire..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            Enregistrer le mouvement signé
          </button>
        </form>
      )}

      {/* TAB 4: MOVEMENTS LEDGER */}
      {subTab === 'movements' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                  <th className="px-4 py-3 text-left font-medium">Date</th>
                  <th className="px-4 py-3 text-left font-medium">Produit</th>
                  <th className="px-4 py-3 text-left font-medium">Type</th>
                  <th className="px-4 py-3 text-right font-medium">Variation</th>
                  <th className="px-4 py-3 text-right font-medium">Coût U.</th>
                  <th className="px-4 py-3 text-left font-medium">Motif / Réf.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.map(({ movement, productName, baseUnit, actorName }) => {
                  const delta = Number(movement.qtyDelta);
                  return (
                    <tr key={movement.id}>
                      <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                        {new Date(movement.occurredAt).toLocaleString('fr-FR')}
                      </td>
                      <td className="px-4 py-2.5 text-xs font-medium text-slate-900">
                        {productName}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">{movement.movementType}</td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums ${
                          delta > 0 ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        <span className="inline-flex items-center gap-0.5">
                          {delta > 0 ? (
                            <ArrowUpRight className="w-3 h-3" />
                          ) : (
                            <ArrowDownLeft className="w-3 h-3" />
                          )}
                          {delta > 0 ? `+${formatQty(delta)}` : formatQty(delta)} {baseUnit}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                        {formatXAF(movement.unitCost)}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">
                        {movement.reason || movement.referenceType}
                        {actorName ? ` · ${actorName}` : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Product Modal */}
      {showNewProd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <form
            onSubmit={handleCreateProduct}
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-semibold text-slate-900">Nouveau produit</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Nom du produit *</label>
                <input
                  type="text"
                  required
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Catégorie</label>
                <select
                  value={pCatId}
                  onChange={(e) => setPCatId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Sans catégorie</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Unité *</label>
                <input
                  type="text"
                  required
                  value={pUnit}
                  onChange={(e) => setPUnit(e.target.value)}
                  placeholder="unité, sac, bouteille, kg..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">SKU</label>
                <input
                  type="text"
                  value={pSku}
                  onChange={(e) => setPSku(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Code-barres</label>
                <input
                  type="text"
                  value={pBarcode}
                  onChange={(e) => setPBarcode(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Prix de vente (FCFA) *</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={pPrice}
                  onChange={(e) => setPPrice(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Coût d’achat (FCFA)</label>
                <input
                  type="number"
                  min="0"
                  value={pCost}
                  onChange={(e) => setPCost(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Stock initial</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={pInitQty}
                  onChange={(e) => setPInitQty(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Seuil alerte stock</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={pMinStock}
                  onChange={(e) => setPMinStock(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewProd(false)}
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
