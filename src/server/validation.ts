import { z } from 'zod';

export const uuidSchema = z.string().uuid('Identifiant UUID invalide.');

export const createBusinessSchema = z.object({
  name: z.string().trim().min(2, 'Le nom du commerce doit contenir au moins 2 caractères.').max(160),
  legalName: z.string().trim().max(160).optional(),
  businessType: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(40).optional(),
  email: z.string().trim().email().optional().or(z.literal('')),
  address: z.string().trim().max(240).optional(),
  city: z.string().trim().max(80).default('Yaoundé'),
  branchName: z.string().trim().min(2).max(120).default('Boutique Principale'),
  registerName: z.string().trim().min(2).max(120).default('Caisse 1'),
  seedDemo: z.boolean().default(false),
});

export const createProductSchema = z.object({
  categoryId: uuidSchema.nullable().optional(),
  sku: z.string().trim().max(64).nullable().optional(),
  barcode: z.string().trim().max(64).nullable().optional(),
  name: z.string().trim().min(1).max(180),
  description: z.string().trim().max(500).nullable().optional(),
  baseUnit: z.string().trim().min(1).max(32).default('unité'),
  salePrice: z.coerce.number().min(0),
  purchaseCost: z.coerce.number().min(0).default(0),
  minStockQty: z.coerce.number().min(0).default(0),
  allowFractionalQty: z.boolean().default(false),
  initialStockQty: z.coerce.number().min(0).optional(),
  branchId: uuidSchema.optional(),
});

export const updateProductSchema = createProductSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const createCustomerSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  phone: z.string().trim().max(40).nullable().optional(),
  email: z.string().trim().email().nullable().optional().or(z.literal('')),
  address: z.string().trim().max(240).nullable().optional(),
  creditLimit: z.coerce.number().min(0).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const createSupplierSchema = z.object({
  name: z.string().trim().min(2).max(160),
  contactName: z.string().trim().max(120).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  email: z.string().trim().email().nullable().optional().or(z.literal('')),
  address: z.string().trim().max(240).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const paymentMethodSchema = z.enum([
  'cash',
  'mtn_momo',
  'orange_money',
  'bank_transfer',
  'card',
  'other',
]);

export const postSaleSchema = z.object({
  branchId: uuidSchema,
  cashSessionId: uuidSchema.nullable().optional(),
  customerId: uuidSchema.nullable().optional(),
  discountTotal: z.coerce.number().min(0).default(0),
  note: z.string().trim().max(400).nullable().optional(),
  idempotencyKey: uuidSchema,
  lines: z
    .array(
      z.object({
        productId: uuidSchema,
        quantity: z.coerce.number().positive(),
        discountAmount: z.coerce.number().min(0).default(0),
      }),
    )
    .min(1, 'La vente doit contenir au moins un article.'),
  payments: z
    .array(
      z.object({
        method: paymentMethodSchema,
        amount: z.coerce.number().positive(),
        externalReference: z.string().trim().max(120).nullable().optional(),
        note: z.string().trim().max(240).nullable().optional(),
      }),
    )
    .default([]),
});

export const voidSaleSchema = z.object({
  reason: z.string().trim().min(3, 'Le motif d’annulation est obligatoire.').max(300),
  cashSessionId: uuidSchema.nullable().optional(),
});

export const receivePurchaseSchema = z.object({
  branchId: uuidSchema,
  supplierId: uuidSchema.nullable().optional(),
  supplierInvoiceNo: z.string().trim().max(80).nullable().optional(),
  extraCosts: z.coerce.number().min(0).default(0),
  discountTotal: z.coerce.number().min(0).default(0),
  note: z.string().trim().max(400).nullable().optional(),
  idempotencyKey: uuidSchema,
  lines: z
    .array(
      z.object({
        productId: uuidSchema,
        quantityReceived: z.coerce.number().positive(),
        unitCost: z.coerce.number().min(0),
        discountAmount: z.coerce.number().min(0).default(0),
      }),
    )
    .min(1),
  payment: z
    .object({
      method: paymentMethodSchema,
      amount: z.coerce.number().positive(),
      cashSessionId: uuidSchema.nullable().optional(),
      externalReference: z.string().trim().max(120).nullable().optional(),
    })
    .nullable()
    .optional(),
});

export const customerPaymentSchema = z.object({
  branchId: uuidSchema,
  customerId: uuidSchema,
  method: paymentMethodSchema,
  amount: z.coerce.number().positive(),
  cashSessionId: uuidSchema.nullable().optional(),
  externalReference: z.string().trim().max(120).nullable().optional(),
  note: z.string().trim().max(240).nullable().optional(),
  idempotencyKey: uuidSchema,
  saleAllocations: z
    .array(
      z.object({
        saleId: uuidSchema,
        amount: z.coerce.number().positive(),
      }),
    )
    .optional(),
});

export const supplierPaymentSchema = z.object({
  branchId: uuidSchema,
  supplierId: uuidSchema,
  method: paymentMethodSchema,
  amount: z.coerce.number().positive(),
  cashSessionId: uuidSchema.nullable().optional(),
  externalReference: z.string().trim().max(120).nullable().optional(),
  note: z.string().trim().max(240).nullable().optional(),
  idempotencyKey: uuidSchema,
  purchaseAllocations: z
    .array(
      z.object({
        purchaseId: uuidSchema,
        amount: z.coerce.number().positive(),
      }),
    )
    .optional(),
});

export const createExpenseSchema = z.object({
  branchId: uuidSchema,
  categoryId: uuidSchema,
  cashSessionId: uuidSchema.nullable().optional(),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(400).nullable().optional(),
  amount: z.coerce.number().positive(),
  paymentMethod: paymentMethodSchema,
  expenseDate: z.string().datetime().optional(),
});

export const openCashSessionSchema = z.object({
  branchId: uuidSchema,
  registerId: uuidSchema,
  openingFloat: z.coerce.number().min(0),
  openingNote: z.string().trim().max(300).nullable().optional(),
});

export const closeCashSessionSchema = z.object({
  countedCash: z.coerce.number().min(0),
  closingNote: z.string().trim().max(300).nullable().optional(),
});

export const adjustStockSchema = z.object({
  branchId: uuidSchema,
  productId: uuidSchema,
  movementType: z.enum(['opening', 'adjustment_in', 'adjustment_out']),
  quantity: z.coerce.number().positive(),
  unitCost: z.coerce.number().min(0).optional(),
  reason: z.string().trim().min(3, 'Le motif est obligatoire.').max(300),
  idempotencyKey: uuidSchema,
});

export const inviteMemberSchema = z.object({
  email: z.string().trim().email('Adresse e-mail valide requise.'),
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(40).optional(),
  role: z.enum(['manager', 'cashier', 'stock_manager', 'accountant']),
  branchIds: z.array(uuidSchema).optional(),
  permissionOverrides: z.record(z.string(), z.unknown()).optional(),
});

export const syncBatchSchema = z.object({
  deviceId: uuidSchema,
  events: z
    .array(
      z.object({
        clientEventId: uuidSchema,
        eventType: z.enum(['post_sale']),
        occurredAtClient: z.string(),
        payload: postSaleSchema,
      }),
    )
    .max(50),
});
