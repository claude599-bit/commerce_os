import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  UserPlus,
  WifiOff,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatQty, formatXAF } from '../lib/money';
import { cacheCatalogSnapshot, localDb } from '../offline/db';
import { enqueueOfflineSale } from '../offline/syncEngine';
import {
  PAYMENT_METHOD_LABELS,
  type CashSessionSummary,
  type CatalogProduct,
  type CustomerRecord,
  type PaymentMethod,
  type StockBalance,
  type Workspace,
} from '../types/commerce';
import { TicketModal, type TicketSaleData } from './TicketModal';

interface Props {
  workspace: Workspace;
  branchId: string;
  isOnline: boolean;
  onSyncQueueChanged: () => void;
  onOpenCashView: () => void;
}

interface CartLine {
  product: CatalogProduct;
  stockQty: number;
  quantity: number;
}

export const PosView: React.FC<Props> = ({
  workspace,
  branchId,
  isOnline,
  onSyncQueueChanged,
  onOpenCashView,
}) => {
  const effectiveBranchId =
    branchId === 'all' ? workspace.branches[0]?.id || '' : branchId;

  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [balances, setBalances] = useState<StockBalance[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [openSession, setOpenSession] = useState<CashSessionSummary | null>(null);

  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [discountTotal, setDiscountTotal] = useState<string>('0');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [saleNote, setSaleNote] = useState('');

  // Mixed payment state
  const [cashAmount, setCashAmount] = useState<string>('');
  const [cashTendered, setCashTendered] = useState<string>('');
  const [momoAmount, setMomoAmount] = useState<string>('');
  const [momoMethod, setMomoMethod] = useState<'mtn_momo' | 'orange_money' | 'bank_transfer'>('mtn_momo');
  const [momoRef, setMomoRef] = useState<string>('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ticket, setTicket] = useState<{ data: TicketSaleData; offline: boolean } | null>(null);

  // Quick customer creation modal
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustLimit, setNewCustLimit] = useState('50000');

  const loadData = async () => {
    try {
      if (isOnline) {
        const [catRes, custRes, sessRes] = await Promise.all([
          authFetch(`/api/businesses/${workspace.business.id}/catalog?branchId=${effectiveBranchId}`),
          authFetch(`/api/businesses/${workspace.business.id}/customers`),
          authFetch(`/api/businesses/${workspace.business.id}/cash-sessions`),
        ]);
        if (catRes.ok && custRes.ok) {
          const catData = await catRes.json();
          const custData = await custRes.json();
          setCategories(catData.categories || []);
          setProducts((catData.products || []).filter((p: CatalogProduct) => p.isActive));
          setBalances(catData.balances || []);
          setCustomers(custData.customers || []);

          // Update IndexedDB offline cache
          const balMap = new Map<string, number>(
            (catData.balances || []).map((b: StockBalance) => [b.productId, Number(b.qtyOnHand)]),
          );
          await cacheCatalogSnapshot(
            workspace.business.id,
            (catData.products || [])
              .filter((p: CatalogProduct) => p.isActive)
              .map((p: CatalogProduct) => ({
                ...p,
                qtyOnHand: balMap.get(p.id) ?? 0,
              })),
            (custData.customers || []).map((c: CustomerRecord) => ({
              id: c.id,
              businessId: workspace.business.id,
              fullName: c.fullName,
              phone: c.phone,
              creditLimit: c.creditLimit,
              balanceDue: c.balanceDue,
            })),
          );
        }
        if (sessRes.ok) {
          const sessData = await sessRes.json();
          const found = (sessData.sessions || []).find(
            (s: CashSessionSummary) =>
              s.session.status === 'open' && s.session.branchId === effectiveBranchId,
          );
          setOpenSession(found || null);
        }
      } else {
        // Offline fallback from Dexie IndexedDB cache
        const cachedProds = await localDb.cachedProducts
          .where('businessId')
          .equals(workspace.business.id)
          .toArray();
        const cachedCusts = await localDb.cachedCustomers
          .where('businessId')
          .equals(workspace.business.id)
          .toArray();
        setProducts(
          cachedProds.map((cp) => ({
            id: cp.id,
            businessId: cp.businessId,
            categoryId: cp.categoryId,
            sku: cp.sku,
            barcode: cp.barcode,
            name: cp.name,
            description: null,
            baseUnit: cp.baseUnit,
            salePrice: cp.salePrice,
            purchaseCost: cp.purchaseCost,
            minStockQty: cp.minStockQty,
            allowFractionalQty: cp.allowFractionalQty,
            isActive: cp.isActive,
            archivedAt: null,
            updatedAt: cp.updatedAt,
          })),
        );
        setBalances(
          cachedProds.map((cp) => ({
            id: cp.id,
            branchId: effectiveBranchId,
            productId: cp.id,
            qtyOnHand: String(cp.qtyOnHand),
            avgUnitCost: cp.purchaseCost,
          })),
        );
        setCustomers(
          cachedCusts.map((cc) => ({
            id: cc.id,
            businessId: cc.businessId,
            customerCode: null,
            fullName: cc.fullName,
            phone: cc.phone,
            email: null,
            address: null,
            creditLimit: cc.creditLimit,
            notes: null,
            balanceDue: cc.balanceDue,
          })),
        );
      }
    } catch (e) {
      console.error('POS load error:', e);
    }
  };

  useEffect(() => {
    loadData();
  }, [workspace.business.id, effectiveBranchId, isOnline]);

  const stockByProduct = useMemo(() => {
    return new Map(balances.map((b) => [b.productId, Number(b.qtyOnHand)]));
  }, [balances]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCat !== 'all' && p.categoryId !== selectedCat) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.sku && p.sku.toLowerCase().includes(q)) ||
        (p.barcode && p.barcode.toLowerCase().includes(q))
      );
    });
  }, [products, selectedCat, search]);

  const subtotal = useMemo(
    () => cart.reduce((sum, l) => sum + Math.round(Number(l.product.salePrice) * l.quantity), 0),
    [cart],
  );
  const discountNum = Math.max(0, Math.round(Number(discountTotal) || 0));
  const grandTotal = Math.max(0, subtotal - discountNum);

  const cashNum = Math.max(0, Math.round(Number(cashAmount) || 0));
  const momoNum = Math.max(0, Math.round(Number(momoAmount) || 0));
  const paidTotal = cashNum + momoNum;
  const creditBalance = Math.max(0, grandTotal - paidTotal);
  const changeDue = Math.max(0, (Math.round(Number(cashTendered) || 0)) - cashNum);

  const addToCart = (product: CatalogProduct) => {
    setError(null);
    const available = stockByProduct.get(product.id) ?? 0;
    setCart((prev) => {
      const idx = prev.findIndex((l) => l.product.id === product.id);
      if (idx >= 0) {
        const nextQty = prev[idx].quantity + 1;
        if (!(workspace.settings?.allowNegativeStock) && nextQty > available) {
          setError(`Stock disponible insuffisant pour ${product.name} (${formatQty(available)}).`);
          return prev;
        }
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: nextQty };
        return copy;
      }
      if (!(workspace.settings?.allowNegativeStock) && available < 1) {
        setError(`Rupture de stock pour ${product.name}.`);
        return prev;
      }
      return [...prev, { product, stockQty: available, quantity: 1 }];
    });
  };

  const updateCartQty = (productId: string, delta: number) => {
    setError(null);
    setCart((prev) =>
      prev
        .map((l) => {
          if (l.product.id !== productId) return l;
          const next = l.quantity + delta;
          if (next <= 0) return null;
          if (!(workspace.settings?.allowNegativeStock) && next > l.stockQty) {
            setError(`Stock max atteint pour ${l.product.name} (${formatQty(l.stockQty)}).`);
            return l;
          }
          return { ...l, quantity: next };
        })
        .filter((x): x is CartLine => x !== null),
    );
  };

  const fillFullCash = () => {
    setCashAmount(String(grandTotal));
    setMomoAmount('');
    setCashTendered(String(grandTotal));
  };

  const fillFullMomo = () => {
    setMomoAmount(String(grandTotal));
    setCashAmount('');
    setCashTendered('');
  };

  const handleQuickCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustName.trim()) return;
    try {
      const res = await authFetch(`/api/businesses/${workspace.business.id}/customers`, {
        method: 'POST',
        body: JSON.stringify({
          fullName: newCustName,
          phone: newCustPhone || null,
          creditLimit: newCustLimit ? Number(newCustLimit) : null,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Création client impossible.');
      }
      const created = (await res.json()) as CustomerRecord;
      setCustomers((prev) => [...prev, created]);
      setSelectedCustomerId(created.id);
      setShowNewCustomer(false);
      setNewCustName('');
      setNewCustPhone('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const handleConfirmSale = async () => {
    if (submitting || cart.length === 0) return;
    setError(null);

    if (paidTotal > grandTotal) {
      setError('La somme des paiements affectés dépasse le total à payer.');
      return;
    }
    if (creditBalance > 0 && !selectedCustomerId) {
      setError('Sélectionnez un client pour enregistrer une vente à crédit.');
      return;
    }
    if (cashNum > 0 && isOnline && !openSession) {
      setError('Ouvrez d’abord une session de caisse pour encaisser en espèces.');
      return;
    }

    const paymentsPayload: Array<{
      method: PaymentMethod;
      amount: number;
      externalReference?: string | null;
    }> = [];
    if (cashNum > 0) paymentsPayload.push({ method: 'cash', amount: cashNum });
    if (momoNum > 0) {
      paymentsPayload.push({
        method: momoMethod,
        amount: momoNum,
        externalReference: momoRef.trim() || null,
      });
    }

    const idempotencyKey = crypto.randomUUID();
    const salePayload = {
      branchId: effectiveBranchId,
      cashSessionId: openSession?.session.id ?? null,
      customerId: selectedCustomerId || null,
      discountTotal: discountNum,
      note: saleNote.trim() || null,
      idempotencyKey,
      lines: cart.map((l) => ({
        productId: l.product.id,
        quantity: l.quantity,
        discountAmount: 0,
      })),
      payments: paymentsPayload,
    };

    setSubmitting(true);
    try {
      if (!isOnline) {
        // Enqueue offline sale in IndexedDB
        const queued = await enqueueOfflineSale(
          workspace.business.id,
          effectiveBranchId,
          {
            ...salePayload,
            lines: cart.map((l) => ({
              productId: l.product.id,
              quantity: l.quantity,
              discountAmount: 0,
              productNameSnapshot: l.product.name,
              unitPriceSnapshot: Number(l.product.salePrice),
            })),
          },
          grandTotal,
        );
        onSyncQueueChanged();
        const cust = customers.find((c) => c.id === selectedCustomerId);
        setTicket({
          offline: true,
          data: {
            saleNo: `LOCAL-${queued.clientEventId.slice(0, 8).toUpperCase()}`,
            saleDate: queued.occurredAtClient,
            status: 'queued',
            subtotal,
            discountTotal: discountNum,
            grandTotal,
            paidTotal,
            balanceDue: creditBalance,
            customerName: cust?.fullName ?? null,
            items: cart.map((l) => ({
              productNameSnapshot: l.product.name,
              quantity: l.quantity,
              unitSnapshot: l.product.baseUnit,
              unitPrice: Number(l.product.salePrice),
              discountAmount: 0,
              lineTotal: Math.round(Number(l.product.salePrice) * l.quantity),
            })),
            payments: paymentsPayload,
          },
        });
        setCart([]);
        setCashAmount('');
        setMomoAmount('');
        setCashTendered('');
        setDiscountTotal('0');
        setSaleNote('');
        setMomoRef('');
        return;
      }

      const res = await authFetch(`/api/businesses/${workspace.business.id}/sales`, {
        method: 'POST',
        body: JSON.stringify(salePayload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Échec de validation de la vente.');
      }

      const cust = customers.find((c) => c.id === selectedCustomerId);
      setTicket({
        offline: false,
        data: {
          saleNo: data.sale.saleNo,
          saleDate: data.sale.saleDate,
          status: data.sale.status,
          subtotal: data.sale.subtotal,
          discountTotal: data.sale.discountTotal,
          grandTotal: data.sale.grandTotal,
          paidTotal: data.sale.paidTotal,
          balanceDue: data.sale.balanceDue,
          customerName: cust?.fullName ?? null,
          items: data.items,
          payments: data.payments,
        },
      });

      setCart([]);
      setCashAmount('');
      setMomoAmount('');
      setCashTendered('');
      setDiscountTotal('0');
      setSaleNote('');
      setMomoRef('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la validation.');
    } finally {
      setSubmitting(false);
    }
  };

  const branchName =
    workspace.branches.find((b) => b.id === effectiveBranchId)?.name || 'Boutique';

  return (
    <div className="space-y-4">
      {/* Cash Session & Offline Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
        <div className="flex items-center gap-3 text-xs">
          {openSession ? (
            <span className="flex items-center gap-1.5 font-medium text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              Caisse ouverte ({openSession.registerName}) · Fonds {formatXAF(openSession.session.openingFloat)}
            </span>
          ) : (
            <span className="flex items-center gap-1.5 font-medium text-amber-700">
              <AlertTriangle className="w-4 h-4" />
              Aucune caisse ouverte sur {branchName}
            </span>
          )}
          {!isOnline && (
            <span className="flex items-center gap-1.5 font-medium text-amber-800">
              <WifiOff className="w-4 h-4" />
              Mode hors ligne · Catalogue en cache
            </span>
          )}
        </div>

        {!openSession && isOnline && (
          <button
            type="button"
            onClick={onOpenCashView}
            className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            Ouvrir une caisse
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 2-Column POS Layout: Left Catalogue / Right Checkout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Product Picker */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher produit, SKU ou code-barres..."
                className="w-full min-h-[44px] rounded-lg border border-slate-300 pl-10 pr-10 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
              <Barcode className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedCat('all')}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  selectedCat === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Tout ({products.length})
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCat(c.id)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    selectedCat === c.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {filteredProducts.map((p) => {
              const qty = stockByProduct.get(p.id) ?? 0;
              const isLow = qty <= Number(p.minStockQty);
              const inCart = cart.find((c) => c.product.id === p.id)?.quantity ?? 0;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addToCart(p)}
                  className="min-h-[88px] text-left rounded-xl border border-slate-200 bg-white p-4 hover:border-teal-600 active:scale-[0.99] transition-all cursor-pointer flex flex-col justify-between gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-sm text-slate-900 leading-snug line-clamp-2">
                      {p.name}
                    </div>
                    {inCart > 0 && (
                      <span className="font-mono text-xs font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-md shrink-0 tabular-nums">
                        ×{formatQty(inCart)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-end justify-between gap-2 pt-1">
                    <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                      {formatXAF(p.salePrice)}
                    </span>
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        qty <= 0 ? 'text-red-700 font-semibold' : isLow ? 'text-amber-700' : 'text-slate-500'
                      }`}
                    >
                      Stock {formatQty(qty)} {p.baseUnit}
                    </span>
                  </div>
                </button>
              );
            })}
            {filteredProducts.length === 0 && (
              <div className="col-span-full rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Aucun produit trouvé pour « {search} ».
              </div>
            )}
          </div>
        </div>

        {/* Cart & Checkout */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4 lg:sticky lg:top-20">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-teal-700" />
              <h2 className="text-base font-semibold text-slate-900">Panier en cours</h2>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="text-xs text-slate-500 hover:text-red-700 flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Vider
              </button>
            )}
          </div>

          {cart.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Touchez un article à gauche pour l’ajouter au panier.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto pr-1">
              {cart.map((line) => (
                <div key={line.product.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {line.product.name}
                    </div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums">
                      {formatXAF(line.product.salePrice)} / {line.product.baseUnit}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateCartQty(line.product.id, -1)}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-9 text-center font-mono text-sm font-semibold tabular-nums">
                      {formatQty(line.quantity)}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateCartQty(line.product.id, 1)}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="w-24 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {formatXAF(Math.round(Number(line.product.salePrice) * line.quantity))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Customer Selector */}
          <div className="space-y-1.5 pt-2 border-t border-slate-200">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-700">
                Client {creditBalance > 0 ? '(obligatoire si crédit)' : '(facultatif)'}
              </label>
              {isOnline && (
                <button
                  type="button"
                  onClick={() => setShowNewCustomer(true)}
                  className="text-xs font-medium text-teal-700 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" /> Nouveau client
                </button>
              )}
            </div>
            <select
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              <option value="">Client de passage (comptant)</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} {c.balanceDue > 0 ? `(Dû: ${formatXAF(c.balanceDue)})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Discount & Totals */}
          <div className="space-y-2 pt-2 border-t border-slate-200 text-sm">
            <div className="flex items-center justify-between text-slate-600">
              <span>Sous-total</span>
              <span className="font-mono tabular-nums">{formatXAF(subtotal)}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-600">
                Remise (max {workspace.permissions.maxDiscountPct}%)
              </span>
              <input
                type="number"
                min="0"
                inputMode="numeric"
                value={discountTotal}
                onChange={(e) => setDiscountTotal(e.target.value)}
                className="w-32 rounded-lg border border-slate-300 px-2.5 py-1.5 text-right font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-between text-lg font-bold text-slate-900 pt-1">
              <span>Net à payer</span>
              <span className="font-mono tabular-nums">{formatXAF(grandTotal)}</span>
            </div>
          </div>

          {/* Mixed Payment Section */}
          <div className="space-y-3 pt-3 border-t border-slate-200">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-teal-700" />
                Répartition du règlement
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={fillFullCash}
                  disabled={grandTotal === 0}
                  className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-200 cursor-pointer"
                >
                  100% Espèces
                </button>
                <button
                  type="button"
                  onClick={fillFullMomo}
                  disabled={grandTotal === 0}
                  className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-200 cursor-pointer"
                >
                  100% MoMo
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Espèces affectées (FCFA)
                </label>
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  placeholder="0"
                  value={cashAmount}
                  onChange={(e) => setCashAmount(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Billet reçu (rendu monnaie)
                </label>
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  placeholder={cashAmount || '0'}
                  value={cashTendered}
                  onChange={(e) => setCashTendered(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Mobile Money / Autre
                </label>
                <select
                  value={momoMethod}
                  onChange={(e) =>
                    setMomoMethod(e.target.value as 'mtn_momo' | 'orange_money' | 'bank_transfer')
                  }
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                >
                  <option value="mtn_momo">{PAYMENT_METHOD_LABELS.mtn_momo}</option>
                  <option value="orange_money">{PAYMENT_METHOD_LABELS.orange_money}</option>
                  <option value="bank_transfer">{PAYMENT_METHOD_LABELS.bank_transfer}</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Montant MoMo / Virement
                </label>
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  placeholder="0"
                  value={momoAmount}
                  onChange={(e) => setMomoAmount(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            {momoNum > 0 && (
              <input
                type="text"
                placeholder="Référence transaction MoMo / OM (facultatif)"
                value={momoRef}
                onChange={(e) => setMomoRef(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            )}

            <div className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-600">Total encaissé</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatXAF(paidTotal)}
                </span>
              </div>
              {changeDue > 0 && (
                <div className="flex justify-between text-teal-800 font-semibold">
                  <span>Monnaie à rendre</span>
                  <span className="font-mono tabular-nums">{formatXAF(changeDue)}</span>
                </div>
              )}
              {creditBalance > 0 && (
                <div className="flex justify-between text-amber-700 font-semibold">
                  <span>Solde à crédit client</span>
                  <span className="font-mono tabular-nums">{formatXAF(creditBalance)}</span>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={cart.length === 0 || submitting}
            onClick={handleConfirmSale}
            className="w-full min-h-[48px] rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50 active:scale-[0.99] transition-all cursor-pointer"
          >
            {submitting
              ? 'Validation en cours...'
              : isOnline
                ? `Confirmer la vente · ${formatXAF(grandTotal)}`
                : `Enregistrer hors ligne · ${formatXAF(grandTotal)}`}
          </button>
        </div>
      </div>

      {/* Quick Create Customer Modal */}
      {showNewCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <form
            onSubmit={handleQuickCreateCustomer}
            className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-semibold text-slate-900">Créer un client rapide</h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nom complet *</label>
              <input
                type="text"
                required
                value={newCustName}
                onChange={(e) => setNewCustName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Téléphone</label>
              <input
                type="text"
                value={newCustPhone}
                onChange={(e) => setNewCustPhone(e.target.value)}
                placeholder="+237 6..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Plafond crédit (FCFA)</label>
              <input
                type="number"
                value={newCustLimit}
                onChange={(e) => setNewCustLimit(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewCustomer(false)}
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

      {/* Printable Receipt Modal */}
      {ticket && (
        <TicketModal
          businessName={workspace.business.name}
          branchName={branchName}
          phone={workspace.business.phone}
          address={workspace.business.address}
          receiptFooter={workspace.settings?.receiptFooter}
          ticket={ticket.data}
          isOfflinePending={ticket.offline}
          onClose={() => setTicket(null)}
        />
      )}
    </div>
  );
};
