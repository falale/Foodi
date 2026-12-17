import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Eye,
  MessageCircle,
  Plus,
  Receipt,
  Sparkles,
  Trash2,
  Users,
  X
} from 'lucide-react';
import { useFoodi } from '../context/FoodiContext';
import {
  formatFcfa,
  formatShortFcfa,
  getPaymentLabel,
  getServiceModeLabel,
  getStatusMeta,
  sanitizePhone
} from '../lib/format';
import type { CalendarEvent, CalendarEventType, Order } from '../types/foodi';

interface CalendarViewProps {
  onOpenTicket: (order: Order) => void;
}

const MONTH_NAMES = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre'
];

const WEEKDAYS_SHORT = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const WEEKDAYS_TINY = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const WEEKDAYS_LONG = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

const EVENT_TYPE_META: Record<
  CalendarEventType,
  {
    label: string;
    short: string;
    emoji: string;
    pillCls: string;
    dotCls: string;
  }
> = {
  reservation: {
    label: 'Réservation table',
    short: 'Réservation',
    emoji: '🍽️',
    pillCls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    dotCls: 'bg-emerald-500'
  },
  catering: {
    label: 'Traiteur / Groupe',
    short: 'Traiteur',
    emoji: '🎉',
    pillCls: 'bg-amber-100 text-amber-900 border-amber-200',
    dotCls: 'bg-amber-500'
  },
  supply: {
    label: 'Marché & Stock',
    short: 'Stock',
    emoji: '📦',
    pillCls: 'bg-sky-100 text-sky-800 border-sky-200',
    dotCls: 'bg-sky-500'
  },
  promo: {
    label: 'Plat du jour / Promo',
    short: 'Promo',
    emoji: '📢',
    pillCls: 'bg-purple-100 text-purple-800 border-purple-200',
    dotCls: 'bg-purple-500'
  }
};

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function isoToDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return toDateKey(d);
}

function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function formatFrenchFullDate(key: string): string {
  const d = parseDateKey(key);
  const wd = WEEKDAYS_LONG[d.getDay()];
  const month = MONTH_NAMES[d.getMonth()].toLowerCase();
  return `${wd} ${d.getDate()} ${month} ${d.getFullYear()}`;
}

function formatOrderTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

/** Retourne les 42 cases (6 semaines, lundi → dimanche) pour un mois donné */
function buildMonthGrid(year: number, monthIndex: number): Array<{ date: Date; key: string; inMonth: boolean }> {
  const firstOfMonth = new Date(year, monthIndex, 1);
  // getDay(): 0=Dim .. 6=Sam -> décalage Lundi=0 .. Dimanche=6
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const gridStart = new Date(year, monthIndex, 1 - startOffset);

  const cells: Array<{ date: Date; key: string; inMonth: boolean }> = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    cells.push({
      date: d,
      key: toDateKey(d),
      inMonth: d.getMonth() === monthIndex
    });
  }
  return cells;
}

/** Retourne les 7 jours (lundi → dimanche) de la semaine contenant `selectedKey` */
function buildWeekStrip(selectedKey: string): Array<{ date: Date; key: string; inMonth: boolean }> {
  const base = parseDateKey(selectedKey);
  const offset = (base.getDay() + 6) % 7;
  const monday = new Date(base.getFullYear(), base.getMonth(), base.getDate() - offset);
  const cells: Array<{ date: Date; key: string; inMonth: boolean }> = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    cells.push({
      date: d,
      key: toDateKey(d),
      inMonth: true
    });
  }
  return cells;
}

export const CalendarView: React.FC<CalendarViewProps> = ({ onOpenTicket }) => {
  const {
    currentRestaurant,
    orders,
    calendarEvents,
    addCalendarEvent,
    toggleCalendarEventDone,
    deleteCalendarEvent,
    deleteOrder
  } = useFoodi();

  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const todayDate = useMemo(() => parseDateKey(todayKey), [todayKey]);

  const [viewMode, setViewMode] = useState<'month' | 'week'>('month');
  const [viewYear, setViewYear] = useState<number>(todayDate.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(todayDate.getMonth());
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);

  // Modale ajout événement
  const [modalOpen, setModalOpen] = useState(false);
  const [evtTitle, setEvtTitle] = useState('');
  const [evtDate, setEvtDate] = useState(todayKey);
  const [evtTime, setEvtTime] = useState('13:00');
  const [evtType, setEvtType] = useState<CalendarEventType>('reservation');
  const [evtCustomer, setEvtCustomer] = useState('');
  const [evtPhone, setEvtPhone] = useState('+221 77 ');
  const [evtGuests, setEvtGuests] = useState('4');
  const [evtNotes, setEvtNotes] = useState('');

  // Confirmation suppression ticket depuis le calendrier
  const [orderToDelete, setOrderToDelete] = useState<Order | null>(null);

  // Indexation rapide des commandes et événements par date (YYYY-MM-DD)
  const ordersByDate = useMemo(() => {
    const map = new Map<string, Order[]>();
    for (const o of orders) {
      const k = isoToDateKey(o.createdAt);
      if (!k) continue;
      const list = map.get(k);
      if (list) list.push(o);
      else map.set(k, [o]);
    }
    return map;
  }, [orders]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const e of calendarEvents) {
      const list = map.get(e.date);
      if (list) list.push(e);
      else map.set(e.date, [e]);
    }
    return map;
  }, [calendarEvents]);

  const monthCells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);
  const weekCells = useMemo(() => buildWeekStrip(selectedDate), [selectedDate]);

  // Statistiques du mois affiché
  const monthStats = useMemo(() => {
    const prefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`;
    let revenue = 0;
    let ordersCount = 0;
    let bestDayKey = '';
    let bestDayRevenue = 0;

    for (const [dayKey, dayOrders] of ordersByDate.entries()) {
      if (!dayKey.startsWith(prefix)) continue;
      let dayTotal = 0;
      for (const o of dayOrders) {
        if (o.status === 'cancelled') continue;
        dayTotal += o.totalFcfa;
        ordersCount += 1;
      }
      revenue += dayTotal;
      if (dayTotal > bestDayRevenue) {
        bestDayRevenue = dayTotal;
        bestDayKey = dayKey;
      }
    }

    const monthEvents = calendarEvents.filter((e) => e.date.startsWith(prefix));
    const pendingEvents = monthEvents.filter((e) => !e.isDone).length;

    return {
      revenue,
      ordersCount,
      eventsTotal: monthEvents.length,
      pendingEvents,
      bestDayKey,
      bestDayRevenue
    };
  }, [ordersByDate, calendarEvents, viewYear, viewMonth]);

  if (!currentRestaurant) return null;

  const selectedOrders = ordersByDate.get(selectedDate) ?? [];
  const selectedEvents = eventsByDate.get(selectedDate) ?? [];
  const selectedDayRevenue = selectedOrders
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + o.totalFcfa, 0);

  const shiftPeriod = (delta: number) => {
    if (viewMode === 'month') {
      const next = new Date(viewYear, viewMonth + delta, 1);
      setViewYear(next.getFullYear());
      setViewMonth(next.getMonth());
    } else {
      const cur = parseDateKey(selectedDate);
      const next = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() + delta * 7);
      setSelectedDate(toDateKey(next));
      setViewYear(next.getFullYear());
      setViewMonth(next.getMonth());
    }
  };

  const goToday = () => {
    setViewYear(todayDate.getFullYear());
    setViewMonth(todayDate.getMonth());
    setSelectedDate(todayKey);
  };

  const openCreateModal = (dateKey: string) => {
    setEvtDate(dateKey);
    setEvtTitle('');
    setEvtTime('13:00');
    setEvtType('reservation');
    setEvtCustomer('');
    setEvtPhone('+221 77 ');
    setEvtGuests('4');
    setEvtNotes('');
    setModalOpen(true);
  };

  const handleCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evtTitle.trim() || !evtDate) return;

    const parsedGuests = Number(evtGuests);
    addCalendarEvent({
      date: evtDate,
      time: evtTime,
      title: evtTitle,
      type: evtType,
      customerName: evtCustomer.trim() || undefined,
      customerPhone: evtPhone.trim().length > 8 ? evtPhone.trim() : undefined,
      guestsCount: evtType === 'reservation' || evtType === 'catering' ? parsedGuests : undefined,
      notes: evtNotes.trim() || undefined
    });

    const d = parseDateKey(evtDate);
    setSelectedDate(evtDate);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setModalOpen(false);
  };

  const renderCellSummary = (cellKey: string) => {
    const dayOrders = (ordersByDate.get(cellKey) ?? []).filter((o) => o.status !== 'cancelled');
    const dayEvents = eventsByDate.get(cellKey) ?? [];
    const dayRev = dayOrders.reduce((s, o) => s + o.totalFcfa, 0);
    return { dayOrders, dayEvents, dayRev };
  };

  return (
    <div className="space-y-5">
      {/* En-tête */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-[var(--brand-primary)]" />
            <span>Calendrier d&apos;Activité &amp; Réservations</span>
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Suivez vos recettes journalières, réservations de tables, commandes traiteur et stocks.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openCreateModal(selectedDate)}
          className="btn-accent px-4 py-2.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Planifier un événement</span>
        </button>
      </div>

      {/* 4 Cartes KPI du mois */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="foodi-card rounded-2xl p-3.5 sm:p-4">
          <div className="text-[11px] font-bold text-[var(--text-muted)]">
            CA {MONTH_NAMES[viewMonth]}
          </div>
          <div className="text-base sm:text-xl font-extrabold tabular-nums mt-1 text-[var(--text-primary)]">
            {formatFcfa(monthStats.revenue)}
          </div>
          <div className="text-[10.5px] font-bold text-emerald-700 mt-1">
            0 % commission conservée
          </div>
        </div>

        <div className="foodi-card rounded-2xl p-3.5 sm:p-4">
          <div className="text-[11px] font-bold text-[var(--text-muted)]">Tickets du mois</div>
          <div className="text-base sm:text-xl font-extrabold tabular-nums mt-1">
            {monthStats.ordersCount}
          </div>
          <div className="text-[10.5px] text-[var(--text-secondary)] mt-1">
            Sur place, emporter &amp; livraison
          </div>
        </div>

        <div className="foodi-card rounded-2xl p-3.5 sm:p-4">
          <div className="text-[11px] font-bold text-[var(--text-muted)]">Événements planifiés</div>
          <div className="text-base sm:text-xl font-extrabold tabular-nums mt-1">
            {monthStats.eventsTotal}
          </div>
          <div className="text-[10.5px] font-bold text-[var(--brand-accent)] mt-1">
            {monthStats.pendingEvents} à venir / en cours
          </div>
        </div>

        <div className="foodi-card rounded-2xl p-3.5 sm:p-4">
          <div className="text-[11px] font-bold text-[var(--text-muted)]">Meilleure journée</div>
          <div className="text-base sm:text-xl font-extrabold tabular-nums mt-1 text-[var(--brand-primary)]">
            {monthStats.bestDayRevenue > 0 ? formatShortFcfa(monthStats.bestDayRevenue) : '—'}
          </div>
          <div className="text-[10.5px] text-[var(--text-secondary)] mt-1 truncate">
            {monthStats.bestDayKey
              ? `${parseDateKey(monthStats.bestDayKey).getDate()} ${MONTH_NAMES[viewMonth]}`
              : 'Aucune vente ce mois'}
          </div>
        </div>
      </div>

      {/* Corps principal : Grille Calendrier + Panneau Détail du Jour */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_370px] gap-5 items-start">
        {/* COLONNE GAUCHE : CALENDRIER INTERACTIF */}
        <div className="foodi-card rounded-[24px] p-3.5 sm:p-5 space-y-4">
          {/* Barre de contrôle Mois / Semaine */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => shiftPeriod(-1)}
                className="w-9 h-9 rounded-full foodi-soft border border-[var(--app-border)] flex items-center justify-center hover:border-[var(--brand-primary)] transition"
                aria-label="Période précédente"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <h3 className="text-sm sm:text-base font-extrabold min-w-[140px] sm:min-w-[175px] text-center">
                {MONTH_NAMES[viewMonth]} {viewYear}
              </h3>

              <button
                type="button"
                onClick={() => shiftPeriod(1)}
                className="w-9 h-9 rounded-full foodi-soft border border-[var(--app-border)] flex items-center justify-center hover:border-[var(--brand-primary)] transition"
                aria-label="Période suivante"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={goToday}
                className="ml-1 px-3 py-1.5 rounded-full foodi-soft border border-[var(--app-border)] text-[11px] font-extrabold text-[var(--brand-primary)] hover:bg-[var(--brand-primary-soft)] transition"
              >
                Aujourd&apos;hui
              </button>
            </div>

            {/* Sélecteur Vue Mois / Semaine */}
            <div className="inline-flex items-center p-1 rounded-full foodi-soft border border-[var(--app-border)]">
              <button
                type="button"
                onClick={() => setViewMode('month')}
                className={`px-3 py-1 rounded-full text-[11px] font-extrabold transition ${
                  viewMode === 'month'
                    ? 'bg-[var(--brand-primary)] text-white shadow-sm'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Mois
              </button>
              <button
                type="button"
                onClick={() => setViewMode('week')}
                className={`px-3 py-1 rounded-full text-[11px] font-extrabold transition ${
                  viewMode === 'week'
                    ? 'bg-[var(--brand-primary)] text-white shadow-sm'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Semaine
              </button>
            </div>
          </div>

          {/* En-tête des jours de la semaine */}
          <div className="grid grid-cols-7 gap-1 sm:gap-2 text-center">
            {WEEKDAYS_SHORT.map((label, idx) => (
              <div
                key={label}
                className="py-1.5 text-[10.5px] sm:text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]"
              >
                <span className="hidden sm:inline">{label}</span>
                <span className="sm:hidden">{WEEKDAYS_TINY[idx]}</span>
              </div>
            ))}
          </div>

          {/* GRILLE MENSUELLE RESPONSIVE */}
          {viewMode === 'month' ? (
            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {monthCells.map((cell) => {
                const { dayOrders, dayEvents, dayRev } = renderCellSummary(cell.key);
                const isToday = cell.key === todayKey;
                const isSelected = cell.key === selectedDate;

                return (
                  <button
                    key={cell.key}
                    type="button"
                    onClick={() => {
                      setSelectedDate(cell.key);
                      if (!cell.inMonth) {
                        setViewYear(cell.date.getFullYear());
                        setViewMonth(cell.date.getMonth());
                      }
                    }}
                    className={`group relative rounded-xl sm:rounded-2xl p-1.5 sm:p-2 min-h-[58px] sm:min-h-[86px] md:min-h-[96px] text-left flex flex-col justify-between border transition ${
                      isSelected
                        ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)] shadow-md'
                        : isToday
                          ? 'bg-[var(--brand-accent-soft)] border-[var(--brand-accent)] text-[var(--text-primary)]'
                          : cell.inMonth
                            ? 'bg-[var(--app-surface)] border-[var(--app-border)] hover:border-[var(--brand-primary)] hover:bg-[var(--app-surface-soft)]'
                            : 'bg-[var(--app-surface-soft)]/50 border-transparent text-[var(--text-muted)] opacity-55 hover:opacity-90'
                    }`}
                  >
                    {/* Numéro du jour + pastille Aujourd'hui */}
                    <div className="flex items-center justify-between gap-1 w-full">
                      <span
                        className={`text-[11px] sm:text-xs font-extrabold tabular-nums leading-none ${
                          isToday && !isSelected ? 'text-[var(--brand-accent)]' : ''
                        }`}
                      >
                        {cell.date.getDate()}
                      </span>
                      {dayOrders.length > 0 && (
                        <span
                          className={`px-1 sm:px-1.5 py-0.5 rounded-full text-[9px] font-extrabold tabular-nums leading-none ${
                            isSelected
                              ? 'bg-white/20 text-white'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {dayOrders.length}
                        </span>
                      )}
                    </div>

                    {/* Contenu adaptatif mobile vs desktop */}
                    <div className="space-y-1 w-full mt-1">
                      {/* Desktop / Tablette : CA + étiquette événement */}
                      {dayRev > 0 && (
                        <div
                          className={`hidden sm:block text-[10px] font-extrabold tabular-nums truncate ${
                            isSelected ? 'text-white/95' : 'text-emerald-700'
                          }`}
                        >
                          {formatShortFcfa(dayRev)}
                        </div>
                      )}

                      {dayEvents.length > 0 && (
                        <div className="hidden sm:flex flex-col gap-0.5">
                          {dayEvents.slice(0, 2).map((evt) => (
                            <div
                              key={evt.id}
                              className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-md truncate ${
                                isSelected
                                  ? 'bg-white/15 text-white'
                                  : EVENT_TYPE_META[evt.type].pillCls
                              }`}
                            >
                              {EVENT_TYPE_META[evt.type].emoji} {evt.title}
                            </div>
                          ))}
                          {dayEvents.length > 2 && (
                            <div
                              className={`text-[9px] font-bold ${
                                isSelected ? 'text-white/80' : 'text-[var(--text-muted)]'
                              }`}
                            >
                              +{dayEvents.length - 2} autre(s)
                            </div>
                          )}
                        </div>
                      )}

                      {/* Mobile : pastilles colorées compactes */}
                      {(dayEvents.length > 0 || dayRev > 0) && (
                        <div className="flex sm:hidden items-center gap-0.5 flex-wrap">
                          {dayRev > 0 && (
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isSelected ? 'bg-white' : 'bg-emerald-500'
                              }`}
                            />
                          )}
                          {dayEvents.slice(0, 3).map((evt) => (
                            <span
                              key={evt.id}
                              className={`w-1.5 h-1.5 rounded-full ${
                                isSelected ? 'bg-amber-300' : EVENT_TYPE_META[evt.type].dotCls
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            /* VUE SEMAINE RESPONSIVE (ULTRA LISIBLE SUR MOBILE & TABLETTE) */
            <div className="grid grid-cols-1 sm:grid-cols-7 gap-2">
              {weekCells.map((cell, idx) => {
                const { dayOrders, dayEvents, dayRev } = renderCellSummary(cell.key);
                const isToday = cell.key === todayKey;
                const isSelected = cell.key === selectedDate;

                return (
                  <button
                    key={cell.key}
                    type="button"
                    onClick={() => setSelectedDate(cell.key)}
                    className={`rounded-2xl p-3 text-left border transition flex sm:flex-col justify-between gap-2 sm:min-h-[170px] ${
                      isSelected
                        ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)] shadow-md'
                        : isToday
                          ? 'bg-[var(--brand-accent-soft)] border-[var(--brand-accent)]'
                          : 'bg-[var(--app-surface)] border-[var(--app-border)] hover:border-[var(--brand-primary)]'
                    }`}
                  >
                    <div className="flex sm:flex-col items-center sm:items-start gap-2 sm:gap-0.5">
                      <span
                        className={`text-[10.5px] font-extrabold uppercase ${
                          isSelected ? 'text-white/75' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {WEEKDAYS_SHORT[idx]}
                      </span>
                      <span className="text-lg font-extrabold tabular-nums leading-tight">
                        {cell.date.getDate()}
                      </span>
                    </div>

                    <div className="flex-1 sm:flex-none space-y-1.5">
                      {dayRev > 0 ? (
                        <div
                          className={`text-[11px] font-extrabold tabular-nums ${
                            isSelected ? 'text-emerald-200' : 'text-emerald-700'
                          }`}
                        >
                          {formatShortFcfa(dayRev)} ({dayOrders.length} t.)
                        </div>
                      ) : (
                        <div
                          className={`text-[10.5px] ${
                            isSelected ? 'text-white/60' : 'text-[var(--text-muted)]'
                          }`}
                        >
                          0 ticket
                        </div>
                      )}

                      {dayEvents.map((evt) => (
                        <div
                          key={evt.id}
                          className={`text-[10px] font-bold px-2 py-1 rounded-lg truncate ${
                            isSelected
                              ? 'bg-white/15 text-white'
                              : EVENT_TYPE_META[evt.type].pillCls
                          }`}
                        >
                          {evt.time} • {evt.title}
                        </div>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Légende des couleurs */}
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--app-border)] text-[11px] text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              Réservation / Ventes
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              Traiteur / Groupe
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
              Marché &amp; Stock
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
              Promo / Plat du jour
            </span>
          </div>
        </div>

        {/* COLONNE DROITE : AGENDA & TICKETS DU JOUR SÉLECTIONNÉ */}
        <aside className="foodi-card rounded-[24px] p-4 sm:p-5 space-y-5">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--app-border)]">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{selectedDate === todayKey ? "Aujourd'hui" : 'Journée sélectionnée'}</span>
              </div>
              <h3 className="text-sm sm:text-base font-extrabold capitalize mt-0.5">
                {formatFrenchFullDate(selectedDate)}
              </h3>
              <div className="text-xs text-[var(--text-secondary)] mt-1">
                Recette du jour :{' '}
                <strong className="text-emerald-700 tabular-nums">
                  {formatFcfa(selectedDayRevenue)}
                </strong>{' '}
                • {selectedOrders.length} ticket(s)
              </div>
            </div>

            <button
              type="button"
              onClick={() => openCreateModal(selectedDate)}
              className="w-9 h-9 rounded-full btn-accent flex items-center justify-center shrink-0"
              title="Ajouter un événement sur cette journée"
              aria-label="Ajouter un événement sur cette journée"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {/* 1. Événements & Réservations du jour */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                Réservations &amp; Rappels ({selectedEvents.length})
              </h4>
            </div>

            {selectedEvents.length === 0 ? (
              <div className="rounded-2xl foodi-soft border border-dashed border-[var(--app-border-strong)] p-4 text-center space-y-2">
                <div className="text-xs text-[var(--text-muted)]">
                  Aucun événement prévu pour cette journée.
                </div>
                <button
                  type="button"
                  onClick={() => openCreateModal(selectedDate)}
                  className="text-[11px] font-extrabold text-[var(--brand-accent)] hover:underline"
                >
                  + Ajouter une réservation ou un rappel
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {selectedEvents.map((evt) => {
                  const meta = EVENT_TYPE_META[evt.type];
                  const waUrl = evt.customerPhone
                    ? `https://wa.me/${sanitizePhone(evt.customerPhone)}?text=${encodeURIComponent(
                        `Bonjour ${evt.customerName || ''}, nous confirmons votre ${meta.short.toLowerCase()} « ${evt.title} » le ${formatFrenchFullDate(evt.date)} à ${evt.time} chez ${currentRestaurant.name}.`
                      )}`
                    : null;

                  return (
                    <div
                      key={evt.id}
                      className={`rounded-2xl p-3 border transition space-y-2 ${
                        evt.isDone
                          ? 'bg-[var(--app-surface-soft)] border-[var(--app-border)] opacity-70'
                          : 'bg-white border-[var(--app-border)] shadow-sm'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => toggleCalendarEventDone(evt.id)}
                          className="flex items-start gap-2 text-left flex-1 min-w-0"
                        >
                          <span className="mt-0.5 shrink-0 text-[var(--brand-primary)]">
                            {evt.isDone ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            ) : (
                              <Circle className="w-4 h-4 text-[var(--text-muted)]" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div
                              className={`text-xs font-extrabold leading-snug ${
                                evt.isDone ? 'line-through text-[var(--text-muted)]' : ''
                              }`}
                            >
                              {evt.title}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.pillCls}`}
                              >
                                {meta.emoji} {meta.short}
                              </span>
                              <span className="inline-flex items-center gap-0.5 text-[10.5px] font-bold text-[var(--text-secondary)]">
                                <Clock className="w-3 h-3" />
                                {evt.time}
                              </span>
                              {evt.guestsCount && (
                                <span className="inline-flex items-center gap-0.5 text-[10.5px] font-bold text-[var(--text-secondary)]">
                                  <Users className="w-3 h-3" />
                                  {evt.guestsCount} pers.
                                </span>
                              )}
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => deleteCalendarEvent(evt.id)}
                          className="w-7 h-7 rounded-full bg-red-50 text-red-600 hover:bg-red-600 hover:text-white flex items-center justify-center shrink-0 transition"
                          title="Supprimer cet événement"
                          aria-label="Supprimer cet événement"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {(evt.customerName || evt.notes) && (
                        <div className="pl-6 text-[11px] text-[var(--text-secondary)] space-y-1">
                          {evt.customerName && (
                            <div className="flex items-center justify-between gap-2">
                              <span>
                                <strong>{evt.customerName}</strong>
                                {evt.customerPhone ? ` • ${evt.customerPhone}` : ''}
                              </span>
                              {waUrl && (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#16A34A] text-white text-[10px] font-bold hover:bg-[#15803D]"
                                >
                                  <MessageCircle className="w-3 h-3" />
                                  <span>WA</span>
                                </a>
                              )}
                            </div>
                          )}
                          {evt.notes && (
                            <div className="text-[10.5px] text-[var(--text-muted)] italic">
                              {evt.notes}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. Tickets / Commandes enregistrés ce jour */}
          <div className="space-y-2.5 pt-2 border-t border-[var(--app-border)]">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
              <Receipt className="w-3.5 h-3.5" />
              <span>Tickets du jour ({selectedOrders.length})</span>
            </h4>

            {selectedOrders.length === 0 ? (
              <div className="text-xs text-[var(--text-muted)] text-center py-4 foodi-soft rounded-2xl">
                Aucun ticket enregistré ce jour.
              </div>
            ) : (
              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-0.5">
                {selectedOrders.map((ord) => {
                  const statusMeta = getStatusMeta(ord.status);
                  return (
                    <div
                      key={ord.id}
                      onClick={() => onOpenTicket(ord)}
                      className="rounded-2xl p-3 foodi-soft border border-[var(--app-border)] hover:border-[var(--brand-primary)] cursor-pointer transition space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-extrabold">{ord.orderNumber}</span>
                          <span className="text-[10.5px] text-[var(--text-muted)] tabular-nums">
                            {formatOrderTime(ord.createdAt)}
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusMeta.pillClass}`}
                        >
                          {statusMeta.shortLabel}
                        </span>
                      </div>

                      <div className="text-[11px] text-[var(--text-secondary)] truncate">
                        <strong className="text-[var(--text-primary)]">{ord.customerName}</strong> •{' '}
                        {getServiceModeLabel(ord.serviceMode)} ({ord.tableOrZone})
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <div className="text-xs font-extrabold tabular-nums">
                          {formatFcfa(ord.totalFcfa)}{' '}
                          <span className="text-[10px] font-semibold text-[var(--text-muted)]">
                            • {getPaymentLabel(ord.paymentMethod)}
                          </span>
                        </div>

                        <div
                          className="flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => onOpenTicket(ord)}
                            className="w-7 h-7 rounded-full bg-white border border-[var(--app-border)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--brand-primary)]"
                            title="Ouvrir le ticket"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setOrderToDelete(ord)}
                            className="w-7 h-7 rounded-full bg-red-50 border border-red-200 text-red-600 hover:bg-red-600 hover:text-white flex items-center justify-center transition"
                            title="Supprimer ce ticket"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* MODALE : AJOUTER UN ÉVÉNEMENT / RÉSERVATION */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleCreateEvent}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-3xl p-5 sm:p-6 shadow-2xl border border-[var(--app-border)] space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold">Planifier au calendrier</h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Réservation de table, commande traiteur, marché ou promo du jour.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-full foodi-soft flex items-center justify-center"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Type d'événement */}
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(EVENT_TYPE_META) as CalendarEventType[]).map((t) => {
                const meta = EVENT_TYPE_META[t];
                const active = evtType === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setEvtType(t)}
                    className={`px-3 py-2 rounded-2xl text-xs font-extrabold border text-left transition ${
                      active
                        ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)]'
                        : 'foodi-soft border-[var(--app-border)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
                    }`}
                  >
                    {meta.emoji} {meta.label}
                  </button>
                );
              })}
            </div>

            <div>
              <label className="block text-[11px] font-extrabold text-[var(--text-secondary)] mb-1">
                Titre *
              </label>
              <input
                required
                value={evtTitle}
                onChange={(e) => setEvtTitle(e.target.value)}
                placeholder="Ex. Table 6 pers. — Famille Diallo ou Livraison Traiteur"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-xs outline-none focus:border-[var(--brand-accent)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-extrabold text-[var(--text-secondary)] mb-1">
                  Date *
                </label>
                <input
                  type="date"
                  required
                  value={evtDate}
                  onChange={(e) => setEvtDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-xs outline-none focus:border-[var(--brand-accent)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-extrabold text-[var(--text-secondary)] mb-1">
                  Heure
                </label>
                <input
                  type="time"
                  value={evtTime}
                  onChange={(e) => setEvtTime(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-xs outline-none focus:border-[var(--brand-accent)]"
                />
              </div>
            </div>

            {(evtType === 'reservation' || evtType === 'catering') && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-extrabold text-[var(--text-secondary)] mb-1">
                    Client / Contact
                  </label>
                  <input
                    value={evtCustomer}
                    onChange={(e) => setEvtCustomer(e.target.value)}
                    placeholder="Nom client"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--app-border-strong)] text-xs outline-none focus:border-[var(--brand-accent)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold text-[var(--text-secondary)] mb-1">
                    WhatsApp
                  </label>
                  <input
                    value={evtPhone}
                    onChange={(e) => setEvtPhone(e.target.value)}
                    placeholder="+221 77..."
                    className="w-full px-3 py-2 rounded-xl border border-[var(--app-border-strong)] text-xs outline-none focus:border-[var(--brand-accent)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold text-[var(--text-secondary)] mb-1">
                    Couverts / Plats
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={evtGuests}
                    onChange={(e) => setEvtGuests(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--app-border-strong)] text-xs outline-none focus:border-[var(--brand-accent)]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-extrabold text-[var(--text-secondary)] mb-1">
                Notes cuisine / organisation
              </label>
              <textarea
                rows={2}
                value={evtNotes}
                onChange={(e) => setEvtNotes(e.target.value)}
                placeholder="Ex. Préparer 2 carafes Bissap, acompte Wave reçu..."
                className="w-full px-3.5 py-2 rounded-xl border border-[var(--app-border-strong)] text-xs outline-none focus:border-[var(--brand-accent)] resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-full foodi-soft text-xs font-bold text-[var(--text-secondary)]"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-full btn-accent text-xs font-extrabold"
              >
                Enregistrer au calendrier
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODALE : CONFIRMATION SUPPRESSION TICKET */}
      {orderToDelete && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setOrderToDelete(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-3xl p-5 sm:p-6 shadow-2xl border border-[var(--app-border)] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold">
                  Supprimer{' '}
                  {orderToDelete.orderNumber.toLowerCase().startsWith('ticket')
                    ? orderToDelete.orderNumber
                    : `le ticket ${orderToDelete.orderNumber}`}{' '}
                  ?
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {orderToDelete.customerName} • {formatFcfa(orderToDelete.totalFcfa)}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setOrderToDelete(null)}
                className="px-4 py-2 rounded-full foodi-soft text-xs font-bold text-[var(--text-secondary)]"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteOrder(orderToDelete.id);
                  setOrderToDelete(null);
                }}
                className="px-4 py-2 rounded-full bg-red-600 text-white text-xs font-extrabold hover:bg-red-700 inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Supprimer</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
