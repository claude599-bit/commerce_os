import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Download,
  FileSpreadsheet,
  RefreshCw,
  ShoppingCart,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatQty, formatXAF } from '../lib/money';
import {
  PAYMENT_METHOD_LABELS,
  type DailyReportResponse,
  type Workspace,
} from '../types/commerce';

interface Props {
  workspace: Workspace;
  branchId: string;
  onNavigate: (tab: string) => void;
}

type PeriodKey = 'today' | '7d' | '30d' | 'month';

export const DashboardView: React.FC<Props> = ({ workspace, branchId, onNavigate }) => {
  const [period, setPeriod] = useState<PeriodKey>('today');
  const [report, setReport] = useState<DailyReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);

  const computeRange = (p: PeriodKey) => {
    const now = new Date();
    const to = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const from = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    if (p === '7d') from.setDate(from.getDate() - 6);
    else if (p === '30d') from.setDate(from.getDate() - 29);
    else if (p === 'month') from.setDate(1);
    return { from: from.toISOString(), to: to.toISOString() };
  };

  const fetchReport = async () => {
    setLoading(true);
    setError(null);
    try {
      const { from, to } = computeRange(period);
      const params = new URLSearchParams({ from, to });
      if (branchId !== 'all') params.set('branchId', branchId);
      const res = await authFetch(
        `/api/businesses/${workspace.business.id}/reports/daily?${params.toString()}`,
      );
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Impossible de charger le bilan.');
      }
      setReport(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur réseau');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
  }, [workspace.business.id, branchId, period]);

  const handleExport = async (type: 'sales' | 'products' | 'customers' | 'movements') => {
    const res = await authFetch(`/api/businesses/${workspace.business.id}/exports/${type}`);
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `commerce-os-${type}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const branchLabel =
    branchId === 'all'
      ? 'Tous les établissements'
      : workspace.branches.find((b) => b.id === branchId)?.name || 'Établissement';

  const maxChartVal = report
    ? Math.max(
        1,
        ...report.dailySeries.map((d) => Math.max(d.salesTotal, d.collectionsTotal)),
      )
    : 1;

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Bilan financier et opérationnel
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>{workspace.business.name}</span>
            <span aria-hidden="true">·</span>
            <span>{branchLabel}</span>
            <span aria-hidden="true">·</span>
            <span>Devise {workspace.business.currencyCode}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                ['today', 'Aujourd’hui'],
                ['7d', '7 jours'],
                ['30d', '30 jours'],
                ['month', 'Ce mois'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setPeriod(k)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  period === k
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={fetchReport}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualiser
          </button>

          {workspace.permissions.canExportReports && (
            <button
              type="button"
              onClick={() => handleExport('sales')}
              className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !report ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl border border-slate-200 bg-white p-5 animate-pulse" />
          ))}
        </div>
      ) : report ? (
        <>
          {/* KPI Row 1 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Chiffre d’affaires net</span>
                <TrendingUp className="w-4 h-4 text-teal-700" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {formatXAF(report.kpis.chiffreAffairesNet)}
              </div>
              <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
                {report.kpis.salesCount} ventes validées · crédit inclus
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Encaissements réels</span>
                <Wallet className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                {formatXAF(report.kpis.encaissementsTotal)}
              </div>
              <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
                Ventes {formatXAF(report.kpis.encaissementsVentes)} · Dettes {formatXAF(report.kpis.encaissementsCreances)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Marge brute estimée</span>
                <ArrowUpRight className="w-4 h-4 text-teal-700" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {formatXAF(report.kpis.margeBrute)}
              </div>
              <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
                CMV figé {formatXAF(report.kpis.cmv)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Créances clients dues</span>
                <ArrowDownRight className="w-4 h-4 text-amber-600" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-amber-700 tabular-nums">
                {formatXAF(report.kpis.totalCreancesClients)}
              </div>
              <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
                Dettes fournisseurs {formatXAF(report.kpis.totalDettesFournisseurs)}
              </div>
            </div>
          </div>

          {/* Central Grid: Chart + Financial Summary & Treasury */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Ventes et encaissements (14 derniers jours)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Comparaison du chiffre d’affaires facturé et des paiements effectivement encaissés
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-600">
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block w-2.5 h-2.5 rounded-xs bg-teal-700" />
                    Ventes
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block w-2.5 h-2.5 rounded-xs bg-slate-300" />
                    Encaissements
                  </span>
                </div>
              </div>

              <div className="h-52 flex items-end gap-2 pt-4 border-b border-slate-200 pb-2">
                {report.dailySeries.map((d) => {
                  const sPct = Math.round((d.salesTotal / maxChartVal) * 100);
                  const cPct = Math.round((d.collectionsTotal / maxChartVal) * 100);
                  const isHovered = hoveredDay === d.date;
                  return (
                    <div
                      key={d.date}
                      onMouseEnter={() => setHoveredDay(d.date)}
                      onMouseLeave={() => setHoveredDay(null)}
                      className="flex-1 flex flex-col items-center gap-1 group relative h-full justify-end"
                    >
                      {isHovered && (
                        <div className="absolute -top-12 z-20 rounded-lg border border-slate-200 bg-slate-900 px-2.5 py-1.5 text-[11px] text-white shadow-md whitespace-nowrap pointer-events-none">
                          <div className="font-semibold">{d.date}</div>
                          <div className="font-mono tabular-nums">CA : {formatXAF(d.salesTotal)}</div>
                          <div className="font-mono tabular-nums text-teal-300">
                            Enc. : {formatXAF(d.collectionsTotal)}
                          </div>
                        </div>
                      )}
                      <div className="w-full flex items-end justify-center gap-0.5 h-40">
                        <div
                          style={{ height: `${Math.max(4, sPct)}%` }}
                          className="w-1/2 max-w-[14px] rounded-t-xs bg-teal-700 transition-all group-hover:bg-teal-800"
                        />
                        <div
                          style={{ height: `${Math.max(4, cPct)}%` }}
                          className="w-1/2 max-w-[14px] rounded-t-xs bg-slate-300 transition-all group-hover:bg-slate-400"
                        />
                      </div>
                      <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                        {d.date.slice(8)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Numeric Companion Table (Rule: never chart-only) */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 text-left font-medium">Indicateur de période</th>
                      <th className="py-2 text-right font-medium">Montant (XAF)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="py-2 text-slate-700">Chiffre d’affaires net (hors annulations)</td>
                      <td className="py-2 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {formatXAF(report.kpis.chiffreAffairesNet)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 text-slate-700">Coût des marchandises vendues (CMV)</td>
                      <td className="py-2 text-right font-mono text-slate-700 tabular-nums">
                        −{formatXAF(report.kpis.cmv)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 font-medium text-slate-900">Marge brute estimée</td>
                      <td className="py-2 text-right font-mono font-semibold text-teal-800 tabular-nums">
                        {formatXAF(report.kpis.margeBrute)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 text-slate-700">Dépenses opérationnelles (hors retraits)</td>
                      <td className="py-2 text-right font-mono text-red-700 tabular-nums">
                        −{formatXAF(report.kpis.depensesOperationnelles)}
                      </td>
                    </tr>
                    <tr className="bg-slate-50">
                      <td className="py-2.5 font-semibold text-slate-900">
                        Résultat opérationnel estimatif
                      </td>
                      <td
                        className={`py-2.5 text-right font-mono font-bold tabular-nums ${
                          report.kpis.resultatOperationnelEstimatif >= 0
                            ? 'text-emerald-700'
                            : 'text-red-700'
                        }`}
                      >
                        {formatXAF(report.kpis.resultatOperationnelEstimatif)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 text-slate-500">Retraits propriétaire (suivis séparément)</td>
                      <td className="py-2 text-right font-mono text-slate-600 tabular-nums">
                        {formatXAF(report.kpis.retraitsProprietaire)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Right Column: Payment Breakdown & Quick Actions */}
            <div className="lg:col-span-5 space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <h2 className="text-base font-semibold text-slate-900">
                  Trésorerie par moyen de paiement
                </h2>
                {report.paymentBreakdown.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">
                    Aucun mouvement de paiement sur cette période.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2 text-left font-medium">Mode</th>
                          <th className="py-2 text-right font-medium">Entrées</th>
                          <th className="py-2 text-right font-medium">Sorties</th>
                          <th className="py-2 text-right font-medium">Net</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {report.paymentBreakdown.map((row) => (
                          <tr key={row.method}>
                            <td className="py-2.5 font-medium text-slate-800">
                              {PAYMENT_METHOD_LABELS[row.method] || row.method}
                            </td>
                            <td className="py-2.5 text-right font-mono text-emerald-700 tabular-nums">
                              {formatXAF(row.inflows)}
                            </td>
                            <td className="py-2.5 text-right font-mono text-red-700 tabular-nums">
                              {formatXAF(row.outflows)}
                            </td>
                            <td className="py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                              {formatXAF(row.net)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="text-slate-500">Nouvelles ventes à crédit</div>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                      {formatXAF(report.kpis.nouvellesVentesCredit)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Achats reçus à crédit</div>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                      {formatXAF(report.kpis.achatsCreditPeriode)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
                <h2 className="text-base font-semibold text-slate-900">Actions rapides</h2>
                <div className="grid grid-cols-2 gap-2.5">
                  {workspace.permissions.canSell && (
                    <button
                      type="button"
                      onClick={() => onNavigate('pos')}
                      className="flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-3 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 cursor-pointer"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                      Nouvelle vente
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onNavigate('inventory')}
                    className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Stock & Achats
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('expenses')}
                    className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Saisir dépense
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('cash')}
                    className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Caisse ({report.openSessions.length} ouverte)
                  </button>
                </div>
                {workspace.permissions.canExportReports && (
                  <div className="pt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleExport('products')}
                      className="inline-flex items-center gap-1 text-xs text-teal-700 hover:underline cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" /> CSV Produits
                    </button>
                    <span className="text-slate-300">·</span>
                    <button
                      type="button"
                      onClick={() => handleExport('customers')}
                      className="inline-flex items-center gap-1 text-xs text-teal-700 hover:underline cursor-pointer"
                    >
                      CSV Clients
                    </button>
                    <span className="text-slate-300">·</span>
                    <button
                      type="button"
                      onClick={() => handleExport('movements')}
                      className="inline-flex items-center gap-1 text-xs text-teal-700 hover:underline cursor-pointer"
                    >
                      CSV Mouvements
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Grid: Stock Alerts & Anomalies */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  Alertes stock faible ({report.anomalies.lowStockAlerts.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('inventory')}
                  className="text-xs font-medium text-teal-700 hover:underline cursor-pointer"
                >
                  Gérer le stock
                </button>
              </div>
              {report.anomalies.lowStockAlerts.length === 0 ? (
                <p className="text-xs text-slate-500">Tous les produits sont au-dessus du seuil d’alerte.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {report.anomalies.lowStockAlerts.slice(0, 6).map((item) => (
                    <div
                      key={`${item.productId}-${item.sku}`}
                      className="py-2.5 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-medium text-slate-900">{item.name}</div>
                        <div className="text-slate-500">
                          {item.sku || 'Sans SKU'} · Seuil {formatQty(item.minStockQty)} {item.baseUnit}
                        </div>
                      </div>
                      <div className="font-mono font-semibold text-red-700 tabular-nums">
                        {formatQty(item.qtyOnHand)} {item.baseUnit}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
              <h2 className="text-base font-semibold text-slate-900">
                Contrôle & anomalies de la période
              </h2>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg bg-slate-50 p-3">
                  <div className="text-slate-500">Ventes annulées</div>
                  <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {report.anomalies.voidSalesCount}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <div className="text-slate-500">Clôtures avec écart</div>
                  <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {report.anomalies.cashVariances.length}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <div className="text-slate-500">Ajustements de stock</div>
                  <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {report.anomalies.stockAdjustments.length}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <div className="text-slate-500">Conflits hors ligne</div>
                  <div className="mt-1 font-mono text-lg font-bold text-amber-700 tabular-nums">
                    {report.anomalies.syncConflictsCount}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-500 text-center pt-2">{report.disclaimer}</p>
        </>
      ) : null}
    </div>
  );
};
