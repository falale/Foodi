import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  MessageCircle,
  Printer,
  Trash2,
  X
} from 'lucide-react';
import { useFoodi } from '../context/FoodiContext';
import {
  buildZReportWhatsAppUrl,
  exportOrdersToCsv,
  formatDateTime,
  formatFcfa,
  formatShortFcfa,
  getPaymentLabel,
  getServiceModeLabel,
  getStatusMeta
} from '../lib/format';
import type { CashClosure, Order } from '../types/foodi';

interface CashRegisterViewProps {
  onOpenTicket: (order: Order) => void;
  onOpenCalendar?: () => void;
}

function toLocalDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const CashRegisterView: React.FC<CashRegisterViewProps> = ({
  onOpenTicket,
  onOpenCalendar
}) => {
  const { currentRestaurant, orders, cashClosures, addCashClosure, deleteOrder, showToast } =
    useFoodi();
  const [dateFilter, setDateFilter] = useState<string>('');
  const [orderToDelete, setOrderToDelete] = useState<Order | null>(null);

  // Modale Clôture de caisse journalière (Rapport Z)
  const todayLocalKey = toLocalDateKey(new Date().toISOString());
  const [zModalOpen, setZModalOpen] = useState(false);
  const [zDate, setZDate] = useState<string>(todayLocalKey);
  const [countedCashInput, setCountedCashInput] = useState<string>('');
  const [zNotes, setZNotes] = useState<string>('');
  const [activeZReport, setActiveZReport] = useState<CashClosure | null>(null);

  const visibleOrders = useMemo(() => {
    if (!dateFilter) return orders;
    return orders.filter((o) => toLocalDateKey(o.createdAt) === dateFilter);
  }, [orders, dateFilter]);

  const zDayStats = useMemo(() => {
    const dayOrders = orders.filter((o) => toLocalDateKey(o.createdAt) === zDate);
    let grossRevenueFcfa = 0;
    let waveTotalFcfa = 0;
    let omTotalFcfa = 0;
    let cashTotalFcfa = 0;
    let expectedCashFcfa = 0;
    let unpaidTotalFcfa = 0;
    let ordersCount = 0;
    let cancelledCount = 0;

    for (const o of dayOrders) {
      if (o.status === 'cancelled') {
        cancelledCount += 1;
        continue;
      }
      ordersCount += 1;
      grossRevenueFcfa += o.totalFcfa;
      if (o.paymentMethod === 'wave') waveTotalFcfa += o.totalFcfa;
      else if (o.paymentMethod === 'orange_money') omTotalFcfa += o.totalFcfa;
      else {
        cashTotalFcfa += o.totalFcfa;
        if (o.paymentStatus === 'paid') expectedCashFcfa += o.totalFcfa;
      }
      if (o.paymentStatus !== 'paid') unpaidTotalFcfa += o.totalFcfa;
    }

    return {
      ordersCount,
      cancelledCount,
      grossRevenueFcfa,
      waveTotalFcfa,
      omTotalFcfa,
      cashTotalFcfa,
      expectedCashFcfa,
      unpaidTotalFcfa
    };
  }, [orders, zDate]);

  const openZModal = () => {
    const targetDate = dateFilter || todayLocalKey;
    setZDate(targetDate);
    const dayOrders = orders.filter(
      (o) => toLocalDateKey(o.createdAt) === targetDate && o.status !== 'cancelled'
    );
    const expectedCash = dayOrders
      .filter((o) => o.paymentMethod === 'cash' && o.paymentStatus === 'paid')
      .reduce((sum, o) => sum + o.totalFcfa, 0);
    setCountedCashInput(String(expectedCash));
    setZNotes('');
    setZModalOpen(true);
  };

  const handleSaveZClosure = (e: React.FormEvent) => {
    e.preventDefault();
    const counted = Math.max(0, parseInt(countedCashInput || '0', 10) || 0);
    const created = addCashClosure({
      closureDate: zDate,
      ordersCount: zDayStats.ordersCount,
      cancelledCount: zDayStats.cancelledCount,
      grossRevenueFcfa: zDayStats.grossRevenueFcfa,
      waveTotalFcfa: zDayStats.waveTotalFcfa,
      omTotalFcfa: zDayStats.omTotalFcfa,
      cashTotalFcfa: zDayStats.cashTotalFcfa,
      unpaidTotalFcfa: zDayStats.unpaidTotalFcfa,
      expectedCashFcfa: zDayStats.expectedCashFcfa,
      countedCashFcfa: counted,
      notes: zNotes
    });
    setZModalOpen(false);
    if (created) {
      setActiveZReport(created);
    }
  };

  const summary = useMemo(() => {
    let total = 0;
    let wave = 0;
    let om = 0;
    let cash = 0;
    let paid = 0;
    let pending = 0;

    for (const o of visibleOrders) {
      if (o.status === 'cancelled') continue;
      total += o.totalFcfa;
      if (o.paymentMethod === 'wave') wave += o.totalFcfa;
      else if (o.paymentMethod === 'orange_money') om += o.totalFcfa;
      else cash += o.totalFcfa;

      if (o.paymentStatus === 'paid') paid += o.totalFcfa;
      else pending += o.totalFcfa;
    }

    const activeCount = visibleOrders.filter((o) => o.status !== 'cancelled').length;
    const avgBasket = activeCount > 0 ? Math.round(total / activeCount) : 0;
    const savedVsDeliveryApps = Math.round(total * 0.25);

    return { total, wave, om, cash, paid, pending, avgBasket, savedVsDeliveryApps };
  }, [visibleOrders]);

  if (!currentRestaurant) return null;

  const pct = (val: number) => (summary.total > 0 ? Math.round((val / summary.total) * 100) : 0);

  const handleConfirmDelete = () => {
    if (!orderToDelete) return;
    deleteOrder(orderToDelete.id);
    setOrderToDelete(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold">Clôture de Caisse &amp; Analytique (0 % Commission)</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Répartition réelle de vos encaissements Wave, Orange Money et Espèces.
          </p>
        </div>
        <div className="w-full sm:w-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openZModal}
            className="flex-1 sm:flex-none min-h-[42px] btn-accent px-4 py-2.5 rounded-full text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-md"
          >
            <ClipboardCheck className="w-4 h-4 shrink-0" />
            <span>Clôturer la journée (Rapport Z)</span>
          </button>
          {onOpenCalendar && (
            <button
              type="button"
              onClick={onOpenCalendar}
              className="min-h-[42px] foodi-card px-3.5 py-2.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 hover:bg-[var(--app-surface-soft)] transition"
            >
              <CalendarDays className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
              <span>Calendrier</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              exportOrdersToCsv(visibleOrders, currentRestaurant.name);
              showToast('✓ Export CSV de la caisse téléchargé');
            }}
            className="min-h-[42px] btn-brand px-4 py-2.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* 4 Cartes Encaissement par Canal */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="foodi-card rounded-2xl p-4">
          <div className="text-xs font-bold text-[var(--text-muted)]">🌊 Wave (0 % frais)</div>
          <div className="text-xl font-extrabold tabular-nums mt-1">{formatFcfa(summary.wave)}</div>
          <div className="text-[11px] font-bold text-sky-600 mt-1">{pct(summary.wave)}% du total</div>
        </div>
        <div className="foodi-card rounded-2xl p-4">
          <div className="text-xs font-bold text-[var(--text-muted)]">🟠 Orange Money (0 %)</div>
          <div className="text-xl font-extrabold tabular-nums mt-1">{formatFcfa(summary.om)}</div>
          <div className="text-[11px] font-bold text-orange-600 mt-1">{pct(summary.om)}% du total</div>
        </div>
        <div className="foodi-card rounded-2xl p-4">
          <div className="text-xs font-bold text-[var(--text-muted)]">💵 Espèces (Comptoir)</div>
          <div className="text-xl font-extrabold tabular-nums mt-1">{formatFcfa(summary.cash)}</div>
          <div className="text-[11px] font-bold text-emerald-700 mt-1">{pct(summary.cash)}% du total</div>
        </div>
        <div className="foodi-card rounded-2xl p-4 border-emerald-200 bg-emerald-50/40">
          <div className="text-xs font-bold text-emerald-800">💎 Économisé vs Apps (25%)</div>
          <div className="text-xl font-extrabold tabular-nums mt-1 text-emerald-700">
            +{formatFcfa(summary.savedVsDeliveryApps)}
          </div>
          <div className="text-[11px] font-semibold text-emerald-700 mt-1">
            Panier moyen : {formatShortFcfa(summary.avgBasket)}
          </div>
        </div>
      </div>

      {/* Journal de Caisse (Cartes 100% responsive sur mobile + Tableau sur desktop) */}
      <div className="foodi-card rounded-[22px] p-4 sm:p-5 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-sm font-extrabold">Journal des Tickets ({visibleOrders.length})</h3>
            <div className="inline-flex items-center gap-1.5 bg-[var(--app-surface-soft)] border border-[var(--app-border)] rounded-full px-2.5 py-1">
              <CalendarDays className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                aria-label="Filtrer les tickets par date"
                className="bg-transparent text-[11px] font-bold outline-none text-[var(--text-primary)]"
              />
              {dateFilter && (
                <button
                  type="button"
                  onClick={() => setDateFilter('')}
                  className="text-[10px] font-extrabold text-[var(--brand-accent)] hover:underline pl-1"
                >
                  Tout
                </button>
              )}
            </div>
          </div>
          <div className="text-xs font-bold text-[var(--text-secondary)]">
            Encaissé : <strong className="text-emerald-700">{formatShortFcfa(summary.paid)}</strong> • À encaisser :{' '}
            <strong className="text-amber-700">{formatShortFcfa(summary.pending)}</strong>
          </div>
        </div>

        {visibleOrders.length === 0 ? (
          <div className="text-xs text-[var(--text-muted)] text-center py-10">
            {dateFilter
              ? 'Aucun ticket enregistré sur cette date.'
              : 'Aucun ticket dans le journal pour le moment.'}
          </div>
        ) : (
          <>
            {/* VUE MOBILE (< md) : Cartes tickets 100% dans le cadre sans scroll horizontal */}
            <div className="md:hidden space-y-3">
              {visibleOrders.map((ord) => {
                const meta = getStatusMeta(ord.status);
                return (
                  <article
                    key={ord.id}
                    onClick={() => onOpenTicket(ord)}
                    className="rounded-2xl p-3.5 bg-[var(--app-surface-soft)]/70 border border-[var(--app-border)] space-y-2.5 cursor-pointer active:scale-[0.99] transition"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-extrabold whitespace-nowrap text-[var(--text-primary)]">
                          {ord.orderNumber}
                        </span>
                        <span className="text-[11px] text-[var(--text-muted)] tabular-nums truncate">
                          {formatDateTime(ord.createdAt)}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${meta.pillClass}`}
                      >
                        {meta.shortLabel}
                      </span>
                    </div>

                    <div className="space-y-0.5 min-w-0">
                      <div className="text-xs font-extrabold text-[var(--text-primary)] break-words">
                        {ord.customerName}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] break-words">
                        {getServiceModeLabel(ord.serviceMode)} ({ord.tableOrZone})
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--app-border)]">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="font-semibold text-[var(--text-secondary)]">
                          {getPaymentLabel(ord.paymentMethod)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            ord.paymentStatus === 'paid'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {ord.paymentStatus === 'paid' ? 'Payé' : 'Attente'}
                        </span>
                      </div>
                      <div className="text-sm font-extrabold tabular-nums text-[var(--text-primary)]">
                        {formatFcfa(ord.totalFcfa)}
                      </div>
                    </div>

                    <div
                      className="flex items-center justify-end gap-2 pt-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => onOpenTicket(ord)}
                        className="px-3 py-1.5 rounded-full bg-white border border-[var(--app-border-strong)] text-[11px] font-bold text-[var(--text-primary)] inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Voir ticket</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setOrderToDelete(ord)}
                        className="px-3 py-1.5 rounded-full bg-red-50 text-red-600 border border-red-200 text-[11px] font-bold inline-flex items-center gap-1 hover:bg-red-600 hover:text-white transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Supprimer</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* VUE TABLETTE & DESKTOP (md+) : Tableau structuré */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--app-border)] text-[11px] uppercase text-[var(--text-muted)]">
                    <th className="py-2.5 px-2 whitespace-nowrap">Ticket</th>
                    <th className="py-2.5 px-2 whitespace-nowrap">Date</th>
                    <th className="py-2.5 px-2">Client / Mode</th>
                    <th className="py-2.5 px-2 whitespace-nowrap">Canal Paiement</th>
                    <th className="py-2.5 px-2 whitespace-nowrap">Statut</th>
                    <th className="py-2.5 px-2 text-right whitespace-nowrap">Montant Net</th>
                    <th className="py-2.5 px-2 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleOrders.map((ord) => {
                    const meta = getStatusMeta(ord.status);
                    return (
                      <tr
                        key={ord.id}
                        onClick={() => onOpenTicket(ord)}
                        className="border-b border-[var(--app-border)] last:border-b-0 hover:bg-[var(--app-surface-soft)] cursor-pointer transition"
                      >
                        <td className="py-3 px-2 font-extrabold whitespace-nowrap">
                          {ord.orderNumber}
                        </td>
                        <td className="py-3 px-2 text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
                          {formatDateTime(ord.createdAt)}
                        </td>
                        <td className="py-3 px-2 min-w-[160px]">
                          <div className="font-extrabold text-[var(--text-primary)] break-words">
                            {ord.customerName}
                          </div>
                          <div className="text-[11px] text-[var(--text-secondary)] break-words">
                            {getServiceModeLabel(ord.serviceMode)} ({ord.tableOrZone})
                          </div>
                        </td>
                        <td className="py-3 px-2 whitespace-nowrap">
                          {getPaymentLabel(ord.paymentMethod)}{' '}
                          <span
                            className={`ml-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              ord.paymentStatus === 'paid'
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {ord.paymentStatus === 'paid' ? 'Payé' : 'Attente'}
                          </span>
                        </td>
                        <td className="py-3 px-2 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${meta.pillClass}`}
                          >
                            {meta.shortLabel}
                          </span>
                        </td>
                        <td className="py-3 px-2 text-right font-extrabold tabular-nums whitespace-nowrap">
                          {formatFcfa(ord.totalFcfa)}
                        </td>
                        <td
                          className="py-3 px-2 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenTicket(ord)}
                              className="w-8 h-8 rounded-full foodi-soft border border-[var(--app-border)] inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--brand-primary)] hover:border-[var(--brand-primary)] transition"
                              title={`Voir le ticket ${ord.orderNumber}`}
                              aria-label={`Voir ${ord.orderNumber}`}
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setOrderToDelete(ord)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-red-50 text-red-600 border border-red-200 font-bold text-[11px] hover:bg-red-600 hover:text-white hover:border-red-600 transition"
                              title={`Supprimer le ticket ${ord.orderNumber}`}
                              aria-label={`Supprimer ${ord.orderNumber}`}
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

      {/* HISTORIQUE DES CLÔTURES DE CAISSE (RAPPORTS Z) */}
      <div className="foodi-card rounded-[22px] p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold flex items-center gap-1.5">
              <ClipboardCheck className="w-4 h-4 text-[var(--brand-accent)]" />
              <span>Clôtures de Caisse — Rapports Z ({cashClosures.length})</span>
            </h3>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Archives horodatées de vos fins de journée (sauvegardées dans Supabase Cloud).
            </p>
          </div>
          <button
            type="button"
            onClick={openZModal}
            className="px-3.5 py-2 rounded-full foodi-soft border border-[var(--app-border-strong)] text-xs font-extrabold hover:border-[var(--brand-accent)] transition"
          >
            + Nouvelle clôture Z
          </button>
        </div>

        {cashClosures.length === 0 ? (
          <div className="rounded-2xl foodi-soft border border-dashed border-[var(--app-border-strong)] p-5 text-center text-xs text-[var(--text-muted)]">
            Aucune clôture enregistrée pour le moment. En fin de service, cliquez sur{' '}
            <strong>Clôturer la journée (Rapport Z)</strong> pour vérifier votre tiroir-caisse et
            envoyer le bilan sur WhatsApp.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {cashClosures.slice(0, 8).map((cl) => {
              const waZUrl = buildZReportWhatsAppUrl(
                cl,
                currentRestaurant.name,
                currentRestaurant.whatsappPhone
              );
              const diffBadge =
                cl.cashDifferenceFcfa === 0
                  ? 'bg-emerald-100 text-emerald-800'
                  : cl.cashDifferenceFcfa > 0
                    ? 'bg-sky-100 text-sky-800'
                    : 'bg-red-100 text-red-700';
              return (
                <div
                  key={cl.id}
                  className="rounded-2xl foodi-soft border border-[var(--app-border)] p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold">
                        Rapport Z • {cl.closureDate}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        Par {cl.closedByName} • {cl.ordersCount} ticket(s)
                      </div>
                    </div>
                    <span className="text-sm font-extrabold tabular-nums text-[var(--brand-primary)] shrink-0">
                      {formatFcfa(cl.grossRevenueFcfa)}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5 text-[10.5px] font-bold">
                    <span className="px-2 py-0.5 rounded-full bg-white border border-[var(--app-border)]">
                      🌊 {formatShortFcfa(cl.waveTotalFcfa)}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-[var(--app-border)]">
                      🟠 {formatShortFcfa(cl.omTotalFcfa)}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-[var(--app-border)]">
                      💵 {formatShortFcfa(cl.countedCashFcfa)}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full ${diffBadge}`}>
                      Écart :{' '}
                      {cl.cashDifferenceFcfa === 0
                        ? '0 F ✓'
                        : `${cl.cashDifferenceFcfa > 0 ? '+' : ''}${formatShortFcfa(
                            cl.cashDifferenceFcfa
                          )}`}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveZReport(cl)}
                      className="flex-1 min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-[var(--app-border-strong)] text-[11px] font-extrabold inline-flex items-center justify-center gap-1 hover:border-[var(--brand-primary)]"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Voir / Imprimer</span>
                    </button>
                    <a
                      href={waZUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-h-[36px] px-3 py-1.5 rounded-xl bg-[#16A34A] text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1 hover:bg-[#15803D]"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* MODALE CRÉATION CLÔTURE Z JOURNALIÈRE */}
      {zModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setZModalOpen(false)}
        >
          <form
            onSubmit={handleSaveZClosure}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 pb-safe shadow-2xl border border-[var(--app-border)] space-y-4 max-h-[92dvh] overflow-y-auto overscroll-contain"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold">Clôture de Caisse (Rapport Z)</h3>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Vérifiez votre tiroir-caisse espèces avant de clôturer.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setZModalOpen(false)}
                className="w-9 h-9 rounded-full foodi-soft flex items-center justify-center"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                Date de la journée à clôturer
              </label>
              <input
                type="date"
                required
                value={zDate}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  setZDate(nextDate);
                  const expected = orders
                    .filter(
                      (o) =>
                        toLocalDateKey(o.createdAt) === nextDate &&
                        o.status !== 'cancelled' &&
                        o.paymentMethod === 'cash' &&
                        o.paymentStatus === 'paid'
                    )
                    .reduce((s, o) => s + o.totalFcfa, 0);
                  setCountedCashInput(String(expected));
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm font-bold"
              />
            </div>

            <div className="rounded-2xl foodi-soft border border-[var(--app-border)] p-3.5 space-y-2 text-xs">
              <div className="flex justify-between font-extrabold text-sm">
                <span>CA Net ({zDayStats.ordersCount} tickets)</span>
                <span className="tabular-nums text-[var(--brand-primary)]">
                  {formatFcfa(zDayStats.grossRevenueFcfa)}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-[var(--app-border)] text-center">
                <div className="bg-white rounded-xl p-2">
                  <div className="text-[10px] text-[var(--text-muted)]">🌊 Wave</div>
                  <div className="font-extrabold tabular-nums">
                    {formatShortFcfa(zDayStats.waveTotalFcfa)}
                  </div>
                </div>
                <div className="bg-white rounded-xl p-2">
                  <div className="text-[10px] text-[var(--text-muted)]">🟠 OM</div>
                  <div className="font-extrabold tabular-nums">
                    {formatShortFcfa(zDayStats.omTotalFcfa)}
                  </div>
                </div>
                <div className="bg-white rounded-xl p-2">
                  <div className="text-[10px] text-[var(--text-muted)]">💵 Espèces</div>
                  <div className="font-extrabold tabular-nums">
                    {formatShortFcfa(zDayStats.expectedCashFcfa)}
                  </div>
                </div>
              </div>
              {zDayStats.unpaidTotalFcfa > 0 && (
                <div className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1.5">
                  ⏳ Tickets encore « À encaisser » : {formatFcfa(zDayStats.unpaidTotalFcfa)}
                </div>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                Espèces réellement comptées en tiroir (FCFA) *
              </label>
              <input
                type="number"
                min={0}
                step={50}
                required
                value={countedCashInput}
                onChange={(e) => setCountedCashInput(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm font-extrabold tabular-nums"
              />
              {(() => {
                const counted = Math.max(0, parseInt(countedCashInput || '0', 10) || 0);
                const diff = counted - zDayStats.expectedCashFcfa;
                if (diff === 0) {
                  return (
                    <div className="mt-1.5 text-[11px] font-extrabold text-emerald-700">
                      ✓ Caisse espèces parfaitement équilibrée (écart : 0 FCFA)
                    </div>
                  );
                }
                return (
                  <div
                    className={`mt-1.5 text-[11px] font-extrabold ${
                      diff > 0 ? 'text-sky-700' : 'text-red-600'
                    }`}
                  >
                    {diff > 0
                      ? `ℹ️ Excédent de caisse : +${formatFcfa(diff)}`
                      : `⚠️ Manquant en caisse : ${formatFcfa(Math.abs(diff))}`}
                  </div>
                );
              })()}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                Note de fin de service (optionnel)
              </label>
              <input
                value={zNotes}
                onChange={(e) => setZNotes(e.target.value)}
                placeholder="Ex: Coup de feu midi, espèces remises au gérant..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-xs"
              />
            </div>

            <button
              type="submit"
              className="w-full min-h-[46px] py-3 rounded-full btn-accent text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-lg"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Valider &amp; Enregistrer le Rapport Z</span>
            </button>
          </form>
        </div>
      )}

      {/* MODALE RAPPORT Z IMPRIMABLE & PARTAGE WHATSAPP */}
      {activeZReport && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setActiveZReport(null)}
        >
          <div
            className="w-full max-w-md max-h-[92dvh] flex flex-col bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden border border-[var(--app-border)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--app-border)] no-print shrink-0">
              <div className="text-sm font-extrabold">Ticket Rapport Z — Clôture</div>
              <button
                type="button"
                onClick={() => setActiveZReport(null)}
                className="w-9 h-9 rounded-full foodi-soft flex items-center justify-center"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="printable-area p-5 sm:p-6 bg-[#FAF8F2] text-[#1A1A1A] overflow-y-auto space-y-3 text-xs">
              <div className="text-center border-b border-dashed border-black/20 pb-3">
                <div className="text-sm font-extrabold uppercase">{currentRestaurant.name}</div>
                <div className="text-[11px] text-black/65">
                  {currentRestaurant.city} • {currentRestaurant.country}
                </div>
                <div className="mt-1.5 text-sm font-extrabold">RAPPORT Z DU {activeZReport.closureDate}</div>
                <div className="text-[11px] text-black/60">
                  Clôturé par {activeZReport.closedByName} • {formatDateTime(activeZReport.createdAt)}
                </div>
              </div>

              <div className="space-y-1.5 border-b border-dashed border-black/20 pb-3">
                <div className="flex justify-between">
                  <span>Tickets valides</span>
                  <strong>{activeZReport.ordersCount}</strong>
                </div>
                {activeZReport.cancelledCount > 0 && (
                  <div className="flex justify-between text-black/65">
                    <span>Tickets annulés</span>
                    <span>{activeZReport.cancelledCount}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-extrabold pt-1">
                  <span>CA NET (0% comm.)</span>
                  <span className="tabular-nums">{formatFcfa(activeZReport.grossRevenueFcfa)}</span>
                </div>
              </div>

              <div className="space-y-1.5 border-b border-dashed border-black/20 pb-3">
                <div className="flex justify-between">
                  <span>🌊 Wave</span>
                  <strong className="tabular-nums">{formatFcfa(activeZReport.waveTotalFcfa)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>🟠 Orange Money</span>
                  <strong className="tabular-nums">{formatFcfa(activeZReport.omTotalFcfa)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>💵 Espèces attendues</span>
                  <strong className="tabular-nums">{formatFcfa(activeZReport.expectedCashFcfa)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>💵 Espèces comptées</span>
                  <strong className="tabular-nums">{formatFcfa(activeZReport.countedCashFcfa)}</strong>
                </div>
                <div className="flex justify-between font-extrabold">
                  <span>Écart tiroir espèces</span>
                  <span
                    className={`tabular-nums ${
                      activeZReport.cashDifferenceFcfa === 0
                        ? 'text-emerald-700'
                        : activeZReport.cashDifferenceFcfa > 0
                          ? 'text-sky-700'
                          : 'text-red-600'
                    }`}
                  >
                    {activeZReport.cashDifferenceFcfa === 0
                      ? '0 FCFA (Juste ✓)'
                      : `${activeZReport.cashDifferenceFcfa > 0 ? '+' : ''}${formatFcfa(
                          activeZReport.cashDifferenceFcfa
                        )}`}
                  </span>
                </div>
              </div>

              {activeZReport.notes && (
                <div className="text-[11px] bg-white rounded-xl p-2.5 border border-black/10">
                  <strong>Note :</strong> {activeZReport.notes}
                </div>
              )}
            </div>

            <div className="p-4 pb-safe bg-white border-t border-[var(--app-border)] grid grid-cols-2 gap-2 no-print shrink-0">
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[44px] py-2.5 px-3 rounded-xl foodi-soft border border-[var(--app-border-strong)] text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimer Z</span>
              </button>
              <a
                href={buildZReportWhatsAppUrl(
                  activeZReport,
                  currentRestaurant.name,
                  currentRestaurant.whatsappPhone
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] py-2.5 px-3 rounded-xl bg-[#16A34A] text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#15803D]"
              >
                <MessageCircle className="w-4 h-4" />
                <span>WhatsApp Gérant</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Modale de confirmation de suppression ticket */}
      {orderToDelete && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setOrderToDelete(null)}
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
                    Supprimer ce ticket du journal ?
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Le ticket sera retiré définitivement de votre historique de caisse.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOrderToDelete(null)}
                className="w-8 h-8 rounded-full foodi-soft flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl foodi-soft border border-[var(--app-border)] p-3.5 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-[var(--text-primary)]">
                  {orderToDelete.orderNumber} — {orderToDelete.customerName}
                </span>
                <span className="font-extrabold tabular-nums text-[var(--brand-accent)]">
                  {formatFcfa(orderToDelete.totalFcfa)}
                </span>
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                {formatDateTime(orderToDelete.createdAt)} •{' '}
                {getServiceModeLabel(orderToDelete.serviceMode)} ({orderToDelete.tableOrZone})
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setOrderToDelete(null)}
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
                <span>Supprimer le ticket</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
