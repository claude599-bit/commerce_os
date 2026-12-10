import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  auditLogs,
  cashMovements,
  cashSessions,
  customerLedgerEntries,
  customers,
  expenseCategories,
  expenses,
  payments,
  products,
  purchases,
  saleItems,
  sales,
  stockBalances,
  stockMovements,
  supplierLedgerEntries,
  suppliers,
  syncEvents,
} from '../../db/schema.ts';
import { Decimal, roundXAF } from '../../lib/money.ts';
import { requireBusinessAccess } from '../permissions.ts';

export async function getDailyAndPeriodReport(
  userId: string,
  businessId: string,
  opts: {
    branchId?: string;
    fromDate: Date;
    toDate: Date;
  },
) {
  await requireBusinessAccess(userId, businessId, opts.branchId);

  const saleConds = [
    eq(sales.businessId, businessId),
    gte(sales.saleDate, opts.fromDate),
    lte(sales.saleDate, opts.toDate),
  ];
  if (opts.branchId) saleConds.push(eq(sales.branchId, opts.branchId));

  const periodSales = await db
    .select()
    .from(sales)
    .where(and(...saleConds))
    .orderBy(desc(sales.saleDate));

  const postedSales = periodSales.filter((s) => s.status === 'posted');
  const voidSales = periodSales.filter((s) => s.status === 'void');

  let chiffreAffaires = new Decimal(0);
  let newCreditSales = new Decimal(0);
  for (const s of postedSales) {
    chiffreAffaires = chiffreAffaires.plus(s.grandTotal);
    newCreditSales = newCreditSales.plus(s.balanceDue);
  }

  // COGS / CMV from frozen unitCostSnapshot on posted sale_items
  const postedSaleIds = postedSales.map((s) => s.id);
  let cmv = new Decimal(0);
  if (postedSaleIds.length > 0) {
    const cmvRows = await db
      .select({
        qty: saleItems.quantity,
        cost: saleItems.unitCostSnapshot,
      })
      .from(saleItems)
      .innerJoin(sales, eq(saleItems.saleId, sales.id))
      .where(and(...saleConds, eq(sales.status, 'posted')));

    for (const r of cmvRows) {
      cmv = cmv.plus(new Decimal(r.qty).mul(r.cost));
    }
  }
  const cmvRounded = roundXAF(cmv);
  const margeBrute = chiffreAffaires.minus(cmvRounded);

  // Real inflows / outflows in period (payments)
  const payConds = [
    eq(payments.businessId, businessId),
    eq(payments.status, 'posted'),
    gte(payments.paymentDate, opts.fromDate),
    lte(payments.paymentDate, opts.toDate),
  ];
  if (opts.branchId) payConds.push(eq(payments.branchId, opts.branchId));

  const periodPayments = await db
    .select()
    .from(payments)
    .where(and(...payConds));

  let encaissementsVentes = new Decimal(0);
  let encaissementsCreances = new Decimal(0);
  let decaissementsFournisseurs = new Decimal(0);
  let decaissementsRemboursements = new Decimal(0);
  const byMethod: Record<string, { inflows: Decimal; outflows: Decimal }> = {};

  for (const p of periodPayments) {
    const amt = new Decimal(p.amount);
    if (!byMethod[p.method]) {
      byMethod[p.method] = { inflows: new Decimal(0), outflows: new Decimal(0) };
    }
    if (p.direction === 'inflow') {
      byMethod[p.method].inflows = byMethod[p.method].inflows.plus(amt);
      if (p.purpose === 'sale_payment') encaissementsVentes = encaissementsVentes.plus(amt);
      if (p.purpose === 'customer_collection') encaissementsCreances = encaissementsCreances.plus(amt);
    } else {
      byMethod[p.method].outflows = byMethod[p.method].outflows.plus(amt);
      if (p.purpose === 'purchase_payment' || p.purpose === 'supplier_payment') {
        decaissementsFournisseurs = decaissementsFournisseurs.plus(amt);
      }
      if (p.purpose === 'refund') {
        decaissementsRemboursements = decaissementsRemboursements.plus(amt);
      }
    }
  }
  const totalEncaissements = encaissementsVentes.plus(encaissementsCreances);

  // Operating expenses vs Owner withdrawals
  const expConds = [
    eq(expenses.businessId, businessId),
    eq(expenses.status, 'posted'),
    gte(expenses.expenseDate, opts.fromDate),
    lte(expenses.expenseDate, opts.toDate),
  ];
  if (opts.branchId) expConds.push(eq(expenses.branchId, opts.branchId));

  const periodExpenses = await db
    .select({
      expense: expenses,
      kind: expenseCategories.kind,
      categoryName: expenseCategories.name,
    })
    .from(expenses)
    .innerJoin(expenseCategories, eq(expenses.categoryId, expenseCategories.id))
    .where(and(...expConds));

  let depensesOperationnelles = new Decimal(0);
  let retraitsProprietaire = new Decimal(0);
  for (const row of periodExpenses) {
    if (row.kind === 'owner_withdrawal') {
      retraitsProprietaire = retraitsProprietaire.plus(row.expense.amount);
    } else {
      depensesOperationnelles = depensesOperationnelles.plus(row.expense.amount);
    }
  }

  const resultatOperationnelEstimatif = margeBrute.minus(depensesOperationnelles);

  // Total outstanding customer receivables (all-time balance)
  const custLedger = await db
    .select({
      debit: sql<string>`COALESCE(SUM(${customerLedgerEntries.debit}), 0)`,
      credit: sql<string>`COALESCE(SUM(${customerLedgerEntries.credit}), 0)`,
    })
    .from(customerLedgerEntries)
    .where(eq(customerLedgerEntries.businessId, businessId));
  const totalCreancesClients = new Decimal(custLedger[0]?.debit ?? 0).minus(
    custLedger[0]?.credit ?? 0,
  );

  // Total outstanding supplier payables (all-time balance)
  const suppLedger = await db
    .select({
      debit: sql<string>`COALESCE(SUM(${supplierLedgerEntries.debit}), 0)`,
      credit: sql<string>`COALESCE(SUM(${supplierLedgerEntries.credit}), 0)`,
    })
    .from(supplierLedgerEntries)
    .where(eq(supplierLedgerEntries.businessId, businessId));
  const totalDettesFournisseurs = new Decimal(suppLedger[0]?.credit ?? 0).minus(
    suppLedger[0]?.debit ?? 0,
  );

  // Purchases received in period
  const purchConds = [
    eq(purchases.businessId, businessId),
    eq(purchases.status, 'posted'),
    gte(purchases.purchaseDate, opts.fromDate),
    lte(purchases.purchaseDate, opts.toDate),
  ];
  if (opts.branchId) purchConds.push(eq(purchases.branchId, opts.branchId));
  const periodPurchases = await db.select().from(purchases).where(and(...purchConds));
  let achatsCreditPeriode = new Decimal(0);
  for (const pu of periodPurchases) {
    achatsCreditPeriode = achatsCreditPeriode.plus(pu.balanceDue);
  }

  // Low stock alerts
  const stockConds = [eq(stockBalances.businessId, businessId), eq(products.isActive, true)];
  if (opts.branchId) stockConds.push(eq(stockBalances.branchId, opts.branchId));
  const balances = await db
    .select({
      productId: products.id,
      name: products.name,
      sku: products.sku,
      baseUnit: products.baseUnit,
      qtyOnHand: stockBalances.qtyOnHand,
      minStockQty: products.minStockQty,
      avgUnitCost: stockBalances.avgUnitCost,
      branchId: stockBalances.branchId,
    })
    .from(stockBalances)
    .innerJoin(products, eq(stockBalances.productId, products.id))
    .where(and(...stockConds));

  const lowStockAlerts = balances.filter((b) =>
    new Decimal(b.qtyOnHand).lte(b.minStockQty),
  );

  // Cash sessions in period + variances
  const sessConds = [
    eq(cashSessions.businessId, businessId),
    gte(cashSessions.openedAt, opts.fromDate),
    lte(cashSessions.openedAt, opts.toDate),
  ];
  if (opts.branchId) sessConds.push(eq(cashSessions.branchId, opts.branchId));
  const periodSessions = await db
    .select()
    .from(cashSessions)
    .where(and(...sessConds))
    .orderBy(desc(cashSessions.openedAt));

  const openSessions = await db
    .select()
    .from(cashSessions)
    .where(
      and(
        eq(cashSessions.businessId, businessId),
        eq(cashSessions.status, 'open'),
        ...(opts.branchId ? [eq(cashSessions.branchId, opts.branchId)] : []),
      ),
    );

  // Compute expected cash for open sessions
  const openSessionSummaries = await Promise.all(
    openSessions.map(async (s) => {
      const movs = await db
        .select()
        .from(cashMovements)
        .where(eq(cashMovements.cashSessionId, s.id));
      let inflows = new Decimal(0);
      let outflows = new Decimal(0);
      for (const m of movs) {
        if (m.direction === 'inflow') inflows = inflows.plus(m.amount);
        else outflows = outflows.plus(m.amount);
      }
      const expected = new Decimal(s.openingFloat).plus(inflows).minus(outflows);
      return {
        ...s,
        cashInflows: inflows.toNumber(),
        cashOutflows: outflows.toNumber(),
        liveExpectedCash: expected.toNumber(),
      };
    }),
  );

  const cashVariances = periodSessions.filter(
    (s) => s.status === 'closed' && s.variance !== null && !new Decimal(s.variance).isZero(),
  );

  // Recent stock adjustments & sync conflicts
  const adjMovs = await db
    .select()
    .from(stockMovements)
    .where(
      and(
        eq(stockMovements.businessId, businessId),
        gte(stockMovements.occurredAt, opts.fromDate),
        lte(stockMovements.occurredAt, opts.toDate),
      ),
    )
    .orderBy(desc(stockMovements.occurredAt))
    .limit(30);

  const adjustments = adjMovs.filter((m) =>
    ['adjustment_in', 'adjustment_out'].includes(m.movementType),
  );

  const conflicts = await db
    .select()
    .from(syncEvents)
    .where(and(eq(syncEvents.businessId, businessId), eq(syncEvents.status, 'conflict')));

  // Daily trend for last 14 days
  const trendStart = new Date(opts.toDate);
  trendStart.setDate(trendStart.getDate() - 13);
  trendStart.setHours(0, 0, 0, 0);

  const trendSales = await db
    .select({
      day: sql<string>`to_char(${sales.saleDate} AT TIME ZONE 'Africa/Douala', 'YYYY-MM-DD')`,
      total: sql<string>`COALESCE(SUM(${sales.grandTotal}), 0)`,
      count: sql<number>`COUNT(*)::int`,
    })
    .from(sales)
    .where(
      and(
        eq(sales.businessId, businessId),
        eq(sales.status, 'posted'),
        gte(sales.saleDate, trendStart),
        lte(sales.saleDate, opts.toDate),
        ...(opts.branchId ? [eq(sales.branchId, opts.branchId)] : []),
      ),
    )
    .groupBy(sql`to_char(${sales.saleDate} AT TIME ZONE 'Africa/Douala', 'YYYY-MM-DD')`);

  const trendPayments = await db
    .select({
      day: sql<string>`to_char(${payments.paymentDate} AT TIME ZONE 'Africa/Douala', 'YYYY-MM-DD')`,
      total: sql<string>`COALESCE(SUM(${payments.amount}), 0)`,
    })
    .from(payments)
    .where(
      and(
        eq(payments.businessId, businessId),
        eq(payments.direction, 'inflow'),
        eq(payments.status, 'posted'),
        gte(payments.paymentDate, trendStart),
        lte(payments.paymentDate, opts.toDate),
        ...(opts.branchId ? [eq(payments.branchId, opts.branchId)] : []),
      ),
    )
    .groupBy(sql`to_char(${payments.paymentDate} AT TIME ZONE 'Africa/Douala', 'YYYY-MM-DD')`);

  const salesByDay = new Map(trendSales.map((r) => [r.day, { total: Number(r.total), count: r.count }]));
  const payByDay = new Map(trendPayments.map((r) => [r.day, Number(r.total)]));
  const dailySeries: Array<{ date: string; salesTotal: number; collectionsTotal: number; salesCount: number }> = [];
  for (let i = 0; i < 14; i++) {
    const d = new Date(trendStart);
    d.setDate(trendStart.getDate() + i);
    const key = d.toISOString().slice(0, 10);
    dailySeries.push({
      date: key,
      salesTotal: salesByDay.get(key)?.total ?? 0,
      collectionsTotal: payByDay.get(key) ?? 0,
      salesCount: salesByDay.get(key)?.count ?? 0,
    });
  }

  // Recent sensitive audit events
  const recentAudits = await db
    .select()
    .from(auditLogs)
    .where(eq(auditLogs.businessId, businessId))
    .orderBy(desc(auditLogs.createdAt))
    .limit(15);

  return {
    disclaimer: 'Indicateurs estimatifs de gestion — ne constitue pas un état comptable ou fiscal certifié OHADA.',
    period: {
      from: opts.fromDate.toISOString(),
      to: opts.toDate.toISOString(),
      branchId: opts.branchId ?? null,
    },
    kpis: {
      chiffreAffairesNet: chiffreAffaires.toNumber(),
      salesCount: postedSales.length,
      encaissementsTotal: totalEncaissements.toNumber(),
      encaissementsVentes: encaissementsVentes.toNumber(),
      encaissementsCreances: encaissementsCreances.toNumber(),
      cmv: cmvRounded.toNumber(),
      margeBrute: margeBrute.toNumber(),
      depensesOperationnelles: depensesOperationnelles.toNumber(),
      retraitsProprietaire: retraitsProprietaire.toNumber(),
      resultatOperationnelEstimatif: resultatOperationnelEstimatif.toNumber(),
      nouvellesVentesCredit: newCreditSales.toNumber(),
      achatsCreditPeriode: achatsCreditPeriode.toNumber(),
      decaissementsFournisseurs: decaissementsFournisseurs.toNumber(),
      decaissementsRemboursements: decaissementsRemboursements.toNumber(),
      totalCreancesClients: totalCreancesClients.toNumber(),
      totalDettesFournisseurs: totalDettesFournisseurs.toNumber(),
    },
    paymentBreakdown: Object.entries(byMethod).map(([method, vals]) => ({
      method,
      inflows: vals.inflows.toNumber(),
      outflows: vals.outflows.toNumber(),
      net: vals.inflows.minus(vals.outflows).toNumber(),
    })),
    openSessions: openSessionSummaries,
    anomalies: {
      voidSalesCount: voidSales.length,
      voidSales: voidSales.slice(0, 10),
      cashVariances,
      stockAdjustments: adjustments.slice(0, 10),
      syncConflictsCount: conflicts.length,
      lowStockAlerts,
    },
    dailySeries,
    recentAudits,
  };
}

function escapeCsv(val: unknown): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function exportCsvData(
  userId: string,
  businessId: string,
  type: 'sales' | 'products' | 'customers' | 'movements',
) {
  const { permissions } = await requireBusinessAccess(userId, businessId);
  if (!permissions.canExportReports) {
    throw new Error('Export non autorisé pour votre rôle.');
  }

  let headers: string[] = [];
  let rows: unknown[][] = [];

  if (type === 'sales') {
    const list = await db
      .select()
      .from(sales)
      .where(eq(sales.businessId, businessId))
      .orderBy(desc(sales.saleDate));
    headers = ['Numero', 'Date', 'Statut', 'Sous-total XAF', 'Remise XAF', 'Total Net XAF', 'Paye XAF', 'Solde Credit XAF', 'Motif Annulation'];
    rows = list.map((s) => [
      s.saleNo,
      s.saleDate.toISOString(),
      s.status,
      s.subtotal,
      s.discountTotal,
      s.grandTotal,
      s.paidTotal,
      s.balanceDue,
      s.voidReason ?? '',
    ]);
  } else if (type === 'products') {
    const list = await db
      .select({
        sku: products.sku,
        barcode: products.barcode,
        name: products.name,
        unit: products.baseUnit,
        salePrice: products.salePrice,
        purchaseCost: products.purchaseCost,
        minStock: products.minStockQty,
        isActive: products.isActive,
      })
      .from(products)
      .where(eq(products.businessId, businessId));
    headers = ['SKU', 'Code-barres', 'Nom', 'Unite', 'Prix Vente XAF', 'Cout Achat XAF', 'Seuil Min', 'Actif'];
    rows = list.map((p) => [p.sku ?? '', p.barcode ?? '', p.name, p.unit, p.salePrice, p.purchaseCost, p.minStock, p.isActive ? 'Oui' : 'Non']);
  } else if (type === 'customers') {
    const custs = await db.select().from(customers).where(eq(customers.businessId, businessId));
    const ledger = await db
      .select({
        customerId: customerLedgerEntries.customerId,
        debit: sql<string>`COALESCE(SUM(${customerLedgerEntries.debit}), 0)`,
        credit: sql<string>`COALESCE(SUM(${customerLedgerEntries.credit}), 0)`,
      })
      .from(customerLedgerEntries)
      .where(eq(customerLedgerEntries.businessId, businessId))
      .groupBy(customerLedgerEntries.customerId);
    const balMap = new Map(ledger.map((l) => [l.customerId, Number(l.debit) - Number(l.credit)]));
    headers = ['Code', 'Nom complet', 'Telephone', 'Adresse', 'Plafond Credit XAF', 'Solde Du XAF'];
    rows = custs.map((c) => [c.customerCode ?? '', c.fullName, c.phone ?? '', c.address ?? '', c.creditLimit ?? '', balMap.get(c.id) ?? 0]);
  } else {
    const movs = await db
      .select({
        occurredAt: stockMovements.occurredAt,
        productName: products.name,
        type: stockMovements.movementType,
        qtyDelta: stockMovements.qtyDelta,
        unitCost: stockMovements.unitCost,
        refType: stockMovements.referenceType,
        reason: stockMovements.reason,
      })
      .from(stockMovements)
      .innerJoin(products, eq(stockMovements.productId, products.id))
      .where(eq(stockMovements.businessId, businessId))
      .orderBy(desc(stockMovements.occurredAt))
      .limit(1000);
    headers = ['Date', 'Produit', 'Type Mouvement', 'Variation Qte', 'Cout Unitaire XAF', 'Reference', 'Motif'];
    rows = movs.map((m) => [m.occurredAt.toISOString(), m.productName, m.type, m.qtyDelta, m.unitCost, m.refType, m.reason ?? '']);
  }

  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\r\n');
  return csvContent;
}
