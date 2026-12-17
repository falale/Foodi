import React from 'react';
import { ExternalLink, MessageCircle, Printer, X } from 'lucide-react';
import {
  buildOrderWhatsAppUrl,
  formatDateTime,
  formatFcfa,
  formatShortFcfa,
  getPaymentLabel,
  getServiceModeLabel,
  getStatusMeta
} from '../lib/format';
import type { Order, Restaurant } from '../types/foodi';

interface TicketModalProps {
  order: Order | null;
  restaurant: Restaurant;
  onClose: () => void;
  onAdvanceStatus?: (order: Order) => void;
  onOpenTracking?: (token: string) => void;
}

export const TicketModal: React.FC<TicketModalProps> = ({
  order,
  restaurant,
  onClose,
  onAdvanceStatus,
  onOpenTracking
}) => {
  if (!order) return null;
  const statusMeta = getStatusMeta(order.status);
  const waTarget = order.customerPhone || restaurant.whatsappPhone;
  const waUrl = buildOrderWhatsAppUrl(order, restaurant.name, waTarget);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-[var(--app-border)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--app-border)] no-print">
          <div className="text-sm font-extrabold">Ticket Cuisine &amp; Client</div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full foodi-soft flex items-center justify-center hover:opacity-80"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Zone imprimable (format ticket thermique 80mm / A4) */}
        <div className="printable-area p-6 bg-[#FAF8F2] font-sans text-[#1A1A1A]">
          <div className="text-center border-b border-dashed border-black/20 pb-3 mb-3">
            <div className="text-sm font-extrabold uppercase tracking-wide">{restaurant.name}</div>
            <div className="text-[11px] text-black/65">
              {restaurant.city} • {restaurant.country}
            </div>
            <div className="mt-2 inline-flex items-center gap-2">
              <span className="text-base font-extrabold">{order.orderNumber}</span>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${statusMeta.pillClass}`}>
                {statusMeta.shortLabel}
              </span>
            </div>
            <div className="text-[11px] text-black/60 mt-1">
              {formatDateTime(order.createdAt)} • {order.synced ? 'Synchronisé ✓' : 'File hors-ligne 📡'}
            </div>
          </div>

          <div className="text-center py-1.5 px-3 rounded-xl bg-black/5 text-xs font-extrabold uppercase tracking-wider mb-3">
            {getServiceModeLabel(order.serviceMode)} — {order.tableOrZone}
          </div>

          <div className="text-xs mb-3 flex justify-between text-black/75">
            <span>
              Client : <strong className="text-black">{order.customerName}</strong>
            </span>
            {order.customerPhone && <span>{order.customerPhone}</span>}
          </div>

          <ul className="space-y-2 border-y border-dashed border-black/20 py-3 mb-3 text-xs">
            {order.items.map((item) => (
              <li key={item.id}>
                <div className="flex justify-between font-bold">
                  <span>
                    {item.quantity} × {item.dishName}
                  </span>
                  <span className="tabular-nums">
                    {formatShortFcfa(item.unitPriceFcfa * item.quantity)}
                  </span>
                </div>
                {item.selectedOption && (
                  <div className="text-[11px] text-black/60 pl-3">*** {item.selectedOption}</div>
                )}
              </li>
            ))}
          </ul>

          {order.notes && (
            <div className="text-[11px] bg-amber-50 border border-amber-200 rounded-xl p-2 mb-3">
              <strong>Note cuisine :</strong> {order.notes}
            </div>
          )}

          <div className="flex items-center justify-between text-sm font-extrabold mb-1">
            <span>TOTAL NET (0% comm.)</span>
            <span className="tabular-nums">{formatFcfa(order.totalFcfa)}</span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-black/70">
            <span>Paiement : {getPaymentLabel(order.paymentMethod)}</span>
            <span className="font-bold">
              {order.paymentStatus === 'paid' ? 'PAYÉ ✓' : 'À ENCAISSER'}
            </span>
          </div>

          <div className="mt-3 pt-2.5 border-t border-dashed border-black/20 text-center text-xs font-bold text-[#1A1A1A]">
            Merci de votre commande
          </div>
        </div>

        {/* Actions Ticket */}
        <div className="p-4 bg-white border-t border-[var(--app-border)] space-y-2 no-print">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="py-2.5 px-3 rounded-xl foodi-soft border border-[var(--app-border-strong)] text-xs font-bold flex items-center justify-center gap-1.5 hover:border-[var(--brand-primary)]"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimer ticket</span>
            </button>
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="py-2.5 px-3 rounded-xl bg-[#16A34A] text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#15803D]"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Envoyer WhatsApp</span>
            </a>
          </div>

          <div className="flex gap-2">
            {statusMeta.nextStatus && onAdvanceStatus && (
              <button
                type="button"
                onClick={() => onAdvanceStatus(order)}
                className="flex-1 py-2.5 px-3 rounded-xl btn-brand text-xs font-bold"
              >
                {statusMeta.nextLabel}
              </button>
            )}
            {onOpenTracking && (
              <button
                type="button"
                onClick={() => onOpenTracking(order.trackingToken)}
                className="py-2.5 px-3 rounded-xl border border-[var(--app-border-strong)] text-xs font-bold flex items-center justify-center gap-1 hover:border-[var(--brand-primary)]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Suivi client</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
