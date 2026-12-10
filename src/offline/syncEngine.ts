import { authFetch } from '../lib/firebase';
import { getOrCreateDeviceId, localDb, type OfflineSyncQueueItem } from './db';

export async function enqueueOfflineSale(
  businessId: string,
  branchId: string,
  payload: OfflineSyncQueueItem['payload'],
  estimatedTotal: number,
): Promise<OfflineSyncQueueItem> {
  const item: OfflineSyncQueueItem = {
    clientEventId: payload.idempotencyKey,
    businessId,
    branchId,
    deviceId: getOrCreateDeviceId(),
    eventType: 'post_sale',
    status: 'queued',
    occurredAtClient: new Date().toISOString(),
    payload,
    estimatedTotal,
  };
  const id = await localDb.syncQueue.add(item);
  return { ...item, id };
}

export async function syncPendingEvents(businessId: string): Promise<{
  syncedCount: number;
  conflictCount: number;
}> {
  const pending = await localDb.syncQueue
    .where('businessId')
    .equals(businessId)
    .filter((item) => item.status === 'queued')
    .toArray();

  if (pending.length === 0) {
    return { syncedCount: 0, conflictCount: 0 };
  }

  const deviceId = getOrCreateDeviceId();
  const res = await authFetch(`/api/businesses/${businessId}/sync/events`, {
    method: 'POST',
    body: JSON.stringify({
      deviceId,
      events: pending.map((p) => ({
        clientEventId: p.clientEventId,
        eventType: p.eventType,
        occurredAtClient: p.occurredAtClient,
        payload: {
          branchId: p.payload.branchId,
          cashSessionId: p.payload.cashSessionId,
          customerId: p.payload.customerId,
          discountTotal: p.payload.discountTotal,
          note: p.payload.note,
          idempotencyKey: p.payload.idempotencyKey,
          lines: p.payload.lines.map((l) => ({
            productId: l.productId,
            quantity: l.quantity,
            discountAmount: l.discountAmount,
          })),
          payments: p.payload.payments,
        },
      })),
    }),
  });

  if (!res.ok) {
    throw new Error('Échec de la synchronisation avec le serveur.');
  }

  const data = (await res.json()) as {
    results: Array<{
      clientEventId: string;
      status: 'posted' | 'conflict' | 'rejected';
      entityId?: string;
      documentNo?: string;
      reasonCode?: string | null;
      message?: string | null;
      serverTime: string;
    }>;
  };

  let syncedCount = 0;
  let conflictCount = 0;

  for (const r of data.results) {
    const localItem = pending.find((p) => p.clientEventId === r.clientEventId);
    if (!localItem || localItem.id === undefined) continue;
    await localDb.syncQueue.update(localItem.id, {
      status: r.status,
      serverEntityId: r.entityId,
      documentNo: r.documentNo,
      reasonCode: r.reasonCode ?? null,
      message: r.message ?? null,
      syncedAt: r.serverTime,
    });
    if (r.status === 'posted') syncedCount++;
    else conflictCount++;
  }

  return { syncedCount, conflictCount };
}
