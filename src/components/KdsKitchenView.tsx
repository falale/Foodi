import React, { useState } from 'react';
import { BellRing, Clock, MessageCircle, Printer, Volume2, VolumeX } from 'lucide-react';
import { useFoodi } from '../context/FoodiContext';
import {
  buildOrderWhatsAppUrl,
  formatRelativeTime,
  formatShortFcfa,
  getPaymentLabel,
  getServiceModeLabel,
  getStatusMeta
} from '../lib/format';
import type { Order, OrderStatus, ServiceMode } from '../types/foodi';

interface KdsKitchenViewProps {
  onOpenTicket: (order: Order) => void;
}

export const KdsKitchenView: React.FC<KdsKitchenViewProps> = ({ onOpenTicket }) => {
  const {
    currentRestaurant,
    orders,
    updateOrderStatus,
    toggleOrderPaid,
    kitchenSoundEnabled,
    toggleKitchenSound,
    testKitchenSound,
    showToast
  } = useFoodi();
  const [filterMode, setFilterMode] = useState<'all' | ServiceMode>('all');
  const [mobileColIdx, setMobileColIdx] = useState<number>(0);

  if (!currentRestaurant) return null;

  const filtered = orders.filter((o) => filterMode === 'all' || o.serviceMode === filterMode);

  const columns: Array<{ title: string; emoji: string; statuses: OrderStatus[] }> = [
    { title: 'À lancer', emoji: '🔔', statuses: ['pending'] },
    { title: 'En cuisine', emoji: '🔥', statuses: ['preparing'] },
    { title: 'Prêtes / En route', emoji: '✅', statuses: ['ready', 'on_way'] }
  ];

  const delivered = filtered.filter((o) => o.status === 'delivered');

  const handleAdvance = (ord: Order) => {
    const meta = getStatusMeta(ord.status);
    if (!meta.nextStatus) return;
    updateOrderStatus(ord.id, meta.nextStatus);
    showToast(`${ord.orderNumber} → ${getStatusMeta(meta.nextStatus).label}`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold">Écran Cuisine KDS (1 Tap = 1 Action)</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Toutes les commandes comptoir, QR Table et WhatsApp arrivent ici en temps réel.
          </p>
        </div>

        <div className="w-full sm:w-auto flex flex-wrap items-center gap-2">
          {/* Contrôle Sonnette KDS (Web Audio hors-ligne) */}
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleKitchenSound}
              className={`min-h-[38px] px-3 py-1.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 border transition ${
                kitchenSoundEnabled
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'foodi-soft border-[var(--app-border-strong)] text-[var(--text-muted)]'
              }`}
              title="Activer ou couper la sonnette automatique lors d'une nouvelle commande"
            >
              {kitchenSoundEnabled ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              <span>{kitchenSoundEnabled ? 'Sonnette ON' : 'Muet'}</span>
            </button>
            <button
              type="button"
              onClick={testKitchenSound}
              className="min-h-[38px] px-3 py-1.5 rounded-full foodi-card text-xs font-bold inline-flex items-center gap-1 hover:border-[var(--brand-primary)] transition"
              title="Tester la sonnette cuisine et déverrouiller le son sur ce téléphone"
            >
              <BellRing className="w-3.5 h-3.5 text-[var(--brand-accent)]" />
              <span>Tester</span>
            </button>
          </div>

          <div className="w-full sm:w-auto flex overflow-x-auto no-scrollbar p-1 rounded-2xl sm:rounded-full foodi-card gap-1">
            {[
              { id: 'all', label: 'Toutes' },
              { id: 'dine_in', label: '🍽️ Sur place' },
              { id: 'takeaway', label: '🛍️ Emporter' },
              { id: 'delivery', label: '🛵 Livraison' }
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id as 'all' | ServiceMode)}
                className={`shrink-0 whitespace-nowrap min-h-[36px] px-3 py-1.5 rounded-xl sm:rounded-full text-xs font-bold transition ${
                  filterMode === f.id ? 'btn-brand' : 'text-[var(--text-secondary)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Onglets mobiles rapides (évite de scroller 3 colonnes empilées sur smartphone) */}
      <div className="grid grid-cols-3 gap-1.5 lg:hidden">
        {columns.map((col, idx) => {
          const count = filtered.filter((o) => col.statuses.includes(o.status)).length;
          const active = mobileColIdx === idx;
          return (
            <button
              key={col.title}
              type="button"
              onClick={() => setMobileColIdx(idx)}
              className={`min-h-[44px] px-2 py-2 rounded-2xl text-[11px] font-extrabold border flex flex-col items-center justify-center gap-0.5 transition ${
                active
                  ? 'btn-brand border-transparent shadow-sm'
                  : 'foodi-card text-[var(--text-secondary)]'
              }`}
            >
              <span>
                {col.emoji} {col.title.split(' /')[0]}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                  active ? 'bg-white/20 text-white' : 'foodi-soft text-[var(--text-primary)]'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* 3 Colonnes Opérationnelles */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        {columns.map((col, idx) => {
          const list = filtered.filter((o) => col.statuses.includes(o.status));
          return (
            <div
              key={col.title}
              className={`foodi-card rounded-[22px] p-3.5 sm:p-4 space-y-3 ${
                mobileColIdx === idx ? 'block' : 'hidden lg:block'
              }`}
            >
              <div className="flex items-center justify-between pb-2 border-b border-[var(--app-border)]">
                <span className="text-sm font-extrabold">
                  {col.emoji} {col.title}
                </span>
                <span className="px-2.5 py-0.5 rounded-full foodi-soft text-xs font-extrabold">
                  {list.length}
                </span>
              </div>

              {list.length === 0 ? (
                <div className="text-xs text-[var(--text-muted)] text-center py-8">
                  Aucun ticket dans cette colonne
                </div>
              ) : (
                <div className="space-y-3">
                  {list.map((ord) => {
                    const meta = getStatusMeta(ord.status);
                    const waUrl = buildOrderWhatsAppUrl(
                      ord,
                      currentRestaurant.name,
                      ord.customerPhone || currentRestaurant.whatsappPhone
                    );
                    return (
                      <div
                        key={ord.id}
                        className="rounded-2xl p-3.5 foodi-soft border border-[var(--app-border)] space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-extrabold">{ord.orderNumber}</span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${meta.pillClass}`}>
                              {meta.shortLabel}
                            </span>
                          </div>
                          <span className="text-[11px] text-[var(--text-muted)] inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatRelativeTime(ord.createdAt)}
                          </span>
                        </div>

                        <div className="text-xs font-bold flex items-center justify-between">
                          <span>
                            {getServiceModeLabel(ord.serviceMode)} • {ord.tableOrZone}
                          </span>
                          <span className="tabular-nums">{formatShortFcfa(ord.totalFcfa)}</span>
                        </div>

                        <div className="text-[11px] text-[var(--text-secondary)]">
                          Client : <strong>{ord.customerName}</strong> • {getPaymentLabel(ord.paymentMethod)}{' '}
                          <button
                            type="button"
                            onClick={() => toggleOrderPaid(ord.id)}
                            className={`ml-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              ord.paymentStatus === 'paid'
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {ord.paymentStatus === 'paid' ? 'Payé ✓' : 'À payer'}
                          </button>
                        </div>

                        <ul className="space-y-1 text-xs bg-white rounded-xl p-2.5 border border-[var(--app-border)]">
                          {ord.items.map((it) => (
                            <li key={it.id} className="font-semibold">
                              {it.quantity}× {it.dishName}
                              {it.selectedOption && (
                                <span className="text-[11px] font-normal text-[var(--text-muted)]">
                                  {' '}
                                  ({it.selectedOption})
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>

                        <div className="flex items-center gap-2 pt-1">
                          {meta.nextStatus && (
                            <button
                              type="button"
                              onClick={() => handleAdvance(ord)}
                              className="flex-1 min-h-[44px] py-2.5 px-3 rounded-xl btn-brand text-xs font-extrabold"
                            >
                              {meta.nextLabel}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenTicket(ord)}
                            className="w-11 h-11 rounded-xl bg-white border border-[var(--app-border-strong)] hover:border-[var(--brand-primary)] flex items-center justify-center shrink-0"
                            title="Voir / Imprimer le ticket"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-11 h-11 rounded-xl bg-[#16A34A] text-white hover:bg-[#15803D] flex items-center justify-center shrink-0"
                            title="Notifier le client sur WhatsApp"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Historique récent Livrées / Servies */}
      {delivered.length > 0 && (
        <div className="foodi-card rounded-[22px] p-4 sm:p-5">
          <h3 className="text-sm font-extrabold mb-3">
            🎉 Terminées / Servies ({delivered.length})
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {delivered.slice(0, 6).map((ord) => (
              <button
                key={ord.id}
                type="button"
                onClick={() => onOpenTicket(ord)}
                className="text-left p-3 rounded-2xl foodi-soft border border-[var(--app-border)] hover:border-[var(--brand-primary)] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-extrabold">{ord.orderNumber}</div>
                  <div className="text-[11px] text-[var(--text-muted)] truncate">
                    {ord.customerName} • {ord.tableOrZone}
                  </div>
                </div>
                <span className="text-xs font-extrabold tabular-nums text-emerald-700">
                  {formatShortFcfa(ord.totalFcfa)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
