import type { Order, OrderStatus, PaymentMethod, ServiceMode, Subscription } from '../types/foodi';

export const OFFICIAL_FOODI_WHATSAPP = '221776347443';

export function formatFcfa(amount: number): string {
  const safe = Math.max(0, Math.round(amount));
  return `${safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} FCFA`;
}

export function formatShortFcfa(amount: number): string {
  const safe = Math.max(0, Math.round(amount));
  return `${safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} F`;
}

export function formatCompactFcfa(amount: number): string {
  if (amount >= 1_000_000) return `${(amount / 1_000_000).toFixed(1)}M F`;
  if (amount >= 1_000) return `${Math.round(amount / 1_000)}k F`;
  return `${amount} F`;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'mon-restaurant';
}

export function sanitizePhone(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  return digits.length >= 8 ? digits : OFFICIAL_FOODI_WHATSAPP;
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const dd = d.getDate().toString().padStart(2, '0');
  const mm = (d.getMonth() + 1).toString().padStart(2, '0');
  const yy = d.getFullYear().toString().slice(-2);
  const hh = d.getHours().toString().padStart(2, '0');
  const min = d.getMinutes().toString().padStart(2, '0');
  return `${dd}/${mm}/${yy} ${hh}:${min}`;
}

export function formatRelativeTime(iso: string): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return "À l'instant";
  if (diffMin < 60) return `Il y a ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `Il y a ${diffH} h`;
  const diffD = Math.floor(diffH / 24);
  return `Il y a ${diffD} j`;
}

export function getTrialDaysLeft(sub: Subscription | null | undefined): number {
  if (!sub) return 14;
  const ms = new Date(sub.trialEndsAt).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
}

export function getStatusMeta(status: OrderStatus): {
  label: string;
  shortLabel: string;
  nextLabel: string;
  nextStatus: OrderStatus | null;
  pillClass: string;
} {
  switch (status) {
    case 'pending':
      return {
        label: 'Reçue (À lancer)',
        shortLabel: 'Reçue',
        nextLabel: 'Lancer en cuisine →',
        nextStatus: 'preparing',
        pillClass: 'status-pending'
      };
    case 'preparing':
      return {
        label: 'En préparation',
        shortLabel: 'En prépa',
        nextLabel: 'Marquer Prêt ✓',
        nextStatus: 'ready',
        pillClass: 'status-preparing'
      };
    case 'ready':
      return {
        label: 'Prêt au comptoir',
        shortLabel: 'Prêt',
        nextLabel: 'Passer En route / Service →',
        nextStatus: 'on_way',
        pillClass: 'status-ready'
      };
    case 'on_way':
      return {
        label: 'En route / Service',
        shortLabel: 'En route',
        nextLabel: 'Clôturer Livré ✓',
        nextStatus: 'delivered',
        pillClass: 'status-onway'
      };
    case 'delivered':
      return {
        label: 'Livré / Servi',
        shortLabel: 'Livré',
        nextLabel: 'Terminé',
        nextStatus: null,
        pillClass: 'status-delivered'
      };
    default:
      return {
        label: 'Annulée',
        shortLabel: 'Annulée',
        nextLabel: 'Annulée',
        nextStatus: null,
        pillClass: 'status-cancelled'
      };
  }
}

export function getPaymentLabel(method: PaymentMethod): string {
  if (method === 'wave') return 'Wave (0%)';
  if (method === 'orange_money') return 'Orange Money (0%)';
  return 'Espèces';
}

export function getServiceModeLabel(mode: ServiceMode): string {
  if (mode === 'dine_in') return 'Sur place';
  if (mode === 'takeaway') return 'À emporter';
  return 'Livraison';
}

export function buildOrderWhatsAppUrl(order: Order, restaurantName: string, targetPhone: string): string {
  const ticketLine = order.orderNumber.toLowerCase().startsWith('ticket')
    ? `*${order.orderNumber}*`
    : `Ticket : *${order.orderNumber}*`;
  const lines = [
    `🧾 *${restaurantName.toUpperCase()}*`,
    '--------------------------------',
    ticketLine,
    `Date : ${formatDateTime(order.createdAt)}`,
    `Mode : *${getServiceModeLabel(order.serviceMode).toUpperCase()}* (${order.tableOrZone})`,
    `Client : ${order.customerName}`,
    '--------------------------------',
    ...order.items.map(
      (it) =>
        `• *${it.quantity}× ${it.dishName}*${it.selectedOption ? ` (${it.selectedOption})` : ''} — ${formatShortFcfa(
          it.unitPriceFcfa * it.quantity
        )}`
    ),
    '--------------------------------',
    `*TOTAL NET : ${formatFcfa(order.totalFcfa)}*`,
    `Paiement : ${getPaymentLabel(order.paymentMethod)} • ${order.paymentStatus === 'paid' ? 'PAYÉ ✓' : 'À régler'}`,
    `Statut : *${getStatusMeta(order.status).label}*`,
    '--------------------------------',
    'Merci de votre commande'
  ];
  return `https://wa.me/${sanitizePhone(targetPhone)}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function exportOrdersToCsv(orders: Order[], restaurantName: string): void {
  const headers = [
    'Ticket',
    'Date',
    'Mode',
    'Table/Zone',
    'Client',
    'Telephone',
    'Articles',
    'Paiement',
    'StatutPaiement',
    'StatutCommande',
    'TotalFCFA'
  ];
  const escapeCsv = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
  const rows = orders.map((o) => [
    o.orderNumber,
    formatDateTime(o.createdAt),
    getServiceModeLabel(o.serviceMode),
    o.tableOrZone,
    o.customerName,
    o.customerPhone,
    o.items.map((i) => `${i.quantity}x ${i.dishName}`).join(' + '),
    getPaymentLabel(o.paymentMethod),
    o.paymentStatus === 'paid' ? 'Payé' : 'En attente',
    getStatusMeta(o.status).shortLabel,
    o.totalFcfa
  ]);
  const csv = [headers.map(escapeCsv).join(';'), ...rows.map((r) => r.map(escapeCsv).join(';'))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `caisse-${slugify(restaurantName)}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
