import React, { useState } from 'react';
import { AlertTriangle, MessageCircle, Trash2, Users, X } from 'lucide-react';
import { useFoodi } from '../context/FoodiContext';
import { formatFcfa, formatRelativeTime, getPaymentLabel, sanitizePhone } from '../lib/format';
import type { Customer } from '../types/foodi';

export const CustomersView: React.FC<{ searchQuery: string }> = ({ searchQuery }) => {
  const { currentRestaurant, customers, deleteCustomer } = useFoodi();
  const [customerToDelete, setCustomerToDelete] = useState<Customer | null>(null);

  if (!currentRestaurant) return null;

  const q = searchQuery.trim().toLowerCase();
  const filtered = customers.filter(
    (c) =>
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      c.neighborhood.toLowerCase().includes(q)
  );

  const handleConfirmDelete = () => {
    if (!customerToDelete) return;
    deleteCustomer(customerToDelete.id);
    setCustomerToDelete(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold">
            Carnet Clients WhatsApp (100 % Propriété Restaurant)
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Chaque commande avec numéro WhatsApp enrichit automatiquement votre base clients fidèles.
          </p>
        </div>
        <div className="px-3.5 py-2 rounded-full foodi-card text-xs font-extrabold inline-flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
          <span>
            {filtered.length} fiche{filtered.length > 1 ? 's' : ''}
          </span>
        </div>
      </div>

      <div className="foodi-card rounded-[22px] p-4 sm:p-5 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="text-xs text-[var(--text-muted)] text-center py-10">
            Aucun client enregistré pour l&apos;instant.
          </div>
        ) : (
          <>
            {/* VUE MOBILE (< md) : Cartes clients 100% dans le cadre */}
            <div className="md:hidden space-y-3">
              {filtered.map((c) => {
                const msg = encodeURIComponent(
                  `Bonjour ${c.name} ! Merci pour votre fidélité chez ${currentRestaurant.name}. Découvrez nos plats du jour sur notre menu Foodi !`
                );
                const waUrl = `https://wa.me/${sanitizePhone(c.phone)}?text=${msg}`;
                return (
                  <article
                    key={c.id}
                    className="rounded-2xl p-3.5 bg-[var(--app-surface-soft)]/70 border border-[var(--app-border)] space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold break-words">{c.name}</div>
                        <div className="text-[11px] text-[var(--text-muted)] break-all">
                          {c.phone}
                        </div>
                      </div>
                      <div className="text-xs font-extrabold tabular-nums text-[var(--brand-primary)] shrink-0">
                        {formatFcfa(c.totalSpentFcfa)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-secondary)]">
                      <span>📍 {c.neighborhood || '—'}</span>
                      <span>
                        <strong>{c.ordersCount}</strong> cmd ({formatRelativeTime(c.lastOrderAt)})
                      </span>
                      <span>{getPaymentLabel(c.preferredPayment)}</span>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--app-border)]">
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#16A34A] text-white font-bold text-[11px] hover:bg-[#15803D] transition"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => setCustomerToDelete(c)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-red-50 text-red-600 border border-red-200 font-bold text-[11px] hover:bg-red-600 hover:text-white hover:border-red-600 transition"
                        title={`Supprimer la fiche de ${c.name}`}
                        aria-label={`Supprimer ${c.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Supprimer</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* VUE TABLETTE & DESKTOP (md+) : Tableau */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--app-border)] text-[11px] uppercase text-[var(--text-muted)]">
                    <th className="py-2.5 px-2">Client</th>
                    <th className="py-2.5 px-2">Zone / Quartier</th>
                    <th className="py-2.5 px-2 whitespace-nowrap">Commandes</th>
                    <th className="py-2.5 px-2 whitespace-nowrap">Paiement favori</th>
                    <th className="py-2.5 px-2 whitespace-nowrap">Total dépensé</th>
                    <th className="py-2.5 px-2 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((c) => {
                    const msg = encodeURIComponent(
                      `Bonjour ${c.name} ! Merci pour votre fidélité chez ${currentRestaurant.name}. Découvrez nos plats du jour sur notre menu Foodi !`
                    );
                    const waUrl = `https://wa.me/${sanitizePhone(c.phone)}?text=${msg}`;
                    return (
                      <tr
                        key={c.id}
                        className="border-b border-[var(--app-border)] last:border-b-0 hover:bg-[var(--app-surface-soft)]/70 transition"
                      >
                        <td className="py-3 px-2">
                          <div className="font-extrabold">{c.name}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">{c.phone}</div>
                        </td>
                        <td className="py-3 px-2">{c.neighborhood || '—'}</td>
                        <td className="py-3 px-2 whitespace-nowrap">
                          <strong>{c.ordersCount}</strong>{' '}
                          <span className="text-[11px] text-[var(--text-muted)]">
                            ({formatRelativeTime(c.lastOrderAt)})
                          </span>
                        </td>
                        <td className="py-3 px-2 whitespace-nowrap">
                          {getPaymentLabel(c.preferredPayment)}
                        </td>
                        <td className="py-3 px-2 font-extrabold tabular-nums whitespace-nowrap">
                          {formatFcfa(c.totalSpentFcfa)}
                        </td>
                        <td className="py-3 px-2 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#16A34A] text-white font-bold text-[11px] hover:bg-[#15803D] transition"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => setCustomerToDelete(c)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-red-50 text-red-600 border border-red-200 font-bold text-[11px] hover:bg-red-600 hover:text-white hover:border-red-600 transition"
                              title={`Supprimer la fiche de ${c.name}`}
                              aria-label={`Supprimer ${c.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span className="hidden lg:inline">Supprimer</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Modale de confirmation de suppression client */}
      {customerToDelete && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setCustomerToDelete(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-3xl p-5 sm:p-6 shadow-2xl border border-[var(--app-border)] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                    Supprimer cette fiche client ?
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Cette action retire le client de votre carnet WhatsApp.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCustomerToDelete(null)}
                className="w-8 h-8 rounded-full foodi-soft flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl foodi-soft border border-[var(--app-border)] p-3.5 text-xs space-y-1">
              <div className="font-extrabold text-[var(--text-primary)]">{customerToDelete.name}</div>
              <div className="text-[var(--text-secondary)]">
                {customerToDelete.phone} • {customerToDelete.neighborhood || 'Zone non précisée'}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {customerToDelete.ordersCount} commande(s) • Total{' '}
                <strong className="text-[var(--text-primary)]">
                  {formatFcfa(customerToDelete.totalSpentFcfa)}
                </strong>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCustomerToDelete(null)}
                className="px-4 py-2 rounded-full foodi-soft text-xs font-bold text-[var(--text-secondary)] hover:bg-black/5 transition"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-full bg-red-600 text-white text-xs font-extrabold hover:bg-red-700 inline-flex items-center gap-1.5 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Supprimer la fiche</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
