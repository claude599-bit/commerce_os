import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  auditLogs,
  businessBranches,
  businessMembershipBranches,
  businessMemberships,
  businessSettings,
  businesses,
  cashMovements,
  cashRegisters,
  cashSessions,
  customerLedgerEntries,
  customers,
  expenseCategories,
  expenses,
  payments,
  productCategories,
  products,
  purchaseItems,
  purchases,
  saleItems,
  sales,
  stockBalances,
  stockMovements,
  supplierLedgerEntries,
  suppliers,
  syncEvents,
  users,
} from './src/db/schema.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  BusinessValidationError,
  ConflictError,
  ForbiddenError,
  computeEffectivePermissions,
  getOrCreateUser,
  requireBusinessAccess,
  type BusinessRole,
} from './src/server/permissions.ts';
import {
  adjustStockSchema,
  closeCashSessionSchema,
  createBusinessSchema,
  createCustomerSchema,
  createExpenseSchema,
  createProductSchema,
  createSupplierSchema,
  customerPaymentSchema,
  inviteMemberSchema,
  openCashSessionSchema,
  postSaleSchema,
  receivePurchaseSchema,
  supplierPaymentSchema,
  syncBatchSchema,
  updateProductSchema,
  voidSaleSchema,
} from './src/server/validation.ts';
import {
  adjustStockTx,
  closeCashSessionTx,
  collectCustomerPaymentTx,
  createBusinessWithOwner,
  openCashSessionTx,
  paySupplierTx,
  postExpenseTx,
  postSaleTx,
  processSyncBatchTx,
  receivePurchaseTx,
  reopenCashSessionTx,
  voidSaleTx,
} from './src/server/services/transactions.ts';
import { exportCsvData, getDailyAndPeriodReport } from './src/server/services/reporting.ts';
import { toNumericString } from './src/lib/money.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

function sendError(res: express.Response, err: unknown) {
  if (err instanceof ForbiddenError) {
    res.status(403).json({ error: err.message, code: 'FORBIDDEN' });
    return;
  }
  if (err instanceof ConflictError) {
    res.status(409).json({ error: err.message, code: err.code });
    return;
  }
  if (err instanceof BusinessValidationError) {
    res.status(400).json({ error: err.message, code: err.code });
    return;
  }
  if (err && typeof err === 'object' && 'issues' in err) {
    const zErr = err as { issues: Array<{ message: string; path: (string | number)[] }> };
    res.status(400).json({
      error: zErr.issues[0]?.message || 'Données invalides.',
      code: 'VALIDATION_ERROR',
      issues: zErr.issues,
    });
    return;
  }
  console.error('API error:', err);
  res.status(500).json({ error: 'Erreur interne du serveur. Veuillez réessayer.' });
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'commerce-os', time: new Date().toISOString() });
});

// ---------------------------------------------------------------------------
// SESSION & WORKSPACE BOOTSTRAP
// ---------------------------------------------------------------------------
app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(
      req.user!.uid,
      req.user!.email || `${req.user!.uid}@user.local`,
      req.user!.name,
    );

    const memberships = await db
      .select({
        membership: businessMemberships,
        business: businesses,
      })
      .from(businessMemberships)
      .innerJoin(businesses, eq(businessMemberships.businessId, businesses.id))
      .where(
        and(
          eq(businessMemberships.userId, user.id),
          eq(businessMemberships.status, 'active'),
        ),
      );

    const enriched = await Promise.all(
      memberships.map(async ({ membership, business }) => {
        const branches = await db
          .select()
          .from(businessBranches)
          .where(eq(businessBranches.businessId, business.id));
        const registers = await db
          .select()
          .from(cashRegisters)
          .where(eq(cashRegisters.businessId, business.id));
        const [settings] = await db
          .select()
          .from(businessSettings)
          .where(eq(businessSettings.businessId, business.id));
        const permissions = computeEffectivePermissions(
          membership.role as BusinessRole,
          (membership.permissionOverrides || {}) as Record<string, unknown>,
          settings ? Number(settings.defaultDiscountLimit) : 10,
          null,
        );
        return {
          business,
          membership,
          permissions,
          settings,
          branches,
          registers,
        };
      }),
    );

    res.json({ user, workspaces: enriched });
  } catch (err) {
    sendError(res, err);
  }
});

// Create a new business (+ optional Cameroon demo seed)
app.post('/api/businesses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(
      req.user!.uid,
      req.user!.email || `${req.user!.uid}@user.local`,
      req.user!.name,
    );
    const parsed = createBusinessSchema.parse(req.body);
    const created = await createBusinessWithOwner(user.id, parsed);
    res.status(201).json(created);
  } catch (err) {
    sendError(res, err);
  }
});

// ---------------------------------------------------------------------------
// CATALOGUE, CATEGORIES & STOCK
// ---------------------------------------------------------------------------
app.get('/api/businesses/:bizId/catalog', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const bizId = String(req.params.bizId);
    const branchId = req.query.branchId ? String(req.query.branchId) : undefined;
    await requireBusinessAccess(user.id, bizId, branchId);

    const cats = await db
      .select()
      .from(productCategories)
      .where(eq(productCategories.businessId, bizId));
    const prods = await db
      .select()
      .from(products)
      .where(eq(products.businessId, bizId))
      .orderBy(products.name);
    const balances = await db
      .select()
      .from(stockBalances)
      .where(
        and(
          eq(stockBalances.businessId, bizId),
          ...(branchId ? [eq(stockBalances.branchId, branchId)] : []),
        ),
      );

    res.json({ categories: cats, products: prods, balances });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/businesses/:bizId/categories', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const bizId = String(req.params.bizId);
    const { permissions } = await requireBusinessAccess(user.id, bizId);
    if (!permissions.canManageCatalog) throw new ForbiddenError('Accès catalogue refusé.');

    const name = String(req.body?.name || '').trim();
    if (!name) throw new BusinessValidationError('Nom de catégorie requis.');
    const [cat] = await db
      .insert(productCategories)
      .values({ businessId: bizId, name })
      .returning();
    res.status(201).json(cat);
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/businesses/:bizId/products', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const bizId = String(req.params.bizId);
    const { permissions } = await requireBusinessAccess(user.id, bizId);
    if (!permissions.canManageCatalog) throw new ForbiddenError('Création de produit non autorisée.');

    const input = createProductSchema.parse(req.body);
    const result = await db.transaction(async (tx) => {
      const [prod] = await tx
        .insert(products)
        .values({
          businessId: bizId,
          categoryId: input.categoryId ?? null,
          sku: input.sku || null,
          barcode: input.barcode || null,
          name: input.name,
          description: input.description ?? null,
          baseUnit: input.baseUnit,
          salePrice: toNumericString(input.salePrice, 2),
          purchaseCost: toNumericString(input.purchaseCost, 4),
          minStockQty: toNumericString(input.minStockQty, 3),
          allowFractionalQty: input.allowFractionalQty,
          createdBy: user.id,
        })
        .returning();

      if (input.initialStockQty && input.initialStockQty > 0 && input.branchId) {
        await tx.insert(stockBalances).values({
          businessId: bizId,
          branchId: input.branchId,
          productId: prod.id,
          qtyOnHand: toNumericString(input.initialStockQty, 3),
          avgUnitCost: toNumericString(input.purchaseCost, 4),
        });
        await tx.insert(stockMovements).values({
          businessId: bizId,
          branchId: input.branchId,
          productId: prod.id,
          movementType: 'opening',
          qtyDelta: toNumericString(input.initialStockQty, 3),
          unitCost: toNumericString(input.purchaseCost, 4),
          referenceType: 'opening_balance',
          reason: 'Stock initial à la création',
          createdBy: user.id,
        });
      }

      await tx.insert(auditLogs).values({
        businessId: bizId,
        actorUserId: user.id,
        action: 'product.create',
        entityType: 'product',
        entityId: prod.id,
        changedFields: { name: prod.name, salePrice: prod.salePrice },
      });

      return prod;
    });

    res.status(201).json(result);
  } catch (err) {
    sendError(res, err);
  }
});

app.patch('/api/businesses/:bizId/products/:productId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const bizId = String(req.params.bizId);
    const productId = String(req.params.productId);
    const { permissions } = await requireBusinessAccess(user.id, bizId);
    if (!permissions.canManageCatalog) throw new ForbiddenError('Modification produit non autorisée.');

    const input = updateProductSchema.parse(req.body);
    const updateData: Record<string, unknown> = {
      updatedBy: user.id,
      updatedAt: new Date(),
    };
    if (input.name !== undefined) updateData.name = input.name;
    if (input.categoryId !== undefined) updateData.categoryId = input.categoryId;
    if (input.sku !== undefined) updateData.sku = input.sku;
    if (input.barcode !== undefined) updateData.barcode = input.barcode;
    if (input.baseUnit !== undefined) updateData.baseUnit = input.baseUnit;
    if (input.salePrice !== undefined) updateData.salePrice = toNumericString(input.salePrice, 2);
    if (input.purchaseCost !== undefined) updateData.purchaseCost = toNumericString(input.purchaseCost, 4);
    if (input.minStockQty !== undefined) updateData.minStockQty = toNumericString(input.minStockQty, 3);
    if (input.allowFractionalQty !== undefined) updateData.allowFractionalQty = input.allowFractionalQty;
    if (input.isActive !== undefined) {
      updateData.isActive = input.isActive;
      updateData.archivedAt = input.isActive ? null : new Date();
    }

    const [updated] = await db
      .update(products)
      .set(updateData)
      .where(and(eq(products.id, productId), eq(products.businessId, bizId)))
      .returning();

    if (!updated) throw new BusinessValidationError('Produit introuvable.');
    await db.insert(auditLogs).values({
      businessId: bizId,
      actorUserId: user.id,
      action: 'product.update',
      entityType: 'product',
      entityId: productId,
      changedFields: updateData,
    });
    res.json(updated);
  } catch (err) {
    sendError(res, err);
  }
});

app.get('/api/businesses/:bizId/stock-movements', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const bizId = String(req.params.bizId);
    await requireBusinessAccess(user.id, bizId);
    const rows = await db
      .select({
        movement: stockMovements,
        productName: products.name,
        baseUnit: products.baseUnit,
        actorName: users.fullName,
      })
      .from(stockMovements)
      .innerJoin(products, eq(stockMovements.productId, products.id))
      .leftJoin(users, eq(stockMovements.createdBy, users.id))
      .where(eq(stockMovements.businessId, bizId))
      .orderBy(desc(stockMovements.occurredAt))
      .limit(150);
    res.json({ movements: rows });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/businesses/:bizId/stock/adjust', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const input = adjustStockSchema.parse(req.body);
    const result = await adjustStockTx(user.id, String(req.params.bizId), input);
    res.status(201).json(result);
  } catch (err) {
    sendError(res, err);
  }
});

// ---------------------------------------------------------------------------
// SALES & POS
// ---------------------------------------------------------------------------
app.get('/api/businesses/:bizId/sales', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const bizId = String(req.params.bizId);
    const { permissions } = await requireBusinessAccess(user.id, bizId);

    const conds = [eq(sales.businessId, bizId)];
    if (!permissions.canViewDashboard) {
      conds.push(eq(sales.createdBy, user.id));
    }
    const list = await db
      .select({
        sale: sales,
        customerName: customers.fullName,
        cashierName: users.fullName,
      })
      .from(sales)
      .leftJoin(customers, eq(sales.customerId, customers.id))
      .leftJoin(users, eq(sales.createdBy, users.id))
      .where(and(...conds))
      .orderBy(desc(sales.saleDate))
      .limit(120);

    res.json({ sales: list });
  } catch (err) {
    sendError(res, err);
  }
});

app.get('/api/businesses/:bizId/sales/:saleId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const bizId = String(req.params.bizId);
    const saleId = String(req.params.saleId);
    await requireBusinessAccess(user.id, bizId);

    const [sale] = await db
      .select()
      .from(sales)
      .where(and(eq(sales.id, saleId), eq(sales.businessId, bizId)));
    if (!sale) throw new BusinessValidationError('Vente introuvable.');

    const items = await db
      .select()
      .from(saleItems)
      .where(and(eq(saleItems.businessId, bizId), eq(saleItems.saleId, saleId)));
    const pays = await db
      .select()
      .from(payments)
      .where(and(eq(payments.businessId, bizId), eq(payments.saleId, saleId)));
    const customer = sale.customerId
      ? (await db.select().from(customers).where(eq(customers.id, sale.customerId)))[0] ?? null
      : null;

    res.json({ sale, items, payments: pays, customer });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/businesses/:bizId/sales', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const input = postSaleSchema.parse(req.body);
    const result = await postSaleTx(user.id, String(req.params.bizId), input);
    res.status(result.deduplicated ? 200 : 201).json(result);
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/businesses/:bizId/sales/:saleId/void', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const input = voidSaleSchema.parse(req.body);
    const updated = await voidSaleTx(
      user.id,
      String(req.params.bizId),
      String(req.params.saleId),
      input,
    );
    res.json(updated);
  } catch (err) {
    sendError(res, err);
  }
});

// ---------------------------------------------------------------------------
// CUSTOMERS & CREDIT COLLECTIONS
// ---------------------------------------------------------------------------
app.get('/api/businesses/:bizId/customers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const bizId = String(req.params.bizId);
    await requireBusinessAccess(user.id, bizId);

    const list = await db
      .select()
      .from(customers)
      .where(eq(customers.businessId, bizId))
      .orderBy(customers.fullName);

    const ledger = await db
      .select({
        customerId: customerLedgerEntries.customerId,
        debit: sql<string>`COALESCE(SUM(${customerLedgerEntries.debit}), 0)`,
        credit: sql<string>`COALESCE(SUM(${customerLedgerEntries.credit}), 0)`,
      })
      .from(customerLedgerEntries)
      .where(eq(customerLedgerEntries.businessId, bizId))
      .groupBy(customerLedgerEntries.customerId);

    const balMap = new Map(ledger.map((l) => [l.customerId, Number(l.debit) - Number(l.credit)]));
    res.json({
      customers: list.map((c) => ({
        ...c,
        balanceDue: balMap.get(c.id) ?? 0,
      })),
    });
  } catch (err) {
    sendError(res, err);
  }
});

app.get('/api/businesses/:bizId/customers/:customerId/ledger', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const bizId = String(req.params.bizId);
    const custId = String(req.params.customerId);
    await requireBusinessAccess(user.id, bizId);

    const entries = await db
      .select()
      .from(customerLedgerEntries)
      .where(
        and(
          eq(customerLedgerEntries.businessId, bizId),
          eq(customerLedgerEntries.customerId, custId),
        ),
      )
      .orderBy(desc(customerLedgerEntries.createdAt));

    const openSales = await db
      .select()
      .from(sales)
      .where(
        and(
          eq(sales.businessId, bizId),
          eq(sales.customerId, custId),
          eq(sales.status, 'posted'),
        ),
      )
      .orderBy(desc(sales.saleDate));

    res.json({ entries, sales: openSales });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/businesses/:bizId/customers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const bizId = String(req.params.bizId);
    await requireBusinessAccess(user.id, bizId);
    const input = createCustomerSchema.parse(req.body);
    const code = `CLI-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const [created] = await db
      .insert(customers)
      .values({
        businessId: bizId,
        customerCode: code,
        fullName: input.fullName,
        phone: input.phone || null,
        email: input.email || null,
        address: input.address || null,
        creditLimit: input.creditLimit !== null && input.creditLimit !== undefined ? toNumericString(input.creditLimit, 2) : null,
        notes: input.notes || null,
        createdBy: user.id,
      })
      .returning();
    res.status(201).json({ ...created, balanceDue: 0 });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/businesses/:bizId/payments/customer', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const input = customerPaymentSchema.parse(req.body);
    const result = await collectCustomerPaymentTx(user.id, String(req.params.bizId), input);
    res.status(result.deduplicated ? 200 : 201).json(result);
  } catch (err) {
    sendError(res, err);
  }
});

// ---------------------------------------------------------------------------
// SUPPLIERS & PURCHASES
// ---------------------------------------------------------------------------
app.get('/api/businesses/:bizId/suppliers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const bizId = String(req.params.bizId);
    await requireBusinessAccess(user.id, bizId);

    const list = await db
      .select()
      .from(suppliers)
      .where(eq(suppliers.businessId, bizId))
      .orderBy(suppliers.name);

    const ledger = await db
      .select({
        supplierId: supplierLedgerEntries.supplierId,
        debit: sql<string>`COALESCE(SUM(${supplierLedgerEntries.debit}), 0)`,
        credit: sql<string>`COALESCE(SUM(${supplierLedgerEntries.credit}), 0)`,
      })
      .from(supplierLedgerEntries)
      .where(eq(supplierLedgerEntries.businessId, bizId))
      .groupBy(supplierLedgerEntries.supplierId);

    const balMap = new Map(ledger.map((l) => [l.supplierId, Number(l.credit) - Number(l.debit)]));
    res.json({
      suppliers: list.map((s) => ({
        ...s,
        balanceOwed: balMap.get(s.id) ?? 0,
      })),
    });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/businesses/:bizId/suppliers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const bizId = String(req.params.bizId);
    const { permissions } = await requireBusinessAccess(user.id, bizId);
    if (!permissions.canReceivePurchase && !permissions.canViewDashboard) {
      throw new ForbiddenError('Création de fournisseur non autorisée.');
    }
    const input = createSupplierSchema.parse(req.body);
    const code = `FRN-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const [created] = await db
      .insert(suppliers)
      .values({
        businessId: bizId,
        supplierCode: code,
        name: input.name,
        contactName: input.contactName || null,
        phone: input.phone || null,
        email: input.email || null,
        address: input.address || null,
        notes: input.notes || null,
        createdBy: user.id,
      })
      .returning();
    res.status(201).json({ ...created, balanceOwed: 0 });
  } catch (err) {
    sendError(res, err);
  }
});

app.get('/api/businesses/:bizId/purchases', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const bizId = String(req.params.bizId);
    await requireBusinessAccess(user.id, bizId);

    const list = await db
      .select({
        purchase: purchases,
        supplierName: suppliers.name,
      })
      .from(purchases)
      .leftJoin(suppliers, eq(purchases.supplierId, suppliers.id))
      .where(eq(purchases.businessId, bizId))
      .orderBy(desc(purchases.purchaseDate))
      .limit(100);

    res.json({ purchases: list });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/businesses/:bizId/purchases', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const input = receivePurchaseSchema.parse(req.body);
    const result = await receivePurchaseTx(user.id, String(req.params.bizId), input);
    res.status(result.deduplicated ? 200 : 201).json(result);
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/businesses/:bizId/payments/supplier', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const input = supplierPaymentSchema.parse(req.body);
    const result = await paySupplierTx(user.id, String(req.params.bizId), input);
    res.status(result.deduplicated ? 200 : 201).json(result);
  } catch (err) {
    sendError(res, err);
  }
});

// ---------------------------------------------------------------------------
// EXPENSES
// ---------------------------------------------------------------------------
app.get('/api/businesses/:bizId/expenses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const bizId = String(req.params.bizId);
    await requireBusinessAccess(user.id, bizId);

    const categories = await db
      .select()
      .from(expenseCategories)
      .where(eq(expenseCategories.businessId, bizId));
    const list = await db
      .select({
        expense: expenses,
        categoryName: expenseCategories.name,
        kind: expenseCategories.kind,
        actorName: users.fullName,
      })
      .from(expenses)
      .innerJoin(expenseCategories, eq(expenses.categoryId, expenseCategories.id))
      .leftJoin(users, eq(expenses.createdBy, users.id))
      .where(eq(expenses.businessId, bizId))
      .orderBy(desc(expenses.expenseDate))
      .limit(120);

    res.json({ categories, expenses: list });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/businesses/:bizId/expenses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const input = createExpenseSchema.parse(req.body);
    const created = await postExpenseTx(user.id, String(req.params.bizId), input);
    res.status(201).json(created);
  } catch (err) {
    sendError(res, err);
  }
});

// ---------------------------------------------------------------------------
// CASH SESSIONS
// ---------------------------------------------------------------------------
app.get('/api/businesses/:bizId/cash-sessions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const bizId = String(req.params.bizId);
    const { permissions } = await requireBusinessAccess(user.id, bizId);

    const conds = [eq(cashSessions.businessId, bizId)];
    if (!permissions.canViewDashboard) {
      conds.push(eq(cashSessions.openedBy, user.id));
    }

    const list = await db
      .select({
        session: cashSessions,
        registerName: cashRegisters.name,
        branchName: businessBranches.name,
        openedByName: users.fullName,
      })
      .from(cashSessions)
      .innerJoin(cashRegisters, eq(cashSessions.registerId, cashRegisters.id))
      .innerJoin(businessBranches, eq(cashSessions.branchId, businessBranches.id))
      .leftJoin(users, eq(cashSessions.openedBy, users.id))
      .where(and(...conds))
      .orderBy(desc(cashSessions.openedAt))
      .limit(60);

    // Enrich with live cash movement sums
    const enriched = await Promise.all(
      list.map(async (row) => {
        const movs = await db
          .select()
          .from(cashMovements)
          .where(eq(cashMovements.cashSessionId, row.session.id))
          .orderBy(desc(cashMovements.occurredAt));
        let inflows = 0;
        let outflows = 0;
        for (const m of movs) {
          if (m.direction === 'inflow') inflows += Number(m.amount);
          else outflows += Number(m.amount);
        }
        const liveExpectedCash = Number(row.session.openingFloat) + inflows - outflows;
        return {
          ...row,
          cashInflows: inflows,
          cashOutflows: outflows,
          liveExpectedCash,
          movements: movs,
        };
      }),
    );

    res.json({ sessions: enriched });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/businesses/:bizId/cash-sessions/open', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const input = openCashSessionSchema.parse(req.body);
    const sess = await openCashSessionTx(user.id, String(req.params.bizId), input);
    res.status(201).json(sess);
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/businesses/:bizId/cash-sessions/:sessionId/close', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const input = closeCashSessionSchema.parse(req.body);
    const closed = await closeCashSessionTx(
      user.id,
      String(req.params.bizId),
      String(req.params.sessionId),
      input,
    );
    res.json(closed);
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/businesses/:bizId/cash-sessions/:sessionId/reopen', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const reason = String(req.body?.reason || '');
    const reopened = await reopenCashSessionTx(
      user.id,
      String(req.params.bizId),
      String(req.params.sessionId),
      reason,
    );
    res.json(reopened);
  } catch (err) {
    sendError(res, err);
  }
});

// ---------------------------------------------------------------------------
// TEAM, AUDIT, SETTINGS & BRANCHES
// ---------------------------------------------------------------------------
app.get('/api/businesses/:bizId/team', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const bizId = String(req.params.bizId);
    const { permissions } = await requireBusinessAccess(user.id, bizId);
    if (!permissions.canManageTeam && !permissions.canViewDashboard) {
      throw new ForbiddenError('Accès à l’équipe non autorisé.');
    }

    const members = await db
      .select({
        membership: businessMemberships,
        user: users,
      })
      .from(businessMemberships)
      .leftJoin(users, eq(businessMemberships.userId, users.id))
      .where(eq(businessMemberships.businessId, bizId))
      .orderBy(businessMemberships.createdAt);

    const audits = await db
      .select({
        log: auditLogs,
        actorName: users.fullName,
        actorEmail: users.email,
      })
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.actorUserId, users.id))
      .where(eq(auditLogs.businessId, bizId))
      .orderBy(desc(auditLogs.createdAt))
      .limit(100);

    const syncs = await db
      .select()
      .from(syncEvents)
      .where(eq(syncEvents.businessId, bizId))
      .orderBy(desc(syncEvents.receivedAt))
      .limit(50);

    res.json({ members, audits, syncEvents: syncs });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/businesses/:bizId/team/invite', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const bizId = String(req.params.bizId);
    const { permissions } = await requireBusinessAccess(user.id, bizId);
    if (!permissions.canManageTeam) {
      throw new ForbiddenError('Vous n’êtes pas autorisé à inviter des employés.');
    }

    const input = inviteMemberSchema.parse(req.body);
    const normalizedEmail = input.email.toLowerCase();

    // Check if user already exists in users table
    const [existingUser] = await db.select().from(users).where(eq(users.email, normalizedEmail));

    const [created] = await db
      .insert(businessMemberships)
      .values({
        businessId: bizId,
        userId: existingUser ? existingUser.id : null,
        invitedEmail: normalizedEmail,
        invitedPhone: input.phone || null,
        invitedName: input.fullName || normalizedEmail.split('@')[0],
        role: input.role,
        status: existingUser ? 'active' : 'invited',
        invitedBy: user.id,
        invitedAt: new Date(),
        acceptedAt: existingUser ? new Date() : null,
        permissionOverrides: input.permissionOverrides ?? {},
      })
      .returning();

    if (input.branchIds && input.branchIds.length > 0) {
      await db.insert(businessMembershipBranches).values(
        input.branchIds.map((branchId) => ({
          businessId: bizId,
          membershipId: created.id,
          branchId,
        })),
      );
    }

    await db.insert(auditLogs).values({
      businessId: bizId,
      actorUserId: user.id,
      action: 'team.invite',
      entityType: 'membership',
      entityId: created.id,
      changedFields: { email: normalizedEmail, role: input.role, status: created.status },
    });

    res.status(201).json(created);
  } catch (err) {
    sendError(res, err);
  }
});

app.patch('/api/businesses/:bizId/team/:membershipId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const bizId = String(req.params.bizId);
    const membershipId = String(req.params.membershipId);
    const { permissions } = await requireBusinessAccess(user.id, bizId);
    if (!permissions.canManageTeam) {
      throw new ForbiddenError('Modification d’équipe non autorisée.');
    }

    const [target] = await db
      .select()
      .from(businessMemberships)
      .where(and(eq(businessMemberships.id, membershipId), eq(businessMemberships.businessId, bizId)));
    if (!target) throw new BusinessValidationError('Membre introuvable.');
    if (target.role === 'owner') {
      throw new ForbiddenError('Le compte propriétaire ne peut pas être suspendu.');
    }

    const updateFields: Record<string, unknown> = { updatedAt: new Date() };
    if (req.body?.role) updateFields.role = req.body.role;
    if (req.body?.status) {
      updateFields.status = req.body.status;
      if (req.body.status === 'suspended') updateFields.suspendedAt = new Date();
    }
    if (req.body?.permissionOverrides) {
      updateFields.permissionOverrides = req.body.permissionOverrides;
    }

    const [updated] = await db
      .update(businessMemberships)
      .set(updateFields)
      .where(eq(businessMemberships.id, membershipId))
      .returning();

    await db.insert(auditLogs).values({
      businessId: bizId,
      actorUserId: user.id,
      action: 'team.update',
      entityType: 'membership',
      entityId: membershipId,
      changedFields: updateFields,
    });

    res.json(updated);
  } catch (err) {
    sendError(res, err);
  }
});

app.patch('/api/businesses/:bizId/settings', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const bizId = String(req.params.bizId);
    const { permissions } = await requireBusinessAccess(user.id, bizId);
    if (!permissions.canConfigureBusiness) {
      throw new ForbiddenError('Seul le propriétaire peut modifier les paramètres de l’entreprise.');
    }

    const patch: Record<string, unknown> = { updatedBy: user.id, updatedAt: new Date() };
    if (typeof req.body?.allowNegativeStock === 'boolean') patch.allowNegativeStock = req.body.allowNegativeStock;
    if (req.body?.defaultDiscountLimit !== undefined) patch.defaultDiscountLimit = toNumericString(req.body.defaultDiscountLimit, 2);
    if (typeof req.body?.requireCustomerForCredit === 'boolean') patch.requireCustomerForCredit = req.body.requireCustomerForCredit;
    if (typeof req.body?.receiptFooter === 'string') patch.receiptFooter = req.body.receiptFooter;

    const [updated] = await db
      .update(businessSettings)
      .set(patch)
      .where(eq(businessSettings.businessId, bizId))
      .returning();

    await db.insert(auditLogs).values({
      businessId: bizId,
      actorUserId: user.id,
      action: 'settings.update',
      entityType: 'business_settings',
      entityId: bizId,
      changedFields: patch,
    });

    res.json(updated);
  } catch (err) {
    sendError(res, err);
  }
});

// ---------------------------------------------------------------------------
// OFFLINE SYNC & REPORTS & EXPORTS
// ---------------------------------------------------------------------------
app.post('/api/businesses/:bizId/sync/events', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const input = syncBatchSchema.parse(req.body);
    const results = await processSyncBatchTx(user.id, String(req.params.bizId), input);
    res.json({ results });
  } catch (err) {
    sendError(res, err);
  }
});

app.get('/api/businesses/:bizId/reports/daily', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const bizId = String(req.params.bizId);
    const branchId = req.query.branchId ? String(req.query.branchId) : undefined;
    const { permissions } = await requireBusinessAccess(user.id, bizId, branchId);
    if (!permissions.canViewDashboard) {
      throw new ForbiddenError('Tableau de bord réservé aux rôles autorisés.');
    }

    const now = new Date();
    const fromDate = req.query.from
      ? new Date(String(req.query.from))
      : new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const toDate = req.query.to
      ? new Date(String(req.query.to))
      : new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const report = await getDailyAndPeriodReport(user.id, bizId, {
      branchId,
      fromDate,
      toDate,
    });
    res.json(report);
  } catch (err) {
    sendError(res, err);
  }
});

app.get('/api/businesses/:bizId/exports/:type', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '', req.user!.name);
    const bizId = String(req.params.bizId);
    const type = String(req.params.type) as 'sales' | 'products' | 'customers' | 'movements';
    if (!['sales', 'products', 'customers', 'movements'].includes(type)) {
      throw new BusinessValidationError('Type d’export invalide.');
    }
    const csv = await exportCsvData(user.id, bizId, type);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="commerce-os-${type}.csv"`);
    res.send(csv);
  } catch (err) {
    sendError(res, err);
  }
});

// ---------------------------------------------------------------------------
// VITE DEV MIDDLEWARE / STATIC SERVING
// ---------------------------------------------------------------------------
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const httpServer = http.createServer(app);

  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        ws: { server: httpServer },
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`COMMERCE OS server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
