import React, { useState } from 'react';
import { Check, Copy, Printer, Share2, X } from 'lucide-react';
import { formatQty, formatXAF } from '../lib/money';
import { PAYMENT_METHOD_LABELS } from '../types/commerce';

export interface TicketSaleData {
  saleNo: string;
  saleDate: string;
  status: string;
  subtotal: string | number;
  discountTotal: string | number;
  grandTotal: string | number;
  paidTotal: string | number;
  balanceDue: string | number;
  voidReason?: string | null;
  customerName?: string | null;
  items: Array<{
    productNameSnapshot: string;
    quantity: string | number;
    unitSnapshot: string;
    unitPrice: string | number;
    discountAmount: string | number;
    lineTotal: string | number;
  }>;
  payments: Array<{
    method: string;
    amount: string | number;
    externalReference?: string | null;
  }>;
}

interface Props {
  businessName: string;
  branchName: string;
  phone?: string | null;
  address?: string | null;
  receiptFooter?: string | null;
  ticket: TicketSaleData;
  isOfflinePending?: boolean;
  onClose: () => void;
}

export const TicketModal: React.FC<Props> = ({
  businessName,
  branchName,
  phone,
  address,
  receiptFooter,
  ticket,
  isOfflinePending = false,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  const buildShareText = () => {
    const lines = [
      `${businessName} (${branchName})`,
      `Ticket : ${ticket.saleNo}`,
      `Date : ${new Date(ticket.saleDate).toLocaleString('fr-FR')}`,
      ticket.customerName ? `Client : ${ticket.customerName}` : null,
      '---',
      ...ticket.items.map(
        (it) =>
          `${formatQty(it.quantity)} ${it.unitSnapshot} × ${it.productNameSnapshot} = ${formatXAF(it.lineTotal)}`,
      ),
      '---',
      `Total net : ${formatXAF(ticket.grandTotal)}`,
      `Payé : ${formatXAF(ticket.paidTotal)}`,
      Number(ticket.balanceDue) > 0 ? `Reste à payer (Crédit) : ${formatXAF(ticket.balanceDue)}` : null,
    ].filter(Boolean);
    return lines.join('\n');
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(buildShareText());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="no-print flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              {isOfflinePending ? 'Brouillon hors ligne' : 'Ticket de vente'}
            </h3>
            <p className="text-xs text-slate-500 font-mono">{ticket.saleNo}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 space-y-4 text-sm">
          {isOfflinePending && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <strong>En attente de synchronisation :</strong> ce ticket a été enregistré localement hors connexion. Il n’est pas encore validé par le serveur.
            </div>
          )}
          {ticket.status === 'void' && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
              <strong>Vente annulée :</strong> {ticket.voidReason || 'Annulation enregistrée'}
            </div>
          )}

          <div className="text-center border-b border-dashed border-slate-300 pb-4">
            <div className="text-lg font-bold text-slate-900">{businessName}</div>
            <div className="text-xs text-slate-600">{branchName}</div>
            {address && <div className="text-xs text-slate-500">{address}</div>}
            {phone && <div className="text-xs text-slate-500">{phone}</div>}
            <div className="mt-2 flex items-center justify-center gap-2 text-xs text-slate-500 font-mono">
              <span>{ticket.saleNo}</span>
              <span>·</span>
              <span>{new Date(ticket.saleDate).toLocaleString('fr-FR')}</span>
            </div>
            {ticket.customerName && (
              <div className="mt-1 text-xs font-medium text-slate-700">
                Client : {ticket.customerName}
              </div>
            )}
          </div>

          <div className="space-y-2 border-b border-dashed border-slate-300 pb-4">
            {ticket.items.map((item, idx) => (
              <div key={idx} className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-slate-900 truncate">{item.productNameSnapshot}</div>
                  <div className="text-xs text-slate-500 tabular-nums">
                    {formatQty(item.quantity)} {item.unitSnapshot} × {formatXAF(item.unitPrice)}
                    {Number(item.discountAmount) > 0 ? ` (−${formatXAF(item.discountAmount)})` : ''}
                  </div>
                </div>
                <div className="font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                  {formatXAF(item.lineTotal)}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Sous-total</span>
              <span className="font-mono tabular-nums">{formatXAF(ticket.subtotal)}</span>
            </div>
            {Number(ticket.discountTotal) > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Remise</span>
                <span className="font-mono tabular-nums">−{formatXAF(ticket.discountTotal)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold text-slate-900 pt-1 border-t border-slate-200">
              <span>Total net</span>
              <span className="font-mono tabular-nums">{formatXAF(ticket.grandTotal)}</span>
            </div>
            <div className="flex justify-between text-slate-700">
              <span>Montant payé</span>
              <span className="font-mono tabular-nums">{formatXAF(ticket.paidTotal)}</span>
            </div>
            {Number(ticket.balanceDue) > 0 && (
              <div className="flex justify-between font-semibold text-amber-700">
                <span>Reste dû (Crédit)</span>
                <span className="font-mono tabular-nums">{formatXAF(ticket.balanceDue)}</span>
              </div>
            )}
          </div>

          {ticket.payments.length > 0 && (
            <div className="border-t border-dashed border-slate-300 pt-3 space-y-1">
              <div className="text-xs font-medium text-slate-500">Règlements</div>
              {ticket.payments.map((p, idx) => (
                <div key={idx} className="flex justify-between text-xs text-slate-700">
                  <span>
                    {PAYMENT_METHOD_LABELS[p.method] || p.method}
                    {p.externalReference ? ` (${p.externalReference})` : ''}
                  </span>
                  <span className="font-mono tabular-nums">{formatXAF(p.amount)}</span>
                </div>
              ))}
            </div>
          )}

          {receiptFooter && (
            <div className="pt-2 text-center text-xs text-slate-500">
              {receiptFooter}
            </div>
          )}
        </div>

        <div className="no-print flex items-center gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          {!isOfflinePending && (
            <button
              type="button"
              onClick={() => window.print()}
              className="flex-1 flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Imprimer
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="flex-1 flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-teal-700" /> : <Share2 className="w-4 h-4" />}
            {copied ? 'Copié' : 'Partager'}
          </button>
        </div>
      </div>
    </div>
  );
};
