import {
  boolean,
  char,
  index,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

// ---------------------------------------------------------------------------
// ENUMS (from commerce_os_schema_postgresql_v1.sql)
// ---------------------------------------------------------------------------

export const businessRoleEnum = pgEnum('business_role', [
  'owner',
  'manager',
  'cashier',
  'stock_manager',
  'accountant',
]);

export const membershipStatusEnum = pgEnum('membership_status', [
  'invited',
  'active',
  'suspended',
  'removed',
]);

export const documentStatusEnum = pgEnum('document_status', [
  'draft',
  'posted',
  'void',
]);

export const stockMovementTypeEnum = pgEnum('stock_movement_type', [
  'opening',
  'purchase_in',
  'sale_out',
  'sale_return_in',
  'purchase_return_out',
  'adjustment_in',
  'adjustment_out',
  'transfer_in',
  'transfer_out',
]);

export const paymentMethodEnum = pgEnum('payment_method', [
  'cash',
  'mtn_momo',
  'orange_money',
  'bank_transfer',
  'card',
  'other',
]);

export const paymentDirectionEnum = pgEnum('payment_direction', [
  'inflow',
  'outflow',
]);

export const paymentPurposeEnum = pgEnum('payment_purpose', [
  'sale_payment',
  'customer_collection',
  'purchase_payment',
  'supplier_payment',
  'expense_payment',
  'refund',
  'cash_adjustment',
]);

export const cashSessionStatusEnum = pgEnum('cash_session_status', [
  'open',
  'closed',
  'reopened_for_review',
]);

export const syncEventStatusEnum = pgEnum('sync_event_status', [
  'queued',
  'processing',
  'posted',
  'conflict',
  'rejected',
]);

export const expenseCategoryKindEnum = pgEnum('expense_category_kind', [
  'operating',
  'owner_withdrawal',
  'asset_purchase',
  'debt_repayment',
  'other',
]);

// ---------------------------------------------------------------------------
// IDENTITY AND TENANCY
// ---------------------------------------------------------------------------

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  uid: text('uid').notNull().unique(), // Firebase Auth UID
  email: text('email').notNull(),
  fullName: text('full_name'),
  phone: text('phone'),
  avatarPath: text('avatar_path'),
  preferredLanguage: text('preferred_language').notNull().default('fr'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const businesses = pgTable('businesses', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerUserId: uuid('owner_user_id')
    .notNull()
    .references(() => users.id),
  name: text('name').notNull(),
  legalName: text('legal_name'),
  businessType: text('business_type'),
  phone: text('phone'),
  email: text('email'),
  address: text('address'),
  city: text('city'),
  countryCode: char('country_code', { length: 2 }).notNull().default('CM'),
  currencyCode: char('currency_code', { length: 3 }).notNull().default('XAF'),
  timezone: text('timezone').notNull().default('Africa/Douala'),
  status: text('status').notNull().default('active'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const businessMemberships = pgTable(
  'business_memberships',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    invitedEmail: text('invited_email'),
    invitedPhone: text('invited_phone'),
    invitedName: text('invited_name'),
    role: businessRoleEnum('role').notNull(),
    status: membershipStatusEnum('status').notNull().default('invited'),
    invitedBy: uuid('invited_by').references(() => users.id),
    invitedAt: timestamp('invited_at', { withTimezone: true }),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    suspendedAt: timestamp('suspended_at', { withTimezone: true }),
    permissionOverrides: jsonb('permission_overrides')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('business_memberships_biz_user_uq').on(table.businessId, table.userId),
  ],
);

export const businessBranches = pgTable(
  'business_branches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    phone: text('phone'),
    address: text('address'),
    city: text('city'),
    isMain: boolean('is_main').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('business_branches_biz_code_uq').on(table.businessId, table.code),
  ],
);

export const cashRegisters = pgTable(
  'cash_registers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => businessBranches.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('cash_registers_biz_branch_code_uq').on(
      table.businessId,
      table.branchId,
      table.code,
    ),
  ],
);

export const businessMembershipBranches = pgTable(
  'business_membership_branches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    membershipId: uuid('membership_id')
      .notNull()
      .references(() => businessMemberships.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => businessBranches.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('business_membership_branches_uq').on(
      table.businessId,
      table.membershipId,
      table.branchId,
    ),
  ],
);

// ---------------------------------------------------------------------------
// CATALOGUE
// ---------------------------------------------------------------------------

export const productCategories = pgTable('product_categories', {
  id: uuid('id').defaultRandom().primaryKey(),
  businessId: uuid('business_id')
    .notNull()
    .references(() => businesses.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  parentId: uuid('parent_id'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const products = pgTable(
  'products',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    categoryId: uuid('category_id').references(() => productCategories.id, {
      onDelete: 'restrict',
    }),
    sku: text('sku'),
    barcode: text('barcode'),
    name: text('name').notNull(),
    description: text('description'),
    imagePath: text('image_path'),
    baseUnit: text('base_unit').notNull().default('unité'),
    salePrice: numeric('sale_price', { precision: 18, scale: 2 }).notNull().default('0'),
    purchaseCost: numeric('purchase_cost', { precision: 18, scale: 4 })
      .notNull()
      .default('0'),
    minStockQty: numeric('min_stock_qty', { precision: 18, scale: 3 })
      .notNull()
      .default('0'),
    allowFractionalQty: boolean('allow_fractional_qty').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => users.id),
    updatedBy: uuid('updated_by').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('products_biz_idx').on(table.businessId),
  ],
);

// ---------------------------------------------------------------------------
// CUSTOMERS AND SUPPLIERS
// ---------------------------------------------------------------------------

export const customers = pgTable(
  'customers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    customerCode: text('customer_code'),
    fullName: text('full_name').notNull(),
    phone: text('phone'),
    email: text('email'),
    address: text('address'),
    creditLimit: numeric('credit_limit', { precision: 18, scale: 2 }),
    notes: text('notes'),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: uuid('created_by').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('customers_biz_idx').on(table.businessId)],
);

export const suppliers = pgTable(
  'suppliers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    supplierCode: text('supplier_code'),
    name: text('name').notNull(),
    contactName: text('contact_name'),
    phone: text('phone'),
    email: text('email'),
    address: text('address'),
    notes: text('notes'),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: uuid('created_by').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('suppliers_biz_idx').on(table.businessId)],
);

// ---------------------------------------------------------------------------
// CASH SESSIONS
// ---------------------------------------------------------------------------

export const cashSessions = pgTable(
  'cash_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => businessBranches.id),
    registerId: uuid('register_id')
      .notNull()
      .references(() => cashRegisters.id),
    openedBy: uuid('opened_by')
      .notNull()
      .references(() => users.id),
    closedBy: uuid('closed_by').references(() => users.id),
    status: cashSessionStatusEnum('status').notNull().default('open'),
    openingFloat: numeric('opening_float', { precision: 18, scale: 2 })
      .notNull()
      .default('0'),
    expectedCash: numeric('expected_cash', { precision: 18, scale: 2 }),
    countedCash: numeric('counted_cash', { precision: 18, scale: 2 }),
    variance: numeric('variance', { precision: 18, scale: 2 }),
    openingNote: text('opening_note'),
    closingNote: text('closing_note'),
    openedAt: timestamp('opened_at', { withTimezone: true }).defaultNow().notNull(),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    reviewedBy: uuid('reviewed_by').references(() => users.id),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('cash_sessions_branch_date_idx').on(table.businessId, table.branchId, table.openedAt),
  ],
);

// ---------------------------------------------------------------------------
// SALES AND PURCHASES
// ---------------------------------------------------------------------------

export const sales = pgTable(
  'sales',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => businessBranches.id),
    saleNo: text('sale_no').notNull(),
    customerId: uuid('customer_id').references(() => customers.id),
    cashSessionId: uuid('cash_session_id').references(() => cashSessions.id),
    status: documentStatusEnum('status').notNull().default('draft'),
    saleDate: timestamp('sale_date', { withTimezone: true }).defaultNow().notNull(),
    subtotal: numeric('subtotal', { precision: 18, scale: 2 }).notNull().default('0'),
    discountTotal: numeric('discount_total', { precision: 18, scale: 2 })
      .notNull()
      .default('0'),
    taxTotal: numeric('tax_total', { precision: 18, scale: 2 }).notNull().default('0'),
    grandTotal: numeric('grand_total', { precision: 18, scale: 2 }).notNull().default('0'),
    paidTotal: numeric('paid_total', { precision: 18, scale: 2 }).notNull().default('0'),
    balanceDue: numeric('balance_due', { precision: 18, scale: 2 }).notNull().default('0'),
    note: text('note'),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    postedBy: uuid('posted_by').references(() => users.id),
    postedAt: timestamp('posted_at', { withTimezone: true }),
    voidedBy: uuid('voided_by').references(() => users.id),
    voidedAt: timestamp('voided_at', { withTimezone: true }),
    voidReason: text('void_reason'),
    idempotencyKey: uuid('idempotency_key'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('sales_biz_no_uq').on(table.businessId, table.saleNo),
    uniqueIndex('sales_biz_idem_uq').on(table.businessId, table.idempotencyKey),
    index('sales_biz_date_idx').on(table.businessId, table.saleDate),
  ],
);

export const saleItems = pgTable(
  'sale_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    saleId: uuid('sale_id')
      .notNull()
      .references(() => sales.id, { onDelete: 'restrict' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    productNameSnapshot: text('product_name_snapshot').notNull(),
    skuSnapshot: text('sku_snapshot'),
    quantity: numeric('quantity', { precision: 18, scale: 3 }).notNull(),
    unitSnapshot: text('unit_snapshot').notNull(),
    unitPrice: numeric('unit_price', { precision: 18, scale: 2 }).notNull(),
    discountAmount: numeric('discount_amount', { precision: 18, scale: 2 })
      .notNull()
      .default('0'),
    unitCostSnapshot: numeric('unit_cost_snapshot', { precision: 18, scale: 4 })
      .notNull()
      .default('0'),
    taxAmount: numeric('tax_amount', { precision: 18, scale: 2 }).notNull().default('0'),
    lineTotal: numeric('line_total', { precision: 18, scale: 2 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('sale_items_sale_idx').on(table.businessId, table.saleId)],
);

export const purchases = pgTable(
  'purchases',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => businessBranches.id),
    supplierId: uuid('supplier_id').references(() => suppliers.id),
    purchaseNo: text('purchase_no').notNull(),
    supplierInvoiceNo: text('supplier_invoice_no'),
    status: documentStatusEnum('status').notNull().default('draft'),
    purchaseDate: timestamp('purchase_date', { withTimezone: true }).defaultNow().notNull(),
    subtotal: numeric('subtotal', { precision: 18, scale: 2 }).notNull().default('0'),
    discountTotal: numeric('discount_total', { precision: 18, scale: 2 })
      .notNull()
      .default('0'),
    taxTotal: numeric('tax_total', { precision: 18, scale: 2 }).notNull().default('0'),
    extraCosts: numeric('extra_costs', { precision: 18, scale: 2 }).notNull().default('0'),
    grandTotal: numeric('grand_total', { precision: 18, scale: 2 }).notNull().default('0'),
    paidTotal: numeric('paid_total', { precision: 18, scale: 2 }).notNull().default('0'),
    balanceDue: numeric('balance_due', { precision: 18, scale: 2 }).notNull().default('0'),
    note: text('note'),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    receivedBy: uuid('received_by').references(() => users.id),
    receivedAt: timestamp('received_at', { withTimezone: true }),
    postedAt: timestamp('posted_at', { withTimezone: true }),
    voidedAt: timestamp('voided_at', { withTimezone: true }),
    voidReason: text('void_reason'),
    idempotencyKey: uuid('idempotency_key'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('purchases_biz_no_uq').on(table.businessId, table.purchaseNo),
    uniqueIndex('purchases_biz_idem_uq').on(table.businessId, table.idempotencyKey),
  ],
);

export const purchaseItems = pgTable('purchase_items', {
  id: uuid('id').defaultRandom().primaryKey(),
  businessId: uuid('business_id')
    .notNull()
    .references(() => businesses.id, { onDelete: 'cascade' }),
  purchaseId: uuid('purchase_id')
    .notNull()
    .references(() => purchases.id, { onDelete: 'restrict' }),
  productId: uuid('product_id')
    .notNull()
    .references(() => products.id, { onDelete: 'restrict' }),
  productNameSnapshot: text('product_name_snapshot').notNull(),
  quantityReceived: numeric('quantity_received', { precision: 18, scale: 3 }).notNull(),
  unitSnapshot: text('unit_snapshot').notNull(),
  unitCost: numeric('unit_cost', { precision: 18, scale: 4 }).notNull(),
  discountAmount: numeric('discount_amount', { precision: 18, scale: 2 })
    .notNull()
    .default('0'),
  taxAmount: numeric('tax_amount', { precision: 18, scale: 2 }).notNull().default('0'),
  lineTotal: numeric('line_total', { precision: 18, scale: 2 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// ---------------------------------------------------------------------------
// EXPENSES
// ---------------------------------------------------------------------------

export const expenseCategories = pgTable(
  'expense_categories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    kind: expenseCategoryKindEnum('kind').notNull().default('operating'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('expense_categories_biz_name_uq').on(table.businessId, table.name)],
);

export const expenses = pgTable(
  'expenses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => businessBranches.id),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => expenseCategories.id),
    cashSessionId: uuid('cash_session_id').references(() => cashSessions.id),
    expenseNo: text('expense_no').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    amount: numeric('amount', { precision: 18, scale: 2 }).notNull(),
    paymentMethod: paymentMethodEnum('payment_method').notNull(),
    expenseDate: timestamp('expense_date', { withTimezone: true }).defaultNow().notNull(),
    receiptPath: text('receipt_path'),
    status: documentStatusEnum('status').notNull().default('posted'),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('expenses_biz_no_uq').on(table.businessId, table.expenseNo)],
);

// ---------------------------------------------------------------------------
// STOCK LEDGER AND BALANCES
// ---------------------------------------------------------------------------

export const stockBalances = pgTable(
  'stock_balances',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => businessBranches.id),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id),
    qtyOnHand: numeric('qty_on_hand', { precision: 18, scale: 3 }).notNull().default('0'),
    avgUnitCost: numeric('avg_unit_cost', { precision: 18, scale: 4 })
      .notNull()
      .default('0'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('stock_balances_biz_branch_prod_uq').on(
      table.businessId,
      table.branchId,
      table.productId,
    ),
  ],
);

export const stockMovements = pgTable(
  'stock_movements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => businessBranches.id),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id),
    movementType: stockMovementTypeEnum('movement_type').notNull(),
    qtyDelta: numeric('qty_delta', { precision: 18, scale: 3 }).notNull(),
    unitCost: numeric('unit_cost', { precision: 18, scale: 4 }).notNull().default('0'),
    referenceType: text('reference_type').notNull(),
    referenceId: uuid('reference_id'),
    reason: text('reason'),
    idempotencyKey: uuid('idempotency_key'),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('stock_movements_biz_idem_uq').on(table.businessId, table.idempotencyKey),
    index('stock_movements_prod_date_idx').on(
      table.businessId,
      table.branchId,
      table.productId,
      table.occurredAt,
    ),
  ],
);

// ---------------------------------------------------------------------------
// PAYMENTS AND THIRD-PARTY LEDGERS
// ---------------------------------------------------------------------------

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => businessBranches.id),
    cashSessionId: uuid('cash_session_id').references(() => cashSessions.id),
    direction: paymentDirectionEnum('direction').notNull(),
    purpose: paymentPurposeEnum('purpose').notNull(),
    method: paymentMethodEnum('method').notNull(),
    amount: numeric('amount', { precision: 18, scale: 2 }).notNull(),
    paymentDate: timestamp('payment_date', { withTimezone: true }).defaultNow().notNull(),
    externalReference: text('external_reference'),
    saleId: uuid('sale_id').references(() => sales.id),
    purchaseId: uuid('purchase_id').references(() => purchases.id),
    customerId: uuid('customer_id').references(() => customers.id),
    supplierId: uuid('supplier_id').references(() => suppliers.id),
    expenseId: uuid('expense_id').references(() => expenses.id),
    refundOfPaymentId: uuid('refund_of_payment_id'),
    note: text('note'),
    status: text('status').notNull().default('posted'),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    idempotencyKey: uuid('idempotency_key'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('payments_biz_idem_uq').on(table.businessId, table.idempotencyKey),
    index('payments_biz_date_idx').on(table.businessId, table.paymentDate),
  ],
);

export const paymentAllocations = pgTable(
  'payment_allocations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    paymentId: uuid('payment_id')
      .notNull()
      .references(() => payments.id, { onDelete: 'restrict' }),
    saleId: uuid('sale_id')
      .notNull()
      .references(() => sales.id, { onDelete: 'restrict' }),
    amount: numeric('amount', { precision: 18, scale: 2 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('payment_allocations_uq').on(table.businessId, table.paymentId, table.saleId),
  ],
);

export const supplierPaymentAllocations = pgTable(
  'supplier_payment_allocations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    paymentId: uuid('payment_id')
      .notNull()
      .references(() => payments.id, { onDelete: 'restrict' }),
    purchaseId: uuid('purchase_id')
      .notNull()
      .references(() => purchases.id, { onDelete: 'restrict' }),
    amount: numeric('amount', { precision: 18, scale: 2 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('supplier_payment_allocations_uq').on(
      table.businessId,
      table.paymentId,
      table.purchaseId,
    ),
  ],
);

export const customerLedgerEntries = pgTable(
  'customer_ledger_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id),
    entryType: text('entry_type').notNull(),
    sourceType: text('source_type').notNull(),
    sourceId: uuid('source_id').notNull(),
    debit: numeric('debit', { precision: 18, scale: 2 }).notNull().default('0'),
    credit: numeric('credit', { precision: 18, scale: 2 }).notNull().default('0'),
    note: text('note'),
    createdBy: uuid('created_by').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('customer_ledger_source_uq').on(
      table.businessId,
      table.customerId,
      table.sourceType,
      table.sourceId,
      table.entryType,
    ),
  ],
);

export const supplierLedgerEntries = pgTable(
  'supplier_ledger_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    supplierId: uuid('supplier_id')
      .notNull()
      .references(() => suppliers.id),
    entryType: text('entry_type').notNull(),
    sourceType: text('source_type').notNull(),
    sourceId: uuid('source_id').notNull(),
    debit: numeric('debit', { precision: 18, scale: 2 }).notNull().default('0'),
    credit: numeric('credit', { precision: 18, scale: 2 }).notNull().default('0'),
    note: text('note'),
    createdBy: uuid('created_by').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('supplier_ledger_source_uq').on(
      table.businessId,
      table.supplierId,
      table.sourceType,
      table.sourceId,
      table.entryType,
    ),
  ],
);

// ---------------------------------------------------------------------------
// CASH MOVEMENTS
// ---------------------------------------------------------------------------

export const cashMovements = pgTable(
  'cash_movements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => businessBranches.id),
    cashSessionId: uuid('cash_session_id')
      .notNull()
      .references(() => cashSessions.id),
    direction: paymentDirectionEnum('direction').notNull(),
    movementType: text('movement_type').notNull(),
    amount: numeric('amount', { precision: 18, scale: 2 }).notNull(),
    paymentId: uuid('payment_id').references(() => payments.id),
    expenseId: uuid('expense_id').references(() => expenses.id),
    referenceType: text('reference_type'),
    referenceId: uuid('reference_id'),
    reason: text('reason'),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('cash_movements_session_idx').on(table.businessId, table.cashSessionId)],
);

// ---------------------------------------------------------------------------
// AUDIT, SETTINGS, AND OFFLINE SYNC
// ---------------------------------------------------------------------------

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    actorUserId: uuid('actor_user_id').references(() => users.id),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: uuid('entity_id'),
    reason: text('reason'),
    changedFields: jsonb('changed_fields')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    requestId: text('request_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('audit_logs_biz_date_idx').on(table.businessId, table.createdAt)],
);

export const businessSettings = pgTable('business_settings', {
  businessId: uuid('business_id')
    .primaryKey()
    .references(() => businesses.id, { onDelete: 'cascade' }),
  allowNegativeStock: boolean('allow_negative_stock').notNull().default(false),
  defaultDiscountLimit: numeric('default_discount_limit', { precision: 5, scale: 2 })
    .notNull()
    .default('10'),
  requireCustomerForCredit: boolean('require_customer_for_credit').notNull().default(true),
  requireReasonForStockAdjustment: boolean('require_reason_for_stock_adjustment')
    .notNull()
    .default(true),
  requireReasonForSaleVoid: boolean('require_reason_for_sale_void').notNull().default(true),
  receiptFooter: text('receipt_footer').default(
    'Merci pour votre confiance · COMMERCE OS',
  ),
  settingsJson: jsonb('settings_json')
    .$type<Record<string, unknown>>()
    .notNull()
    .default({}),
  updatedBy: uuid('updated_by').references(() => users.id),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const syncEvents = pgTable(
  'sync_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    actorUserId: uuid('actor_user_id')
      .notNull()
      .references(() => users.id),
    deviceId: uuid('device_id').notNull(),
    clientEventId: uuid('client_event_id').notNull(),
    eventType: text('event_type').notNull(),
    payloadHash: text('payload_hash').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    status: syncEventStatusEnum('status').notNull().default('queued'),
    serverEntityType: text('server_entity_type'),
    serverEntityId: uuid('server_entity_id'),
    result: jsonb('result').$type<Record<string, unknown>>().notNull().default({}),
    failureCode: text('failure_code'),
    failureMessage: text('failure_message'),
    clientOccurredAt: timestamp('client_occurred_at', { withTimezone: true }),
    receivedAt: timestamp('received_at', { withTimezone: true }).defaultNow().notNull(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('sync_events_biz_client_uq').on(table.businessId, table.clientEventId),
  ],
);
