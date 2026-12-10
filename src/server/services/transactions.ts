import crypto from 'node:crypto';
import { and, asc, desc, eq, gt, inArray, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  auditLogs,
  businessBranches,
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
  paymentAllocations,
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
  supplierPaymentAllocations,
  suppliers,
  syncEvents,
} from '../../db/schema.ts';
import { Decimal, roundCost, roundQty, roundXAF, toNumericString } from '../../lib/money.ts';
import {
  BusinessValidationError,
  ConflictError,
  ForbiddenError,
  requireBusinessAccess,
} from '../permissions.ts';
import type {
  adjustStockSchema,
  closeCashSessionSchema,
  createBusinessSchema,
  createExpenseSchema,
  customerPaymentSchema,
  openCashSessionSchema,
  postSaleSchema,
  receivePurchaseSchema,
  supplierPaymentSchema,
  syncBatchSchema,
  voidSaleSchema,
} from '../validation.ts';
import type { z } from 'zod';

function docNo(prefix: string): string {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${y}${m}${d}-${rand}`;
}

export async function createBusinessWithOwner(
  userId: string,
  input: z.infer<typeof createBusinessSchema>,
) {
  return db.transaction(async (tx) => {
    const [biz] = await tx
      .insert(businesses)
      .values({
        ownerUserId: userId,
        name: input.name,
        legalName: input.legalName || null,
        businessType: input.businessType || 'Commerce de proximité',
        phone: input.phone || null,
        email: input.email || null,
        address: input.address || null,
        city: input.city || 'Yaoundé',
        countryCode: 'CM',
        currencyCode: 'XAF',
        timezone: 'Africa/Douala',
      })
      .returning();

    await tx.insert(businessMemberships).values({
      businessId: biz.id,
      userId,
      role: 'owner',
      status: 'active',
      acceptedAt: new Date(),
    });

    const [branch] = await tx
      .insert(businessBranches)
      .values({
        businessId: biz.id,
        code: 'BR-01',
        name: input.branchName,
        phone: input.phone || null,
        address: input.address || null,
        city: input.city || 'Yaoundé',
        isMain: true,
        isActive: true,
      })
      .returning();

    const [register] = await tx
      .insert(cashRegisters)
      .values({
        businessId: biz.id,
        branchId: branch.id,
        code: 'CAISSE-01',
        name: input.registerName,
        isActive: true,
      })
      .returning();

    await tx.insert(businessSettings).values({
      businessId: biz.id,
      allowNegativeStock: false,
      defaultDiscountLimit: '10.00',
      requireCustomerForCredit: true,
      requireReasonForStockAdjustment: true,
      requireReasonForSaleVoid: true,
      receiptFooter: `${biz.name} · Merci de votre confiance`,
      updatedBy: userId,
    });

    // Standard Cameroonian shop expense categories
    const defaultCategories = [
      { name: 'Loyer & charges boutique', kind: 'operating' as const },
      { name: 'Électricité ENEO / Eau Camwater', kind: 'operating' as const },
      { name: 'Transport & manutention', kind: 'operating' as const },
      { name: 'Téléphone / Internet / MTN & Orange', kind: 'operating' as const },
      { name: 'Petite caisse & entretien', kind: 'operating' as const },
      { name: 'Retrait propriétaire', kind: 'owner_withdrawal' as const },
    ];
    const insertedExpenseCats = await tx
      .insert(expenseCategories)
      .values(
        defaultCategories.map((c) => ({
          businessId: biz.id,
          name: c.name,
          kind: c.kind,
        })),
      )
      .returning();

    if (input.seedDemo) {
      await seedCameroonDemoData(tx, biz.id, branch.id, register.id, userId, insertedExpenseCats);
    }

    await tx.insert(auditLogs).values({
      businessId: biz.id,
      actorUserId: userId,
      action: 'business.create',
      entityType: 'business',
      entityId: biz.id,
      changedFields: { name: biz.name, branch: branch.name, seeded: input.seedDemo },
    });

    return { business: biz, branch, register };
  });
}

async function seedCameroonDemoData(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  businessId: string,
  branchId: string,
  registerId: string,
  userId: string,
  expCats: Array<typeof expenseCategories.$inferSelect>,
) {
  const catNames = ['Alimentation & Riz', 'Boissons & Eaux', 'Huiles & Condiments', 'Hygiène & Maison', 'Gaz & Divers'];
  const cats = await tx
    .insert(productCategories)
    .values(catNames.map((name) => ({ businessId, name })))
    .returning();

  const catMap = new Map(cats.map((c) => [c.name, c.id]));

  const demoProducts = [
    { sku: 'RIZ-25', barcode: '618100001001', name: 'Riz Parfumé Bijou 25 kg', cat: 'Alimentation & Riz', unit: 'sac', price: 14500, cost: 12800, qty: 18, min: 5 },
    { sku: 'HUI-1L', barcode: '618100001002', name: 'Huile Mayor 1L', cat: 'Huiles & Condiments', unit: 'bouteille', price: 1350, cost: 1120, qty: 42, min: 10 },
    { sku: 'SUC-1K', barcode: '618100001003', name: 'Sucre Sosucam 1 kg', cat: 'Alimentation & Riz', unit: 'paquet', price: 900, cost: 750, qty: 35, min: 10 },
    { sku: 'EAU-15', barcode: '618100001004', name: 'Eau Minérale Tangui 1.5L (pack 6)', cat: 'Boissons & Eaux', unit: 'pack', price: 2100, cost: 1750, qty: 24, min: 8 },
    { sku: 'JUS-1L', barcode: '618100001005', name: 'Top Grenadine 1L', cat: 'Boissons & Eaux', unit: 'bouteille', price: 650, cost: 480, qty: 48, min: 12 },
    { sku: 'SAV-AZ', barcode: '618100001006', name: 'Savon Azur 400g', cat: 'Hygiène & Maison', unit: 'morceau', price: 450, cost: 340, qty: 60, min: 15 },
    { sku: 'LAI-ND', barcode: '618100001007', name: 'Lait Nido Boîte 400g', cat: 'Alimentation & Riz', unit: 'boîte', price: 2450, cost: 2050, qty: 4, min: 6 },
    { sku: 'CUB-MG', barcode: '618100001008', name: 'Cube Maggi Tablette (boîte)', cat: 'Huiles & Condiments', unit: 'boîte', price: 1100, cost: 880, qty: 28, min: 8 },
    { sku: 'GAZ-12', barcode: '618100001009', name: 'Recharge Gaz SCTM 12.5 kg', cat: 'Gaz & Divers', unit: 'bouteille', price: 6500, cost: 5900, qty: 7, min: 3 },
    { sku: 'FAR-1K', barcode: '618100001010', name: 'Farine de Blé 1 kg', cat: 'Alimentation & Riz', unit: 'paquet', price: 750, cost: 600, qty: 3, min: 8 },
  ];

  const insertedProds = await tx
    .insert(products)
    .values(
      demoProducts.map((p) => ({
        businessId,
        categoryId: catMap.get(p.cat) ?? null,
        sku: p.sku,
        barcode: p.barcode,
        name: p.name,
        baseUnit: p.unit,
        salePrice: toNumericString(p.price, 2),
        purchaseCost: toNumericString(p.cost, 4),
        minStockQty: toNumericString(p.min, 3),
        createdBy: userId,
      })),
    )
    .returning();

  for (let i = 0; i < insertedProds.length; i++) {
    const prod = insertedProds[i];
    const spec = demoProducts[i];
    await tx.insert(stockBalances).values({
      businessId,
      branchId,
      productId: prod.id,
      qtyOnHand: toNumericString(spec.qty, 3),
      avgUnitCost: toNumericString(spec.cost, 4),
    });
    await tx.insert(stockMovements).values({
      businessId,
      branchId,
      productId: prod.id,
      movementType: 'opening',
      qtyDelta: toNumericString(spec.qty, 3),
      unitCost: toNumericString(spec.cost, 4),
      referenceType: 'opening_balance',
      reason: 'Stock initial de démarrage',
      createdBy: userId,
    });
  }

  const demoCustomers = await tx
    .insert(customers)
    .values([
      { businessId, customerCode: 'CLI-001', fullName: 'Maman Rosine (Restaurant Mvog-Mbi)', phone: '+237 677 45 12 89', address: 'Mvog-Mbi, Yaoundé', creditLimit: '150000.00', createdBy: userId },
      { businessId, customerCode: 'CLI-002', fullName: 'Jean-Paul Mbarga', phone: '+237 699 31 08 44', address: 'Bastos, Yaoundé', creditLimit: '50000.00', createdBy: userId },
      { businessId, customerCode: 'CLI-003', fullName: 'Établissement Essomba & Fils', phone: '+237 655 18 90 22', address: 'Mokolo, Yaoundé', creditLimit: '250000.00', createdBy: userId },
    ])
    .returning();

  const demoSuppliers = await tx
    .insert(suppliers)
    .values([
      { businessId, supplierCode: 'FRN-001', name: 'SABC Distribution Centre', contactName: 'M. Atangana', phone: '+237 670 11 22 33', address: 'Zone Industrielle Yaoundé', createdBy: userId },
      { businessId, supplierCode: 'FRN-002', name: 'Comptoir Grossiste Mokolo', contactName: 'Mme Nguemo', phone: '+237 694 55 66 77', address: 'Marché Mokolo', createdBy: userId },
    ])
    .returning();

  // Open an active cash session with 25 000 FCFA float
  const [session] = await tx
    .insert(cashSessions)
    .values({
      businessId,
      branchId,
      registerId,
      openedBy: userId,
      status: 'open',
      openingFloat: '25000.00',
      openingNote: 'Fonds de caisse du matin',
    })
    .returning();

  // Sample Cash + MoMo sale today
  const p0 = insertedProds[0]; // Riz 14500
  const p1 = insertedProds[1]; // Huile 1350
  const [sale1] = await tx
    .insert(sales)
    .values({
      businessId,
      branchId,
      saleNo: docNo('VNT'),
      customerId: demoCustomers[1].id,
      cashSessionId: session.id,
      status: 'posted',
      subtotal: '17200.00',
      discountTotal: '0.00',
      taxTotal: '0.00',
      grandTotal: '17200.00',
      paidTotal: '17200.00',
      balanceDue: '0.00',
      createdBy: userId,
      postedBy: userId,
      postedAt: new Date(),
    })
    .returning();

  await tx.insert(saleItems).values([
    {
      businessId,
      saleId: sale1.id,
      productId: p0.id,
      productNameSnapshot: p0.name,
      skuSnapshot: p0.sku,
      quantity: '1.000',
      unitSnapshot: p0.baseUnit,
      unitPrice: '14500.00',
      discountAmount: '0.00',
      unitCostSnapshot: '12800.0000',
      lineTotal: '14500.00',
    },
    {
      businessId,
      saleId: sale1.id,
      productId: p1.id,
      productNameSnapshot: p1.name,
      skuSnapshot: p1.sku,
      quantity: '2.000',
      unitSnapshot: p1.baseUnit,
      unitPrice: '1350.00',
      discountAmount: '0.00',
      unitCostSnapshot: '1120.0000',
      lineTotal: '2700.00',
    },
  ]);

  const [payCash] = await tx
    .insert(payments)
    .values({
      businessId,
      branchId,
      cashSessionId: session.id,
      direction: 'inflow',
      purpose: 'sale_payment',
      method: 'cash',
      amount: '10000.00',
      saleId: sale1.id,
      customerId: demoCustomers[1].id,
      createdBy: userId,
    })
    .returning();

  await tx.insert(payments).values({
    businessId,
    branchId,
    direction: 'inflow',
    purpose: 'sale_payment',
    method: 'mtn_momo',
    amount: '7200.00',
    externalReference: 'MOMO-88421',
    saleId: sale1.id,
    customerId: demoCustomers[1].id,
    createdBy: userId,
  });

  await tx.insert(cashMovements).values({
    businessId,
    branchId,
    cashSessionId: session.id,
    direction: 'inflow',
    movementType: 'sale_payment',
    amount: '10000.00',
    paymentId: payCash.id,
    referenceType: 'sale',
    referenceId: sale1.id,
    createdBy: userId,
  });

  // Sample credit sale for Maman Rosine (30 000 FCFA credit balance)
  const p2 = insertedProds[3]; // Eau pack 2100
  const [sale2] = await tx
    .insert(sales)
    .values({
      businessId,
      branchId,
      saleNo: docNo('VNT'),
      customerId: demoCustomers[0].id,
      cashSessionId: session.id,
      status: 'posted',
      subtotal: '31100.00',
      discountTotal: '0.00',
      taxTotal: '0.00',
      grandTotal: '31100.00',
      paidTotal: '11100.00',
      balanceDue: '20000.00',
      note: 'Livraison restaurant midi - solde fin de semaine',
      createdBy: userId,
      postedBy: userId,
      postedAt: new Date(),
    })
    .returning();

  await tx.insert(saleItems).values([
    {
      businessId,
      saleId: sale2.id,
      productId: p0.id,
      productNameSnapshot: p0.name,
      skuSnapshot: p0.sku,
      quantity: '2.000',
      unitSnapshot: p0.baseUnit,
      unitPrice: '14500.00',
      discountAmount: '0.00',
      unitCostSnapshot: '12800.0000',
      lineTotal: '29000.00',
    },
    {
      businessId,
      saleId: sale2.id,
      productId: p2.id,
      productNameSnapshot: p2.name,
      skuSnapshot: p2.sku,
      quantity: '1.000',
      unitSnapshot: p2.baseUnit,
      unitPrice: '2100.00',
      discountAmount: '0.00',
      unitCostSnapshot: '1750.0000',
      lineTotal: '2100.00',
    },
  ]);

  const [pay2] = await tx
    .insert(payments)
    .values({
      businessId,
      branchId,
      cashSessionId: session.id,
      direction: 'inflow',
      purpose: 'sale_payment',
      method: 'cash',
      amount: '11100.00',
      saleId: sale2.id,
      customerId: demoCustomers[0].id,
      createdBy: userId,
    })
    .returning();

  await tx.insert(paymentAllocations).values({
    businessId,
    paymentId: pay2.id,
    saleId: sale2.id,
    amount: '11100.00',
  });

  await tx.insert(cashMovements).values({
    businessId,
    branchId,
    cashSessionId: session.id,
    direction: 'inflow',
    movementType: 'sale_payment',
    amount: '11100.00',
    paymentId: pay2.id,
    referenceType: 'sale',
    referenceId: sale2.id,
    createdBy: userId,
  });

  await tx.insert(customerLedgerEntries).values([
    {
      businessId,
      customerId: demoCustomers[0].id,
      entryType: 'sale_debit',
      sourceType: 'sale',
      sourceId: sale2.id,
      debit: '31100.00',
      credit: '0.00',
      note: `Vente ${sale2.saleNo}`,
      createdBy: userId,
    },
    {
      businessId,
      customerId: demoCustomers[0].id,
      entryType: 'payment_credit',
      sourceType: 'payment',
      sourceId: pay2.id,
      debit: '0.00',
      credit: '11100.00',
      note: `Acompte vente ${sale2.saleNo}`,
      createdBy: userId,
    },
  ]);

  // Sample supplier purchase with 40% paid (60% debt)
  const [purch] = await tx
    .insert(purchases)
    .values({
      businessId,
      branchId,
      supplierId: demoSuppliers[0].id,
      purchaseNo: docNo('ACH'),
      supplierInvoiceNo: 'FAC-SABC-904',
      status: 'posted',
      subtotal: '50000.00',
      grandTotal: '50000.00',
      paidTotal: '20000.00',
      balanceDue: '30000.00',
      createdBy: userId,
      receivedBy: userId,
      receivedAt: new Date(),
      postedAt: new Date(),
    })
    .returning();

  await tx.insert(purchaseItems).values({
    businessId,
    purchaseId: purch.id,
    productId: p2.id,
    productNameSnapshot: p2.name,
    quantityReceived: '20.000',
    unitSnapshot: p2.baseUnit,
    unitCost: '1750.0000',
    lineTotal: '35000.00',
  });

  const [suppPay] = await tx
    .insert(payments)
    .values({
      businessId,
      branchId,
      direction: 'outflow',
      purpose: 'purchase_payment',
      method: 'orange_money',
      amount: '20000.00',
      externalReference: 'OM-55201',
      purchaseId: purch.id,
      supplierId: demoSuppliers[0].id,
      createdBy: userId,
    })
    .returning();

  await tx.insert(supplierPaymentAllocations).values({
    businessId,
    paymentId: suppPay.id,
    purchaseId: purch.id,
    amount: '20000.00',
  });

  await tx.insert(supplierLedgerEntries).values([
    {
      businessId,
      supplierId: demoSuppliers[0].id,
      entryType: 'purchase_credit',
      sourceType: 'purchase',
      sourceId: purch.id,
      debit: '0.00',
      credit: '50000.00',
      note: `Achat ${purch.purchaseNo}`,
      createdBy: userId,
    },
    {
      businessId,
      supplierId: demoSuppliers[0].id,
      entryType: 'payment_debit',
      sourceType: 'payment',
      sourceId: suppPay.id,
      debit: '20000.00',
      credit: '0.00',
      note: `Règlement partiel ${purch.purchaseNo}`,
      createdBy: userId,
    },
  ]);

  // Sample operating expense
  if (expCats[2]) {
    const [exp] = await tx
      .insert(expenses)
      .values({
        businessId,
        branchId,
        categoryId: expCats[2].id,
        cashSessionId: session.id,
        expenseNo: docNo('DEP'),
        title: 'Transport pousse-pousse livraison sacs riz',
        amount: '2500.00',
        paymentMethod: 'cash',
        createdBy: userId,
      })
      .returning();

    const [expPay] = await tx
      .insert(payments)
      .values({
        businessId,
        branchId,
        cashSessionId: session.id,
        direction: 'outflow',
        purpose: 'expense_payment',
        method: 'cash',
        amount: '2500.00',
        expenseId: exp.id,
        createdBy: userId,
      })
      .returning();

    await tx.insert(cashMovements).values({
      businessId,
      branchId,
      cashSessionId: session.id,
      direction: 'outflow',
      movementType: 'expense_payment',
      amount: '2500.00',
      paymentId: expPay.id,
      expenseId: exp.id,
      referenceType: 'expense',
      referenceId: exp.id,
      createdBy: userId,
    });
  }
}

export async function postSaleTx(
  userId: string,
  businessId: string,
  input: z.infer<typeof postSaleSchema>,
) {
  const { permissions, settings } = await requireBusinessAccess(userId, businessId, input.branchId);
  if (!permissions.canSell) {
    throw new ForbiddenError('Vous n’êtes pas autorisé à enregistrer une vente.');
  }

  return db.transaction(async (tx) => {
    // 1. Idempotency check
    const [existingSale] = await tx
      .select()
      .from(sales)
      .where(
        and(
          eq(sales.businessId, businessId),
          eq(sales.idempotencyKey, input.idempotencyKey),
        ),
      );
    if (existingSale) {
      const items = await tx
        .select()
        .from(saleItems)
        .where(and(eq(saleItems.businessId, businessId), eq(saleItems.saleId, existingSale.id)));
      const pays = await tx
        .select()
        .from(payments)
        .where(and(eq(payments.businessId, businessId), eq(payments.saleId, existingSale.id)));
      return { sale: existingSale, items, payments: pays, deduplicated: true };
    }

    // 2. Sort productIds deterministically to avoid deadlocks when locking stock_balances
    const productIds = Array.from(new Set(input.lines.map((l) => l.productId))).sort();
    const dbProducts = await tx
      .select()
      .from(products)
      .where(
        and(
          eq(products.businessId, businessId),
          inArray(products.id, productIds),
        ),
      );

    const productMap = new Map(dbProducts.map((p) => [p.id, p]));
    for (const pid of productIds) {
      const p = productMap.get(pid);
      if (!p || !p.isActive || p.archivedAt) {
        throw new BusinessValidationError(
          'Un produit sélectionné est introuvable ou archivé.',
          'PRODUCT_UNAVAILABLE',
        );
      }
    }

    // Lock stock_balances rows for these products in this branch in sorted order
    const lockedBalances = await tx.execute(
      sql`SELECT id, product_id, qty_on_hand, avg_unit_cost FROM stock_balances
          WHERE business_id = ${businessId}::uuid
            AND branch_id = ${input.branchId}::uuid
            AND product_id IN (${sql.join(
              productIds.map((id) => sql`${id}::uuid`),
              sql`, `,
            )})
          ORDER BY product_id ASC
          FOR UPDATE`,
    );

    const balanceMap = new Map<
      string,
      { id: string; qtyOnHand: Decimal; avgUnitCost: Decimal }
    >();
    for (const row of lockedBalances.rows as Array<Record<string, unknown>>) {
      balanceMap.set(String(row.product_id), {
        id: String(row.id),
        qtyOnHand: new Decimal(String(row.qty_on_hand ?? 0)),
        avgUnitCost: new Decimal(String(row.avg_unit_cost ?? 0)),
      });
    }

    // Aggregate quantities per product across lines
    const requestedQtyByProduct = new Map<string, Decimal>();
    for (const line of input.lines) {
      const prod = productMap.get(line.productId)!;
      const qty = roundQty(line.quantity);
      if (!prod.allowFractionalQty && !qty.isInteger()) {
        throw new BusinessValidationError(
          `Quantité fractionnaire interdite pour ${prod.name}.`,
          'FRACTIONAL_QTY_FORBIDDEN',
        );
      }
      requestedQtyByProduct.set(
        line.productId,
        (requestedQtyByProduct.get(line.productId) ?? new Decimal(0)).plus(qty),
      );
    }

    const allowNegativeStock = settings?.allowNegativeStock ?? false;
    if (!allowNegativeStock) {
      for (const [pid, reqQty] of requestedQtyByProduct.entries()) {
        const bal = balanceMap.get(pid)?.qtyOnHand ?? new Decimal(0);
        if (bal.lt(reqQty)) {
          const prod = productMap.get(pid)!;
          throw new ConflictError(
            `Stock insuffisant pour ${prod.name} (disponible : ${bal.toFixed()}, demandé : ${reqQty.toFixed()}).`,
            'INSUFFICIENT_STOCK',
          );
        }
      }
    }

    // 3. Recompute line totals and document totals strictly on server
    let subtotal = new Decimal(0);
    let lineDiscountSum = new Decimal(0);
    const preparedLines: Array<{
      productId: string;
      productNameSnapshot: string;
      skuSnapshot: string | null;
      quantity: Decimal;
      unitSnapshot: string;
      unitPrice: Decimal;
      discountAmount: Decimal;
      unitCostSnapshot: Decimal;
      lineTotal: Decimal;
    }> = [];

    for (const line of input.lines) {
      const prod = productMap.get(line.productId)!;
      const qty = roundQty(line.quantity);
      const unitPrice = roundXAF(prod.salePrice);
      const gross = roundXAF(unitPrice.mul(qty));
      const disc = roundXAF(line.discountAmount);
      if (disc.gt(gross)) {
        throw new BusinessValidationError(
          `La remise dépasse le montant de la ligne pour ${prod.name}.`,
          'DISCOUNT_EXCEEDS_LINE',
        );
      }
      const lineTotal = gross.minus(disc);
      const bal = balanceMap.get(line.productId);
      const unitCostSnapshot = bal ? roundCost(bal.avgUnitCost) : roundCost(prod.purchaseCost);

      subtotal = subtotal.plus(gross);
      lineDiscountSum = lineDiscountSum.plus(disc);
      preparedLines.push({
        productId: prod.id,
        productNameSnapshot: prod.name,
        skuSnapshot: prod.sku,
        quantity: qty,
        unitSnapshot: prod.baseUnit,
        unitPrice,
        discountAmount: disc,
        unitCostSnapshot,
        lineTotal,
      });
    }

    const headerDiscount = roundXAF(input.discountTotal);
    const totalDiscount = lineDiscountSum.plus(headerDiscount);
    if (totalDiscount.gt(subtotal)) {
      throw new BusinessValidationError(
        'La remise totale ne peut pas dépasser le sous-total.',
        'DISCOUNT_EXCEEDS_SUBTOTAL',
      );
    }

    // Discount permission check
    if (subtotal.gt(0) && totalDiscount.gt(0)) {
      const pct = totalDiscount.div(subtotal).mul(100);
      if (pct.gt(permissions.maxDiscountPct)) {
        throw new ForbiddenError(
          `Remise de ${pct.toFixed(1)}% supérieure à votre plafond autorisé (${permissions.maxDiscountPct}%).`,
        );
      }
    }

    const grandTotal = subtotal.minus(totalDiscount);

    // 4. Validate payments and credit balance
    let paidTotal = new Decimal(0);
    let hasCashPayment = false;
    for (const p of input.payments) {
      const amt = roundXAF(p.amount);
      paidTotal = paidTotal.plus(amt);
      if (p.method === 'cash') hasCashPayment = true;
    }

    if (paidTotal.gt(grandTotal)) {
      throw new BusinessValidationError(
        'Le total des paiements affectés dépasse le net à payer.',
        'OVERPAYMENT',
      );
    }

    const balanceDue = grandTotal.minus(paidTotal);

    // Cash session check if cash payment is present
    let activeCashSessionId: string | null = input.cashSessionId ?? null;
    if (hasCashPayment) {
      if (!activeCashSessionId) {
        throw new ConflictError(
          'Une session de caisse ouverte est obligatoire pour encaisser en espèces.',
          'CASH_SESSION_REQUIRED',
        );
      }
      const [sess] = await tx
        .select()
        .from(cashSessions)
        .where(
          and(
            eq(cashSessions.id, activeCashSessionId),
            eq(cashSessions.businessId, businessId),
            eq(cashSessions.branchId, input.branchId),
          ),
        );
      if (!sess || sess.status !== 'open') {
        throw new ConflictError(
          'La session de caisse sélectionnée est fermée ou introuvable.',
          'CASH_SESSION_CLOSED',
        );
      }
    }

    // Credit sale check
    if (balanceDue.gt(0)) {
      if (!permissions.canGrantCredit) {
        throw new ForbiddenError('Vous n’êtes pas autorisé à accorder un crédit client.');
      }
      if (!input.customerId) {
        throw new BusinessValidationError(
          'Un client identifié est obligatoire pour toute vente à crédit.',
          'CUSTOMER_REQUIRED_FOR_CREDIT',
        );
      }
      if (permissions.maxCreditXaf !== null && balanceDue.gt(permissions.maxCreditXaf)) {
        throw new ForbiddenError(
          `Crédit de ${balanceDue.toFixed(0)} FCFA supérieur à votre plafond (${permissions.maxCreditXaf} FCFA).`,
        );
      }
      const [cust] = await tx
        .select()
        .from(customers)
        .where(and(eq(customers.id, input.customerId), eq(customers.businessId, businessId)));
      if (!cust || !cust.isActive) {
        throw new BusinessValidationError('Client introuvable ou inactif.', 'INVALID_CUSTOMER');
      }
      if (cust.creditLimit !== null) {
        // Compute current customer balance
        const ledgerTotals = await tx
          .select({
            debitSum: sql<string>`COALESCE(SUM(${customerLedgerEntries.debit}), 0)`,
            creditSum: sql<string>`COALESCE(SUM(${customerLedgerEntries.credit}), 0)`,
          })
          .from(customerLedgerEntries)
          .where(
            and(
              eq(customerLedgerEntries.businessId, businessId),
              eq(customerLedgerEntries.customerId, cust.id),
            ),
          );
        const currentDebt = new Decimal(ledgerTotals[0]?.debitSum ?? 0).minus(
          ledgerTotals[0]?.creditSum ?? 0,
        );
        const projectedDebt = currentDebt.plus(balanceDue);
        if (projectedDebt.gt(cust.creditLimit)) {
          throw new ConflictError(
            `Plafond de crédit client dépassé (solde projeté : ${projectedDebt.toFixed(0)} FCFA / plafond : ${Number(cust.creditLimit).toFixed(0)} FCFA).`,
            'CUSTOMER_CREDIT_LIMIT_EXCEEDED',
          );
        }
      }
    }

    // 5. Write sale, lines, stock movements, stock balances, payments, cash movements, customer ledger, audit log
    const now = new Date();
    const [createdSale] = await tx
      .insert(sales)
      .values({
        businessId,
        branchId: input.branchId,
        saleNo: docNo('VNT'),
        customerId: input.customerId ?? null,
        cashSessionId: activeCashSessionId,
        status: 'posted',
        saleDate: now,
        subtotal: toNumericString(subtotal, 2),
        discountTotal: toNumericString(totalDiscount, 2),
        taxTotal: '0.00',
        grandTotal: toNumericString(grandTotal, 2),
        paidTotal: toNumericString(paidTotal, 2),
        balanceDue: toNumericString(balanceDue, 2),
        note: input.note ?? null,
        createdBy: userId,
        postedBy: userId,
        postedAt: now,
        idempotencyKey: input.idempotencyKey,
      })
      .returning();

    const createdItems = await tx
      .insert(saleItems)
      .values(
        preparedLines.map((l) => ({
          businessId,
          saleId: createdSale.id,
          productId: l.productId,
          productNameSnapshot: l.productNameSnapshot,
          skuSnapshot: l.skuSnapshot,
          quantity: toNumericString(l.quantity, 3),
          unitSnapshot: l.unitSnapshot,
          unitPrice: toNumericString(l.unitPrice, 2),
          discountAmount: toNumericString(l.discountAmount, 2),
          unitCostSnapshot: toNumericString(l.unitCostSnapshot, 4),
          taxAmount: '0.00',
          lineTotal: toNumericString(l.lineTotal, 2),
        })),
      )
      .returning();

    for (const [pid, reqQty] of requestedQtyByProduct.entries()) {
      const bal = balanceMap.get(pid);
      const currentQty = bal ? bal.qtyOnHand : new Decimal(0);
      const newQty = currentQty.minus(reqQty);
      const unitCost = bal ? bal.avgUnitCost : new Decimal(productMap.get(pid)!.purchaseCost);

      if (bal) {
        await tx
          .update(stockBalances)
          .set({
            qtyOnHand: toNumericString(newQty, 3),
            updatedAt: now,
          })
          .where(eq(stockBalances.id, bal.id));
      } else {
        await tx.insert(stockBalances).values({
          businessId,
          branchId: input.branchId,
          productId: pid,
          qtyOnHand: toNumericString(newQty, 3),
          avgUnitCost: toNumericString(unitCost, 4),
        });
      }

      await tx.insert(stockMovements).values({
        businessId,
        branchId: input.branchId,
        productId: pid,
        movementType: 'sale_out',
        qtyDelta: toNumericString(reqQty.negated(), 3),
        unitCost: toNumericString(unitCost, 4),
        referenceType: 'sale',
        referenceId: createdSale.id,
        reason: `Vente ${createdSale.saleNo}`,
        createdBy: userId,
        occurredAt: now,
      });
    }

    const createdPayments: Array<typeof payments.$inferSelect> = [];
    for (const p of input.payments) {
      const amt = roundXAF(p.amount);
      const [payRow] = await tx
        .insert(payments)
        .values({
          businessId,
          branchId: input.branchId,
          cashSessionId: p.method === 'cash' ? activeCashSessionId : null,
          direction: 'inflow',
          purpose: 'sale_payment',
          method: p.method,
          amount: toNumericString(amt, 2),
          paymentDate: now,
          externalReference: p.externalReference ?? null,
          saleId: createdSale.id,
          customerId: input.customerId ?? null,
          note: p.note ?? null,
          createdBy: userId,
        })
        .returning();
      createdPayments.push(payRow);

      await tx.insert(paymentAllocations).values({
        businessId,
        paymentId: payRow.id,
        saleId: createdSale.id,
        amount: toNumericString(amt, 2),
      });

      if (p.method === 'cash' && activeCashSessionId) {
        await tx.insert(cashMovements).values({
          businessId,
          branchId: input.branchId,
          cashSessionId: activeCashSessionId,
          direction: 'inflow',
          movementType: 'sale_payment',
          amount: toNumericString(amt, 2),
          paymentId: payRow.id,
          referenceType: 'sale',
          referenceId: createdSale.id,
          createdBy: userId,
          occurredAt: now,
        });
      }
    }

    if (input.customerId && balanceDue.gt(0)) {
      await tx.insert(customerLedgerEntries).values({
        businessId,
        customerId: input.customerId,
        entryType: 'sale_debit',
        sourceType: 'sale',
        sourceId: createdSale.id,
        debit: toNumericString(grandTotal, 2),
        credit: '0.00',
        note: `Vente ${createdSale.saleNo}`,
        createdBy: userId,
      });
      if (paidTotal.gt(0) && createdPayments[0]) {
        await tx.insert(customerLedgerEntries).values({
          businessId,
          customerId: input.customerId,
          entryType: 'payment_credit',
          sourceType: 'sale_initial_payment',
          sourceId: createdSale.id,
          debit: '0.00',
          credit: toNumericString(paidTotal, 2),
          note: `Acompte sur ${createdSale.saleNo}`,
          createdBy: userId,
        });
      }
    }

    await tx.insert(auditLogs).values({
      businessId,
      actorUserId: userId,
      action: 'sale.post',
      entityType: 'sale',
      entityId: createdSale.id,
      changedFields: {
        saleNo: createdSale.saleNo,
        grandTotal: createdSale.grandTotal,
        paidTotal: createdSale.paidTotal,
        balanceDue: createdSale.balanceDue,
      },
    });

    return { sale: createdSale, items: createdItems, payments: createdPayments, deduplicated: false };
  });
}

export async function voidSaleTx(
  userId: string,
  businessId: string,
  saleId: string,
  input: z.infer<typeof voidSaleSchema>,
) {
  const { permissions } = await requireBusinessAccess(userId, businessId);
  if (!permissions.canVoidSale) {
    throw new ForbiddenError('Vous n’êtes pas autorisé à annuler une vente validée.');
  }

  return db.transaction(async (tx) => {
    const [sale] = await tx
      .select()
      .from(sales)
      .where(and(eq(sales.id, saleId), eq(sales.businessId, businessId)));
    if (!sale) {
      throw new BusinessValidationError('Vente introuvable.', 'SALE_NOT_FOUND');
    }
    if (sale.status === 'void') {
      throw new ConflictError('Cette vente est déjà annulée.', 'ALREADY_VOID');
    }

    const items = await tx
      .select()
      .from(saleItems)
      .where(and(eq(saleItems.businessId, businessId), eq(saleItems.saleId, sale.id)));

    const now = new Date();
    // 1. Reverse stock movements & balances
    for (const item of items) {
      const qty = new Decimal(item.quantity);
      const [bal] = await tx
        .select()
        .from(stockBalances)
        .where(
          and(
            eq(stockBalances.businessId, businessId),
            eq(stockBalances.branchId, sale.branchId),
            eq(stockBalances.productId, item.productId),
          ),
        );
      if (bal) {
        const newQty = new Decimal(bal.qtyOnHand).plus(qty);
        await tx
          .update(stockBalances)
          .set({ qtyOnHand: toNumericString(newQty, 3), updatedAt: now })
          .where(eq(stockBalances.id, bal.id));
      }
      await tx.insert(stockMovements).values({
        businessId,
        branchId: sale.branchId,
        productId: item.productId,
        movementType: 'sale_return_in',
        qtyDelta: toNumericString(qty, 3),
        unitCost: item.unitCostSnapshot,
        referenceType: 'sale_void',
        referenceId: sale.id,
        reason: `Annulation ${sale.saleNo} : ${input.reason}`,
        createdBy: userId,
        occurredAt: now,
      });
    }

    // 2. Compensate payments
    const salePayments = await tx
      .select()
      .from(payments)
      .where(and(eq(payments.businessId, businessId), eq(payments.saleId, sale.id)));

    for (const p of salePayments) {
      const refundSessionId =
        p.method === 'cash' ? input.cashSessionId || sale.cashSessionId || p.cashSessionId : null;
      if (p.method === 'cash' && refundSessionId) {
        const [sess] = await tx
          .select()
          .from(cashSessions)
          .where(eq(cashSessions.id, refundSessionId));
        if (!sess || sess.status !== 'open') {
          throw new ConflictError(
            'Une session de caisse ouverte est requise pour rembourser un encaissement espèces.',
            'OPEN_CASH_SESSION_REQUIRED',
          );
        }
      }
      const [refundPay] = await tx
        .insert(payments)
        .values({
          businessId,
          branchId: sale.branchId,
          cashSessionId: refundSessionId,
          direction: 'outflow',
          purpose: 'refund',
          method: p.method,
          amount: p.amount,
          paymentDate: now,
          saleId: sale.id,
          customerId: sale.customerId,
          refundOfPaymentId: p.id,
          note: `Remboursement annulation ${sale.saleNo}`,
          createdBy: userId,
        })
        .returning();

      if (p.method === 'cash' && refundSessionId) {
        await tx.insert(cashMovements).values({
          businessId,
          branchId: sale.branchId,
          cashSessionId: refundSessionId,
          direction: 'outflow',
          movementType: 'sale_refund',
          amount: p.amount,
          paymentId: refundPay.id,
          referenceType: 'sale_void',
          referenceId: sale.id,
          reason: input.reason,
          createdBy: userId,
          occurredAt: now,
        });
      }
    }

    // 3. Reverse customer credit balance if sale had balanceDue
    if (sale.customerId && new Decimal(sale.balanceDue).gt(0)) {
      await tx.insert(customerLedgerEntries).values({
        businessId,
        customerId: sale.customerId,
        entryType: 'credit_note',
        sourceType: 'sale_void',
        sourceId: sale.id,
        debit: '0.00',
        credit: sale.balanceDue,
        note: `Annulation créance ${sale.saleNo} : ${input.reason}`,
        createdBy: userId,
      });
    }

    const [updatedSale] = await tx
      .update(sales)
      .set({
        status: 'void',
        voidedBy: userId,
        voidedAt: now,
        voidReason: input.reason,
        updatedAt: now,
      })
      .where(eq(sales.id, sale.id))
      .returning();

    await tx.insert(auditLogs).values({
      businessId,
      actorUserId: userId,
      action: 'sale.void',
      entityType: 'sale',
      entityId: sale.id,
      reason: input.reason,
      changedFields: { saleNo: sale.saleNo, grandTotal: sale.grandTotal },
    });

    return updatedSale;
  });
}

export async function receivePurchaseTx(
  userId: string,
  businessId: string,
  input: z.infer<typeof receivePurchaseSchema>,
) {
  const { permissions } = await requireBusinessAccess(userId, businessId, input.branchId);
  if (!permissions.canReceivePurchase) {
    throw new ForbiddenError('Vous n’êtes pas autorisé à réceptionner un achat.');
  }

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(purchases)
      .where(
        and(
          eq(purchases.businessId, businessId),
          eq(purchases.idempotencyKey, input.idempotencyKey),
        ),
      );
    if (existing) {
      return { purchase: existing, deduplicated: true };
    }

    const productIds = Array.from(new Set(input.lines.map((l) => l.productId))).sort();
    const dbProducts = await tx
      .select()
      .from(products)
      .where(and(eq(products.businessId, businessId), inArray(products.id, productIds)));
    const productMap = new Map(dbProducts.map((p) => [p.id, p]));

    let subtotal = new Decimal(0);
    const preparedLines: Array<{
      productId: string;
      productNameSnapshot: string;
      quantityReceived: Decimal;
      unitSnapshot: string;
      unitCost: Decimal;
      discountAmount: Decimal;
      lineTotal: Decimal;
    }> = [];

    for (const line of input.lines) {
      const prod = productMap.get(line.productId);
      if (!prod) {
        throw new BusinessValidationError('Produit introuvable.', 'PRODUCT_NOT_FOUND');
      }
      const qty = roundQty(line.quantityReceived);
      const cost = roundCost(line.unitCost);
      const disc = roundXAF(line.discountAmount);
      const lineTotal = roundXAF(qty.mul(cost)).minus(disc);
      if (lineTotal.lt(0)) {
        throw new BusinessValidationError('Le total ligne achat ne peut pas être négatif.');
      }
      subtotal = subtotal.plus(lineTotal);
      preparedLines.push({
        productId: prod.id,
        productNameSnapshot: prod.name,
        quantityReceived: qty,
        unitSnapshot: prod.baseUnit,
        unitCost: cost,
        discountAmount: disc,
        lineTotal,
      });
    }

    const extraCosts = roundXAF(input.extraCosts);
    const headerDiscount = roundXAF(input.discountTotal);
    const grandTotal = subtotal.minus(headerDiscount).plus(extraCosts);
    if (grandTotal.lt(0)) {
      throw new BusinessValidationError('Le total achat ne peut pas être négatif.');
    }

    const paidTotal = input.payment ? roundXAF(input.payment.amount) : new Decimal(0);
    if (paidTotal.gt(grandTotal)) {
      throw new BusinessValidationError('Le paiement dépasse le montant total de l’achat.');
    }
    const balanceDue = grandTotal.minus(paidTotal);

    if (balanceDue.gt(0) && !input.supplierId) {
      throw new BusinessValidationError(
        'Un fournisseur est obligatoire pour un achat avec solde à payer.',
        'SUPPLIER_REQUIRED',
      );
    }

    if (input.payment?.method === 'cash') {
      if (!input.payment.cashSessionId) {
        throw new ConflictError(
          'Une session de caisse ouverte est obligatoire pour payer un achat en espèces.',
        );
      }
      const [sess] = await tx
        .select()
        .from(cashSessions)
        .where(
          and(
            eq(cashSessions.id, input.payment.cashSessionId),
            eq(cashSessions.businessId, businessId),
          ),
        );
      if (!sess || sess.status !== 'open') {
        throw new ConflictError('La session de caisse est fermée.');
      }
    }

    const now = new Date();
    const [createdPurchase] = await tx
      .insert(purchases)
      .values({
        businessId,
        branchId: input.branchId,
        supplierId: input.supplierId ?? null,
        purchaseNo: docNo('ACH'),
        supplierInvoiceNo: input.supplierInvoiceNo ?? null,
        status: 'posted',
        purchaseDate: now,
        subtotal: toNumericString(subtotal, 2),
        discountTotal: toNumericString(headerDiscount, 2),
        taxTotal: '0.00',
        extraCosts: toNumericString(extraCosts, 2),
        grandTotal: toNumericString(grandTotal, 2),
        paidTotal: toNumericString(paidTotal, 2),
        balanceDue: toNumericString(balanceDue, 2),
        note: input.note ?? null,
        createdBy: userId,
        receivedBy: userId,
        receivedAt: now,
        postedAt: now,
        idempotencyKey: input.idempotencyKey,
      })
      .returning();

    await tx.insert(purchaseItems).values(
      preparedLines.map((l) => ({
        businessId,
        purchaseId: createdPurchase.id,
        productId: l.productId,
        productNameSnapshot: l.productNameSnapshot,
        quantityReceived: toNumericString(l.quantityReceived, 3),
        unitSnapshot: l.unitSnapshot,
        unitCost: toNumericString(l.unitCost, 4),
        discountAmount: toNumericString(l.discountAmount, 2),
        taxAmount: '0.00',
        lineTotal: toNumericString(l.lineTotal, 2),
      })),
    );

    // Update stock balances with Weighted Average Cost (CMP)
    const totalLinesValue = preparedLines.reduce((acc, l) => acc.plus(l.lineTotal), new Decimal(0));
    for (const l of preparedLines) {
      // Allocate extra costs proportionally by line value
      const allocatedExtra =
        totalLinesValue.gt(0) && extraCosts.gt(0)
          ? extraCosts.mul(l.lineTotal).div(totalLinesValue)
          : new Decimal(0);
      const effectiveLineCost = l.lineTotal.plus(allocatedExtra);
      const effectiveUnitCost = roundCost(effectiveLineCost.div(l.quantityReceived));

      const [existingBal] = await tx
        .select()
        .from(stockBalances)
        .where(
          and(
            eq(stockBalances.businessId, businessId),
            eq(stockBalances.branchId, input.branchId),
            eq(stockBalances.productId, l.productId),
          ),
        );

      const oldQty = existingBal ? new Decimal(existingBal.qtyOnHand) : new Decimal(0);
      const oldCost = existingBal ? new Decimal(existingBal.avgUnitCost) : new Decimal(0);
      const newQty = oldQty.plus(l.quantityReceived);

      // CMP formula: (existing_qty * existing_avg_cost + received_value) / new_qty
      const existingValue = oldQty.gt(0) ? oldQty.mul(oldCost) : new Decimal(0);
      const newCmp = newQty.gt(0)
        ? roundCost(existingValue.plus(effectiveLineCost).div(newQty))
        : effectiveUnitCost;

      if (existingBal) {
        await tx
          .update(stockBalances)
          .set({
            qtyOnHand: toNumericString(newQty, 3),
            avgUnitCost: toNumericString(newCmp, 4),
            updatedAt: now,
          })
          .where(eq(stockBalances.id, existingBal.id));
      } else {
        await tx.insert(stockBalances).values({
          businessId,
          branchId: input.branchId,
          productId: l.productId,
          qtyOnHand: toNumericString(newQty, 3),
          avgUnitCost: toNumericString(newCmp, 4),
        });
      }

      // Update reference purchase_cost on product
      await tx
        .update(products)
        .set({
          purchaseCost: toNumericString(effectiveUnitCost, 4),
          updatedBy: userId,
          updatedAt: now,
        })
        .where(eq(products.id, l.productId));

      await tx.insert(stockMovements).values({
        businessId,
        branchId: input.branchId,
        productId: l.productId,
        movementType: 'purchase_in',
        qtyDelta: toNumericString(l.quantityReceived, 3),
        unitCost: toNumericString(effectiveUnitCost, 4),
        referenceType: 'purchase',
        referenceId: createdPurchase.id,
        reason: `Réception achat ${createdPurchase.purchaseNo}`,
        createdBy: userId,
        occurredAt: now,
      });
    }

    // Supplier ledger & payment
    if (input.supplierId) {
      await tx.insert(supplierLedgerEntries).values({
        businessId,
        supplierId: input.supplierId,
        entryType: 'purchase_credit',
        sourceType: 'purchase',
        sourceId: createdPurchase.id,
        debit: '0.00',
        credit: toNumericString(grandTotal, 2),
        note: `Achat ${createdPurchase.purchaseNo}`,
        createdBy: userId,
      });
    }

    if (input.payment && paidTotal.gt(0)) {
      const [payRow] = await tx
        .insert(payments)
        .values({
          businessId,
          branchId: input.branchId,
          cashSessionId: input.payment.method === 'cash' ? input.payment.cashSessionId : null,
          direction: 'outflow',
          purpose: 'purchase_payment',
          method: input.payment.method,
          amount: toNumericString(paidTotal, 2),
          paymentDate: now,
          externalReference: input.payment.externalReference ?? null,
          purchaseId: createdPurchase.id,
          supplierId: input.supplierId ?? null,
          createdBy: userId,
        })
        .returning();

      await tx.insert(supplierPaymentAllocations).values({
        businessId,
        paymentId: payRow.id,
        purchaseId: createdPurchase.id,
        amount: toNumericString(paidTotal, 2),
      });

      if (input.supplierId) {
        await tx.insert(supplierLedgerEntries).values({
          businessId,
          supplierId: input.supplierId,
          entryType: 'payment_debit',
          sourceType: 'payment',
          sourceId: payRow.id,
          debit: toNumericString(paidTotal, 2),
          credit: '0.00',
          note: `Règlement achat ${createdPurchase.purchaseNo}`,
          createdBy: userId,
        });
      }

      if (input.payment.method === 'cash' && input.payment.cashSessionId) {
        await tx.insert(cashMovements).values({
          businessId,
          branchId: input.branchId,
          cashSessionId: input.payment.cashSessionId,
          direction: 'outflow',
          movementType: 'purchase_payment',
          amount: toNumericString(paidTotal, 2),
          paymentId: payRow.id,
          referenceType: 'purchase',
          referenceId: createdPurchase.id,
          createdBy: userId,
          occurredAt: now,
        });
      }
    }

    await tx.insert(auditLogs).values({
      businessId,
      actorUserId: userId,
      action: 'purchase.receive',
      entityType: 'purchase',
      entityId: createdPurchase.id,
      changedFields: {
        purchaseNo: createdPurchase.purchaseNo,
        grandTotal: createdPurchase.grandTotal,
        balanceDue: createdPurchase.balanceDue,
      },
    });

    return { purchase: createdPurchase, deduplicated: false };
  });
}

export async function collectCustomerPaymentTx(
  userId: string,
  businessId: string,
  input: z.infer<typeof customerPaymentSchema>,
) {
  const { permissions } = await requireBusinessAccess(userId, businessId, input.branchId);
  if (!permissions.canSell && !permissions.canViewDashboard) {
    throw new ForbiddenError('Vous n’êtes pas autorisé à encaisser un règlement client.');
  }

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(payments)
      .where(
        and(
          eq(payments.businessId, businessId),
          eq(payments.idempotencyKey, input.idempotencyKey),
        ),
      );
    if (existing) {
      return { payment: existing, deduplicated: true };
    }

    if (input.method === 'cash') {
      if (!input.cashSessionId) {
        throw new ConflictError('Une session de caisse ouverte est obligatoire pour un encaissement espèces.');
      }
      const [sess] = await tx
        .select()
        .from(cashSessions)
        .where(and(eq(cashSessions.id, input.cashSessionId), eq(cashSessions.businessId, businessId)));
      if (!sess || sess.status !== 'open') {
        throw new ConflictError('Session de caisse fermée ou introuvable.');
      }
    }

    const amount = roundXAF(input.amount);
    const now = new Date();
    const [payRow] = await tx
      .insert(payments)
      .values({
        businessId,
        branchId: input.branchId,
        cashSessionId: input.method === 'cash' ? input.cashSessionId : null,
        direction: 'inflow',
        purpose: 'customer_collection',
        method: input.method,
        amount: toNumericString(amount, 2),
        paymentDate: now,
        externalReference: input.externalReference ?? null,
        customerId: input.customerId,
        note: input.note ?? null,
        createdBy: userId,
        idempotencyKey: input.idempotencyKey,
      })
      .returning();

    // Allocate across open credit sales (FIFO if no explicit allocations provided)
    let remaining = amount;
    const openSales = await tx
      .select()
      .from(sales)
      .where(
        and(
          eq(sales.businessId, businessId),
          eq(sales.customerId, input.customerId),
          eq(sales.status, 'posted'),
          gt(sales.balanceDue, '0'),
        ),
      )
      .orderBy(asc(sales.saleDate));

    const openSaleMap = new Map(openSales.map((s) => [s.id, s]));
    const targets =
      input.saleAllocations && input.saleAllocations.length > 0
        ? input.saleAllocations
        : openSales.map((s) => ({ saleId: s.id, amount: Number(s.balanceDue) }));

    for (const target of targets) {
      if (remaining.lte(0)) break;
      const saleRow = openSaleMap.get(target.saleId);
      if (!saleRow) continue;
      const due = new Decimal(saleRow.balanceDue);
      const allocAmt = Decimal.min(remaining, roundXAF(target.amount), due);
      if (allocAmt.lte(0)) continue;

      await tx.insert(paymentAllocations).values({
        businessId,
        paymentId: payRow.id,
        saleId: saleRow.id,
        amount: toNumericString(allocAmt, 2),
      });

      const newPaid = new Decimal(saleRow.paidTotal).plus(allocAmt);
      const newDue = new Decimal(saleRow.grandTotal).minus(newPaid);
      await tx
        .update(sales)
        .set({
          paidTotal: toNumericString(newPaid, 2),
          balanceDue: toNumericString(newDue, 2),
          updatedAt: now,
        })
        .where(eq(sales.id, saleRow.id));

      remaining = remaining.minus(allocAmt);
    }

    await tx.insert(customerLedgerEntries).values({
      businessId,
      customerId: input.customerId,
      entryType: 'payment_credit',
      sourceType: 'payment',
      sourceId: payRow.id,
      debit: '0.00',
      credit: toNumericString(amount, 2),
      note: input.note || 'Recouvrement créance client',
      createdBy: userId,
    });

    if (input.method === 'cash' && input.cashSessionId) {
      await tx.insert(cashMovements).values({
        businessId,
        branchId: input.branchId,
        cashSessionId: input.cashSessionId,
        direction: 'inflow',
        movementType: 'customer_collection',
        amount: toNumericString(amount, 2),
        paymentId: payRow.id,
        referenceType: 'customer',
        referenceId: input.customerId,
        reason: input.note ?? 'Recouvrement client',
        createdBy: userId,
        occurredAt: now,
      });
    }

    await tx.insert(auditLogs).values({
      businessId,
      actorUserId: userId,
      action: 'customer.payment_collect',
      entityType: 'payment',
      entityId: payRow.id,
      changedFields: { customerId: input.customerId, amount: payRow.amount, method: input.method },
    });

    return { payment: payRow, deduplicated: false };
  });
}

export async function paySupplierTx(
  userId: string,
  businessId: string,
  input: z.infer<typeof supplierPaymentSchema>,
) {
  const { permissions } = await requireBusinessAccess(userId, businessId, input.branchId);
  if (!permissions.canReceivePurchase && !permissions.canViewDashboard) {
    throw new ForbiddenError('Vous n’êtes pas autorisé à régler un fournisseur.');
  }

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(payments)
      .where(
        and(
          eq(payments.businessId, businessId),
          eq(payments.idempotencyKey, input.idempotencyKey),
        ),
      );
    if (existing) {
      return { payment: existing, deduplicated: true };
    }

    if (input.method === 'cash') {
      if (!input.cashSessionId) {
        throw new ConflictError('Une session de caisse ouverte est obligatoire pour un règlement espèces.');
      }
      const [sess] = await tx
        .select()
        .from(cashSessions)
        .where(and(eq(cashSessions.id, input.cashSessionId), eq(cashSessions.businessId, businessId)));
      if (!sess || sess.status !== 'open') {
        throw new ConflictError('Session de caisse fermée ou introuvable.');
      }
    }

    const amount = roundXAF(input.amount);
    const now = new Date();
    const [payRow] = await tx
      .insert(payments)
      .values({
        businessId,
        branchId: input.branchId,
        cashSessionId: input.method === 'cash' ? input.cashSessionId : null,
        direction: 'outflow',
        purpose: 'supplier_payment',
        method: input.method,
        amount: toNumericString(amount, 2),
        paymentDate: now,
        externalReference: input.externalReference ?? null,
        supplierId: input.supplierId,
        note: input.note ?? null,
        createdBy: userId,
        idempotencyKey: input.idempotencyKey,
      })
      .returning();

    let remaining = amount;
    const openPurchases = await tx
      .select()
      .from(purchases)
      .where(
        and(
          eq(purchases.businessId, businessId),
          eq(purchases.supplierId, input.supplierId),
          eq(purchases.status, 'posted'),
          gt(purchases.balanceDue, '0'),
        ),
      )
      .orderBy(asc(purchases.purchaseDate));

    const openPurchMap = new Map(openPurchases.map((p) => [p.id, p]));
    const targets =
      input.purchaseAllocations && input.purchaseAllocations.length > 0
        ? input.purchaseAllocations
        : openPurchases.map((p) => ({ purchaseId: p.id, amount: Number(p.balanceDue) }));

    for (const target of targets) {
      if (remaining.lte(0)) break;
      const purchRow = openPurchMap.get(target.purchaseId);
      if (!purchRow) continue;
      const due = new Decimal(purchRow.balanceDue);
      const allocAmt = Decimal.min(remaining, roundXAF(target.amount), due);
      if (allocAmt.lte(0)) continue;

      await tx.insert(supplierPaymentAllocations).values({
        businessId,
        paymentId: payRow.id,
        purchaseId: purchRow.id,
        amount: toNumericString(allocAmt, 2),
      });

      const newPaid = new Decimal(purchRow.paidTotal).plus(allocAmt);
      const newDue = new Decimal(purchRow.grandTotal).minus(newPaid);
      await tx
        .update(purchases)
        .set({
          paidTotal: toNumericString(newPaid, 2),
          balanceDue: toNumericString(newDue, 2),
          updatedAt: now,
        })
        .where(eq(purchases.id, purchRow.id));

      remaining = remaining.minus(allocAmt);
    }

    await tx.insert(supplierLedgerEntries).values({
      businessId,
      supplierId: input.supplierId,
      entryType: 'payment_debit',
      sourceType: 'payment',
      sourceId: payRow.id,
      debit: toNumericString(amount, 2),
      credit: '0.00',
      note: input.note || 'Règlement dette fournisseur',
      createdBy: userId,
    });

    if (input.method === 'cash' && input.cashSessionId) {
      await tx.insert(cashMovements).values({
        businessId,
        branchId: input.branchId,
        cashSessionId: input.cashSessionId,
        direction: 'outflow',
        movementType: 'supplier_payment',
        amount: toNumericString(amount, 2),
        paymentId: payRow.id,
        referenceType: 'supplier',
        referenceId: input.supplierId,
        reason: input.note ?? 'Règlement fournisseur',
        createdBy: userId,
        occurredAt: now,
      });
    }

    await tx.insert(auditLogs).values({
      businessId,
      actorUserId: userId,
      action: 'supplier.payment_send',
      entityType: 'payment',
      entityId: payRow.id,
      changedFields: { supplierId: input.supplierId, amount: payRow.amount, method: input.method },
    });

    return { payment: payRow, deduplicated: false };
  });
}

export async function postExpenseTx(
  userId: string,
  businessId: string,
  input: z.infer<typeof createExpenseSchema>,
) {
  const { permissions } = await requireBusinessAccess(userId, businessId, input.branchId);
  if (!permissions.canRecordExpense) {
    throw new ForbiddenError('Vous n’êtes pas autorisé à enregistrer une dépense.');
  }

  const amount = roundXAF(input.amount);
  if (
    permissions.maxPettyCashExpenseXaf !== null &&
    amount.gt(permissions.maxPettyCashExpenseXaf)
  ) {
    throw new ForbiddenError(
      `Dépense de ${amount.toFixed(0)} FCFA supérieure à votre plafond (${permissions.maxPettyCashExpenseXaf} FCFA).`,
    );
  }

  return db.transaction(async (tx) => {
    if (input.paymentMethod === 'cash') {
      if (!input.cashSessionId) {
        throw new ConflictError('Une session de caisse ouverte est obligatoire pour une dépense en espèces.');
      }
      const [sess] = await tx
        .select()
        .from(cashSessions)
        .where(and(eq(cashSessions.id, input.cashSessionId), eq(cashSessions.businessId, businessId)));
      if (!sess || sess.status !== 'open') {
        throw new ConflictError('Session de caisse fermée ou introuvable.');
      }
    }

    const expDate = input.expenseDate ? new Date(input.expenseDate) : new Date();
    const [exp] = await tx
      .insert(expenses)
      .values({
        businessId,
        branchId: input.branchId,
        categoryId: input.categoryId,
        cashSessionId: input.paymentMethod === 'cash' ? input.cashSessionId : null,
        expenseNo: docNo('DEP'),
        title: input.title,
        description: input.description ?? null,
        amount: toNumericString(amount, 2),
        paymentMethod: input.paymentMethod,
        expenseDate: expDate,
        status: 'posted',
        createdBy: userId,
      })
      .returning();

    const [payRow] = await tx
      .insert(payments)
      .values({
        businessId,
        branchId: input.branchId,
        cashSessionId: input.paymentMethod === 'cash' ? input.cashSessionId : null,
        direction: 'outflow',
        purpose: 'expense_payment',
        method: input.paymentMethod,
        amount: toNumericString(amount, 2),
        paymentDate: expDate,
        expenseId: exp.id,
        note: input.title,
        createdBy: userId,
      })
      .returning();

    if (input.paymentMethod === 'cash' && input.cashSessionId) {
      await tx.insert(cashMovements).values({
        businessId,
        branchId: input.branchId,
        cashSessionId: input.cashSessionId,
        direction: 'outflow',
        movementType: 'expense_payment',
        amount: toNumericString(amount, 2),
        paymentId: payRow.id,
        expenseId: exp.id,
        referenceType: 'expense',
        referenceId: exp.id,
        reason: input.title,
        createdBy: userId,
        occurredAt: expDate,
      });
    }

    await tx.insert(auditLogs).values({
      businessId,
      actorUserId: userId,
      action: 'expense.post',
      entityType: 'expense',
      entityId: exp.id,
      changedFields: { expenseNo: exp.expenseNo, title: exp.title, amount: exp.amount },
    });

    return exp;
  });
}

export async function adjustStockTx(
  userId: string,
  businessId: string,
  input: z.infer<typeof adjustStockSchema>,
) {
  const { permissions, settings } = await requireBusinessAccess(userId, businessId, input.branchId);
  if (!permissions.canAdjustStock) {
    throw new ForbiddenError('Vous n’êtes pas autorisé à ajuster le stock.');
  }

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(stockMovements)
      .where(
        and(
          eq(stockMovements.businessId, businessId),
          eq(stockMovements.idempotencyKey, input.idempotencyKey),
        ),
      );
    if (existing) {
      return { movement: existing, deduplicated: true };
    }

    const [prod] = await tx
      .select()
      .from(products)
      .where(and(eq(products.id, input.productId), eq(products.businessId, businessId)));
    if (!prod) {
      throw new BusinessValidationError('Produit introuvable.');
    }

    const qty = roundQty(input.quantity);
    const delta = input.movementType === 'adjustment_out' ? qty.negated() : qty;
    const now = new Date();

    const [bal] = await tx
      .select()
      .from(stockBalances)
      .where(
        and(
          eq(stockBalances.businessId, businessId),
          eq(stockBalances.branchId, input.branchId),
          eq(stockBalances.productId, input.productId),
        ),
      );

    const oldQty = bal ? new Decimal(bal.qtyOnHand) : new Decimal(0);
    const newQty = oldQty.plus(delta);
    if (!(settings?.allowNegativeStock ?? false) && newQty.lt(0)) {
      throw new ConflictError(
        `Ajustement impossible : le stock deviendrait négatif (${newQty.toFixed()}).`,
      );
    }

    const unitCost =
      input.unitCost !== undefined
        ? roundCost(input.unitCost)
        : bal
          ? roundCost(bal.avgUnitCost)
          : roundCost(prod.purchaseCost);

    let newAvgCost = bal ? roundCost(bal.avgUnitCost) : unitCost;
    if (input.movementType === 'opening' && input.unitCost !== undefined) {
      const oldVal = oldQty.gt(0) ? oldQty.mul(bal ? bal.avgUnitCost : 0) : new Decimal(0);
      newAvgCost = newQty.gt(0)
        ? roundCost(oldVal.plus(qty.mul(unitCost)).div(newQty))
        : unitCost;
    }

    if (bal) {
      await tx
        .update(stockBalances)
        .set({
          qtyOnHand: toNumericString(newQty, 3),
          avgUnitCost: toNumericString(newAvgCost, 4),
          updatedAt: now,
        })
        .where(eq(stockBalances.id, bal.id));
    } else {
      await tx.insert(stockBalances).values({
        businessId,
        branchId: input.branchId,
        productId: input.productId,
        qtyOnHand: toNumericString(newQty, 3),
        avgUnitCost: toNumericString(newAvgCost, 4),
      });
    }

    const [mov] = await tx
      .insert(stockMovements)
      .values({
        businessId,
        branchId: input.branchId,
        productId: input.productId,
        movementType: input.movementType,
        qtyDelta: toNumericString(delta, 3),
        unitCost: toNumericString(unitCost, 4),
        referenceType: 'stock_adjustment',
        reason: input.reason,
        idempotencyKey: input.idempotencyKey,
        createdBy: userId,
        occurredAt: now,
      })
      .returning();

    await tx.insert(auditLogs).values({
      businessId,
      actorUserId: userId,
      action: `stock.${input.movementType}`,
      entityType: 'product',
      entityId: input.productId,
      reason: input.reason,
      changedFields: {
        productName: prod.name,
        oldQty: oldQty.toFixed(),
        delta: delta.toFixed(),
        newQty: newQty.toFixed(),
      },
    });

    return { movement: mov, deduplicated: false };
  });
}

export async function openCashSessionTx(
  userId: string,
  businessId: string,
  input: z.infer<typeof openCashSessionSchema>,
) {
  const { permissions } = await requireBusinessAccess(userId, businessId, input.branchId);
  if (!permissions.canCloseOwnCashSession && !permissions.canCloseAnyCashSession) {
    throw new ForbiddenError('Vous n’êtes pas autorisé à ouvrir une caisse.');
  }

  return db.transaction(async (tx) => {
    const [existingOpen] = await tx
      .select()
      .from(cashSessions)
      .where(
        and(
          eq(cashSessions.businessId, businessId),
          eq(cashSessions.registerId, input.registerId),
          eq(cashSessions.status, 'open'),
        ),
      );
    if (existingOpen) {
      throw new ConflictError('Une session est déjà ouverte sur ce registre de caisse.');
    }

    const [sess] = await tx
      .insert(cashSessions)
      .values({
        businessId,
        branchId: input.branchId,
        registerId: input.registerId,
        openedBy: userId,
        status: 'open',
        openingFloat: toNumericString(roundXAF(input.openingFloat), 2),
        openingNote: input.openingNote ?? null,
      })
      .returning();

    await tx.insert(auditLogs).values({
      businessId,
      actorUserId: userId,
      action: 'cash_session.open',
      entityType: 'cash_session',
      entityId: sess.id,
      changedFields: { openingFloat: sess.openingFloat, registerId: input.registerId },
    });

    return sess;
  });
}

export async function closeCashSessionTx(
  userId: string,
  businessId: string,
  sessionId: string,
  input: z.infer<typeof closeCashSessionSchema>,
) {
  const { permissions } = await requireBusinessAccess(userId, businessId);

  return db.transaction(async (tx) => {
    const [sess] = await tx
      .select()
      .from(cashSessions)
      .where(and(eq(cashSessions.id, sessionId), eq(cashSessions.businessId, businessId)));
    if (!sess) {
      throw new BusinessValidationError('Session de caisse introuvable.');
    }
    if (sess.status !== 'open' && sess.status !== 'reopened_for_review') {
      throw new ConflictError('Cette session de caisse est déjà clôturée.');
    }
    if (sess.openedBy !== userId && !permissions.canCloseAnyCashSession) {
      throw new ForbiddenError('Vous ne pouvez clôturer que votre propre session de caisse.');
    }

    const movements = await tx
      .select()
      .from(cashMovements)
      .where(and(eq(cashMovements.businessId, businessId), eq(cashMovements.cashSessionId, sess.id)));

    let cashInflows = new Decimal(0);
    let cashOutflows = new Decimal(0);
    for (const m of movements) {
      if (m.direction === 'inflow') cashInflows = cashInflows.plus(m.amount);
      else cashOutflows = cashOutflows.plus(m.amount);
    }

    const expectedCash = new Decimal(sess.openingFloat).plus(cashInflows).minus(cashOutflows);
    const countedCash = roundXAF(input.countedCash);
    const variance = countedCash.minus(expectedCash);

    if (!variance.isZero() && (!input.closingNote || input.closingNote.trim().length < 3)) {
      throw new BusinessValidationError(
        `Un motif explicatif est obligatoire lorsque l’écart de caisse est non nul (${variance.toFixed(0)} FCFA).`,
        'VARIANCE_REASON_REQUIRED',
      );
    }

    const now = new Date();
    const [closed] = await tx
      .update(cashSessions)
      .set({
        status: 'closed',
        closedBy: userId,
        closedAt: now,
        expectedCash: toNumericString(expectedCash, 2),
        countedCash: toNumericString(countedCash, 2),
        variance: toNumericString(variance, 2),
        closingNote: input.closingNote ?? null,
        updatedAt: now,
      })
      .where(eq(cashSessions.id, sess.id))
      .returning();

    await tx.insert(auditLogs).values({
      businessId,
      actorUserId: userId,
      action: 'cash_session.close',
      entityType: 'cash_session',
      entityId: sess.id,
      reason: input.closingNote ?? undefined,
      changedFields: {
        openingFloat: sess.openingFloat,
        expectedCash: closed.expectedCash,
        countedCash: closed.countedCash,
        variance: closed.variance,
      },
    });

    return closed;
  });
}

export async function reopenCashSessionTx(
  userId: string,
  businessId: string,
  sessionId: string,
  reason: string,
) {
  const { permissions } = await requireBusinessAccess(userId, businessId);
  if (!permissions.canCloseAnyCashSession) {
    throw new ForbiddenError('Seul le propriétaire ou gérant autorisé peut rouvrir une session.');
  }
  if (!reason || reason.trim().length < 3) {
    throw new BusinessValidationError('Un motif de réouverture est obligatoire.');
  }

  return db.transaction(async (tx) => {
    const [sess] = await tx
      .select()
      .from(cashSessions)
      .where(and(eq(cashSessions.id, sessionId), eq(cashSessions.businessId, businessId)));
    if (!sess) {
      throw new BusinessValidationError('Session introuvable.');
    }
    const [updated] = await tx
      .update(cashSessions)
      .set({
        status: 'reopened_for_review',
        reviewedBy: userId,
        reviewedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(cashSessions.id, sess.id))
      .returning();

    await tx.insert(auditLogs).values({
      businessId,
      actorUserId: userId,
      action: 'cash_session.reopen_for_review',
      entityType: 'cash_session',
      entityId: sess.id,
      reason,
    });
    return updated;
  });
}

export async function processSyncBatchTx(
  userId: string,
  businessId: string,
  input: z.infer<typeof syncBatchSchema>,
) {
  await requireBusinessAccess(userId, businessId);
  const results: Array<{
    clientEventId: string;
    status: 'posted' | 'conflict' | 'rejected';
    entityId?: string;
    documentNo?: string;
    reasonCode?: string | null;
    message?: string | null;
    serverTime: string;
  }> = [];

  for (const evt of input.events) {
    const payloadHash = crypto
      .createHash('sha256')
      .update(JSON.stringify(evt.payload))
      .digest('hex');

    const [existingSync] = await db
      .select()
      .from(syncEvents)
      .where(
        and(
          eq(syncEvents.businessId, businessId),
          eq(syncEvents.clientEventId, evt.clientEventId),
        ),
      );

    if (existingSync) {
      if (existingSync.payloadHash !== payloadHash) {
        results.push({
          clientEventId: evt.clientEventId,
          status: 'rejected',
          reasonCode: 'PAYLOAD_HASH_MISMATCH',
          message: 'Cet identifiant client a déjà été utilisé avec un contenu différent.',
          serverTime: new Date().toISOString(),
        });
        continue;
      }
      results.push({
        clientEventId: evt.clientEventId,
        status: existingSync.status as 'posted' | 'conflict' | 'rejected',
        entityId: existingSync.serverEntityId ?? undefined,
        documentNo: (existingSync.result as Record<string, string>)?.documentNo,
        reasonCode: existingSync.failureCode,
        message: existingSync.failureMessage,
        serverTime: (existingSync.processedAt ?? existingSync.receivedAt).toISOString(),
      });
      continue;
    }

    try {
      const saleResult = await postSaleTx(userId, businessId, evt.payload);
      await db.insert(syncEvents).values({
        businessId,
        actorUserId: userId,
        deviceId: input.deviceId,
        clientEventId: evt.clientEventId,
        eventType: evt.eventType,
        payloadHash,
        payload: evt.payload as unknown as Record<string, unknown>,
        status: 'posted',
        serverEntityType: 'sale',
        serverEntityId: saleResult.sale.id,
        result: {
          documentNo: saleResult.sale.saleNo,
          grandTotal: saleResult.sale.grandTotal,
        },
        clientOccurredAt: new Date(evt.occurredAtClient),
        processedAt: new Date(),
      });
      results.push({
        clientEventId: evt.clientEventId,
        status: 'posted',
        entityId: saleResult.sale.id,
        documentNo: saleResult.sale.saleNo,
        reasonCode: null,
        message: 'Vente synchronisée et validée par le serveur.',
        serverTime: new Date().toISOString(),
      });
    } catch (err) {
      const isConflict = err instanceof ConflictError || err instanceof BusinessValidationError;
      const status = isConflict ? 'conflict' : 'rejected';
      const code =
        err instanceof ConflictError || err instanceof BusinessValidationError
          ? err.code
          : err instanceof ForbiddenError
            ? 'FORBIDDEN'
            : 'SYNC_ERROR';
      const msg = err instanceof Error ? err.message : 'Erreur de synchronisation.';

      await db.insert(syncEvents).values({
        businessId,
        actorUserId: userId,
        deviceId: input.deviceId,
        clientEventId: evt.clientEventId,
        eventType: evt.eventType,
        payloadHash,
        payload: evt.payload as unknown as Record<string, unknown>,
        status,
        failureCode: code,
        failureMessage: msg,
        clientOccurredAt: new Date(evt.occurredAtClient),
        processedAt: new Date(),
      });

      results.push({
        clientEventId: evt.clientEventId,
        status,
        reasonCode: code,
        message: msg,
        serverTime: new Date().toISOString(),
      });
    }
  }

  return results;
}
