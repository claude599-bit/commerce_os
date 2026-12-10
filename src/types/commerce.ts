export type BusinessRole = 'owner' | 'manager' | 'cashier' | 'stock_manager' | 'accountant';
export type PaymentMethod = 'cash' | 'mtn_momo' | 'orange_money' | 'bank_transfer' | 'card' | 'other';

export interface EffectivePermissions {
  role: BusinessRole;
  canViewDashboard: boolean;
  canManageCatalog: boolean;
  canSell: boolean;
  canGrantCredit: boolean;
  maxCreditXaf: number | null;
  maxDiscountPct: number;
  canVoidSale: boolean;
  canReceivePurchase: boolean;
  canAdjustStock: boolean;
  canRecordExpense: boolean;
  maxPettyCashExpenseXaf: number | null;
  canCloseAnyCashSession: boolean;
  canCloseOwnCashSession: boolean;
  canManageTeam: boolean;
  canExportReports: boolean;
  canConfigureBusiness: boolean;
  allowedBranchIds: string[] | null;
}

export interface Workspace {
  business: {
    id: string;
    name: string;
    legalName: string | null;
    businessType: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    city: string | null;
    currencyCode: string;
    timezone: string;
  };
  membership: {
    id: string;
    role: BusinessRole;
    status: string;
    permissionOverrides: Record<string, unknown>;
  };
  permissions: EffectivePermissions;
  settings: {
    businessId: string;
    allowNegativeStock: boolean;
    defaultDiscountLimit: string;
    requireCustomerForCredit: boolean;
    requireReasonForStockAdjustment: boolean;
    requireReasonForSaleVoid: boolean;
    receiptFooter: string | null;
  } | null;
  branches: Array<{
    id: string;
    code: string;
    name: string;
    city: string | null;
    isMain: boolean;
    isActive: boolean;
  }>;
  registers: Array<{
    id: string;
    branchId: string;
    code: string;
    name: string;
    isActive: boolean;
  }>;
}

export interface CatalogProduct {
  id: string;
  businessId: string;
  categoryId: string | null;
  sku: string | null;
  barcode: string | null;
  name: string;
  description: string | null;
  baseUnit: string;
  salePrice: string;
  purchaseCost: string;
  minStockQty: string;
  allowFractionalQty: boolean;
  isActive: boolean;
  archivedAt: string | null;
  updatedAt: string;
}

export interface StockBalance {
  id: string;
  branchId: string;
  productId: string;
  qtyOnHand: string;
  avgUnitCost: string;
}

export interface CustomerRecord {
  id: string;
  businessId: string;
  customerCode: string | null;
  fullName: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  creditLimit: string | null;
  notes: string | null;
  balanceDue: number;
}

export interface SupplierRecord {
  id: string;
  businessId: string;
  supplierCode: string | null;
  name: string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  balanceOwed: number;
}

export interface CashSessionSummary {
  session: {
    id: string;
    branchId: string;
    registerId: string;
    openedBy: string;
    closedBy: string | null;
    status: 'open' | 'closed' | 'reopened_for_review';
    openingFloat: string;
    expectedCash: string | null;
    countedCash: string | null;
    variance: string | null;
    openingNote: string | null;
    closingNote: string | null;
    openedAt: string;
    closedAt: string | null;
  };
  registerName: string;
  branchName: string;
  openedByName: string | null;
  cashInflows: number;
  cashOutflows: number;
  liveExpectedCash: number;
  movements: Array<{
    id: string;
    direction: 'inflow' | 'outflow';
    movementType: string;
    amount: string;
    reason: string | null;
    occurredAt: string;
  }>;
}

export interface DailyReportResponse {
  disclaimer: string;
  period: { from: string; to: string; branchId: string | null };
  kpis: {
    chiffreAffairesNet: number;
    salesCount: number;
    encaissementsTotal: number;
    encaissementsVentes: number;
    encaissementsCreances: number;
    cmv: number;
    margeBrute: number;
    depensesOperationnelles: number;
    retraitsProprietaire: number;
    resultatOperationnelEstimatif: number;
    nouvellesVentesCredit: number;
    achatsCreditPeriode: number;
    decaissementsFournisseurs: number;
    decaissementsRemboursements: number;
    totalCreancesClients: number;
    totalDettesFournisseurs: number;
  };
  paymentBreakdown: Array<{
    method: string;
    inflows: number;
    outflows: number;
    net: number;
  }>;
  openSessions: Array<{
    id: string;
    openingFloat: string;
    cashInflows: number;
    cashOutflows: number;
    liveExpectedCash: number;
    openedAt: string;
  }>;
  anomalies: {
    voidSalesCount: number;
    voidSales: Array<{ id: string; saleNo: string; grandTotal: string; voidReason: string | null; voidedAt: string | null }>;
    cashVariances: Array<{ id: string; variance: string | null; closingNote: string | null; closedAt: string | null }>;
    stockAdjustments: Array<{ id: string; movementType: string; qtyDelta: string; reason: string | null; occurredAt: string }>;
    syncConflictsCount: number;
    lowStockAlerts: Array<{ productId: string; name: string; sku: string | null; baseUnit: string; qtyOnHand: string; minStockQty: string }>;
  };
  dailySeries: Array<{
    date: string;
    salesTotal: number;
    collectionsTotal: number;
    salesCount: number;
  }>;
  recentAudits: Array<{
    id: string;
    action: string;
    entityType: string;
    reason: string | null;
    createdAt: string;
  }>;
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod | string, string> = {
  cash: 'Espèces',
  mtn_momo: 'MTN MoMo',
  orange_money: 'Orange Money',
  bank_transfer: 'Virement bancaire',
  card: 'Carte',
  other: 'Autre',
};

export const ROLE_LABELS: Record<BusinessRole, string> = {
  owner: 'Propriétaire',
  manager: 'Gérant',
  cashier: 'Caissier',
  stock_manager: 'Magasinier',
  accountant: 'Comptable',
};
