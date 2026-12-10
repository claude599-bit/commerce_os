import Dexie, { type Table } from 'dexie';

export interface CachedProduct {
  id: string;
  businessId: string;
  categoryId: string | null;
  sku: string | null;
  barcode: string | null;
  name: string;
  baseUnit: string;
  salePrice: string;
  purchaseCost: string;
  minStockQty: string;
  allowFractionalQty: boolean;
  isActive: boolean;
  qtyOnHand: number;
  updatedAt: string;
}

export interface CachedCustomer {
  id: string;
  businessId: string;
  fullName: string;
  phone: string | null;
  creditLimit: string | null;
  balanceDue: number;
}

export interface OfflineSyncQueueItem {
  id?: number;
  clientEventId: string;
  businessId: string;
  branchId: string;
  deviceId: string;
  eventType: 'post_sale';
  status: 'queued' | 'sending' | 'posted' | 'conflict' | 'rejected';
  occurredAtClient: string;
  payload: {
    branchId: string;
    cashSessionId: string | null;
    customerId: string | null;
    discountTotal: number;
    note: string | null;
    idempotencyKey: string;
    lines: Array<{
      productId: string;
      quantity: number;
      discountAmount: number;
      productNameSnapshot?: string;
      unitPriceSnapshot?: number;
    }>;
    payments: Array<{
      method: 'cash' | 'mtn_momo' | 'orange_money' | 'bank_transfer' | 'card' | 'other';
      amount: number;
      externalReference?: string | null;
    }>;
  };
  estimatedTotal: number;
  serverEntityId?: string;
  documentNo?: string;
  reasonCode?: string | null;
  message?: string | null;
  syncedAt?: string;
}

class CommerceOSLocalDB extends Dexie {
  cachedProducts!: Table<CachedProduct, string>;
  cachedCustomers!: Table<CachedCustomer, string>;
  syncQueue!: Table<OfflineSyncQueueItem, number>;

  constructor() {
    super('commerce_os_local');
    this.version(1).stores({
      cachedProducts: 'id, businessId, name, sku, barcode',
      cachedCustomers: 'id, businessId, fullName',
      syncQueue: '++id, clientEventId, businessId, status, occurredAtClient',
    });
  }
}

export const localDb = new CommerceOSLocalDB();

export function getOrCreateDeviceId(): string {
  const key = 'commerce_os_device_id';
  let id = localStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(key, id);
  }
  return id;
}

export async function cacheCatalogSnapshot(
  businessId: string,
  products: CachedProduct[],
  customers: CachedCustomer[],
) {
  await localDb.transaction('rw', localDb.cachedProducts, localDb.cachedCustomers, async () => {
    await localDb.cachedProducts.where('businessId').equals(businessId).delete();
    if (products.length > 0) {
      await localDb.cachedProducts.bulkPut(products);
    }
    await localDb.cachedCustomers.where('businessId').equals(businessId).delete();
    if (customers.length > 0) {
      await localDb.cachedCustomers.bulkPut(customers);
    }
  });
  localStorage.setItem(`commerce_os_last_sync_${businessId}`, new Date().toISOString());
}
