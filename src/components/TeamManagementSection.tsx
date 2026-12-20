import React, { useEffect, useState } from 'react';
import {
  Copy,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  UserMinus,
  UserPlus,
  Users
} from 'lucide-react';
import { useFoodi } from '../context/FoodiContext';
import { getStaffRoleMeta } from '../lib/format';
import {
  createStaffInvitationCloud,
  fetchRestaurantTeamCloud,
  removeTeamMemberCloud,
  revokeStaffInvitationCloud,
  updateTeamMemberRoleCloud
} from '../lib/supabaseSync';
import type { StaffInvitation, StaffRole, TeamMember } from '../types/foodi';

function buildInviteLink(code: string): string {
  if (typeof window === 'undefined') return `/#/rejoindre?code=${encodeURIComponent(code)}`;
  const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  const lan = typeof __FOODI_LAN_ORIGIN__ !== 'undefined' ? __FOODI_LAN_ORIGIN__ : '';
  const origin = isLocal && lan ? lan : window.location.origin;
  return `${origin}/#/rejoindre?code=${encodeURIComponent(code)}`;
}

export const TeamManagementSection: React.FC = () => {
  const { currentUser, currentRestaurant, isCloudSession, showToast } = useFoodi();

  const [members, setMembers] = useState<TeamMember[]>([]);
  const [invitations, setInvitations] = useState<StaffInvitation[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Formulaire nouvelle invitation
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Exclude<StaffRole, 'owner'>>('cashier');
  const [creating, setCreating] = useState(false);

  const isOwner = currentUser?.role === 'owner';
  const canManageTeam = currentUser?.role === 'owner' || currentUser?.role === 'manager';

  const loadTeam = async () => {
    if (!currentRestaurant || !isCloudSession) return;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetchRestaurantTeamCloud(currentRestaurant.id);
      if (!res.ok) {
        setLoadError(res.error ?? "Impossible de charger l'équipe.");
        return;
      }
      setMembers(res.members);
      setInvitations(res.invitations);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isCloudSession && currentRestaurant?.id) {
      void loadTeam();
    }
  }, [isCloudSession, currentRestaurant?.id]);

  if (!currentRestaurant || !currentUser) return null;

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    try {
      const res = await createStaffInvitationCloud({
        restaurantId: currentRestaurant.id,
        fullName: inviteName,
        email: inviteEmail,
        role: inviteRole
      });
      if (!res.ok || !res.invitation) {
        showToast(`⚠️ ${res.error ?? "Impossible de créer l'invitation"}`);
        return;
      }
      setInvitations((prev) => [res.invitation!, ...prev]);
      setInviteName('');
      setInviteEmail('');
      showToast(`✓ Invitation créée pour ${res.invitation.fullName} (${res.invitation.inviteCode})`);
    } finally {
      setCreating(false);
    }
  };

  const handleRoleChange = async (memberId: string, nextRole: Exclude<StaffRole, 'owner'>) => {
    const res = await updateTeamMemberRoleCloud(currentRestaurant.id, memberId, nextRole);
    if (!res.ok) {
      showToast(`⚠️ ${res.error ?? 'Modification refusée'}`);
      return;
    }
    setMembers((prev) => prev.map((m) => (m.id === memberId ? { ...m, role: nextRole } : m)));
    showToast(`✓ Rôle mis à jour (${getStaffRoleMeta(nextRole).label})`);
  };

  const handleRemoveMember = async (member: TeamMember) => {
    const res = await removeTeamMemberCloud(currentRestaurant.id, member.id);
    if (!res.ok) {
      showToast(`⚠️ ${res.error ?? 'Action refusée'}`);
      return;
    }
    setMembers((prev) => prev.filter((m) => m.id !== member.id));
    showToast(`✓ Accès révoqué pour ${member.fullName}`);
  };

  const handleRevokeInvite = async (inv: StaffInvitation) => {
    const res = await revokeStaffInvitationCloud(currentRestaurant.id, inv.id);
    if (!res.ok) {
      showToast(`⚠️ ${res.error ?? 'Impossible de révoquer'}`);
      return;
    }
    setInvitations((prev) => prev.filter((i) => i.id !== inv.id));
    showToast(`✓ Invitation ${inv.inviteCode} annulée`);
  };

  const copyInviteLink = async (inv: StaffInvitation) => {
    const link = buildInviteLink(inv.inviteCode);
    try {
      await navigator.clipboard.writeText(link);
      showToast(`✓ Lien d'invitation copié pour ${inv.fullName} !`);
    } catch {
      showToast(link);
    }
  };

  return (
    <div className="foodi-card rounded-[24px] p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] text-[11px] font-extrabold mb-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Équipe &amp; Contrôle d&apos;Accès (RBAC Supabase)</span>
          </div>
          <h3 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
            <Users className="w-4 h-4 text-[var(--brand-accent)]" />
            <span>Équipe du restaurant ({isCloudSession ? members.length : 1})</span>
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Invitez vos caissiers, cuisiniers ou gérants avec des accès strictement adaptés à leur poste.
          </p>
        </div>

        {isCloudSession && (
          <button
            type="button"
            onClick={() => void loadTeam()}
            disabled={loading}
            className="min-h-[38px] px-3.5 py-2 rounded-full foodi-soft border border-[var(--app-border-strong)] text-xs font-bold inline-flex items-center gap-1.5 hover:border-[var(--brand-primary)]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
        )}
      </div>

      {/* Légende des rôles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {(['owner', 'manager', 'cashier', 'kitchen'] as StaffRole[]).map((roleKey) => {
          const meta = getStaffRoleMeta(roleKey);
          return (
            <div
              key={roleKey}
              className="rounded-2xl foodi-soft border border-[var(--app-border)] p-3 space-y-1"
            >
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-extrabold ${meta.badgeClass}`}
              >
                <span>{meta.emoji}</span>
                <span>{meta.label}</span>
              </span>
              <p className="text-[11px] text-[var(--text-secondary)] leading-snug">{meta.summary}</p>
            </div>
          );
        })}
      </div>

      {!isCloudSession ? (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900">
          <strong>Mode Démo local :</strong> connectez-vous à votre vrai compte Cloud Supabase pour
          inviter des membres d&apos;équipe et sécuriser leurs accès par rôle.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LISTE DES MEMBRES ACTIFS */}
          <div className="lg:col-span-7 space-y-2.5">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
              Membres actifs ({members.length})
            </h4>

            {loadError && (
              <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
                {loadError}
              </div>
            )}

            <div className="space-y-2">
              {members.map((m) => {
                const roleMeta = getStaffRoleMeta(m.role);
                const isSelf = m.userId === currentUser.id;
                return (
                  <div
                    key={m.id}
                    className="rounded-2xl foodi-soft border border-[var(--app-border)] p-3 flex flex-wrap items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-extrabold truncate">{m.fullName}</span>
                        {isSelf && (
                          <span className="px-2 py-0.5 rounded-full bg-white border border-[var(--app-border)] text-[9.5px] font-bold text-[var(--text-muted)]">
                            Vous
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${roleMeta.badgeClass}`}
                        >
                          {roleMeta.emoji} {roleMeta.label}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                        {m.email}
                      </div>
                    </div>

                    {isOwner && m.role !== 'owner' && !isSelf && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <select
                          value={m.role}
                          onChange={(e) =>
                            void handleRoleChange(m.id, e.target.value as Exclude<StaffRole, 'owner'>)
                          }
                          aria-label={`Changer le rôle de ${m.fullName}`}
                          className="min-h-[36px] px-2.5 py-1 rounded-xl border border-[var(--app-border-strong)] bg-white text-[11px] font-bold"
                        >
                          <option value="manager">🧭 Gérant</option>
                          <option value="cashier">💳 Caissier</option>
                          <option value="kitchen">🔥 Cuisine</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleRemoveMember(m)}
                          className="w-9 h-9 rounded-xl bg-red-50 text-red-600 border border-red-200 hover:bg-red-600 hover:text-white flex items-center justify-center transition"
                          title={`Révoquer l'accès de ${m.fullName}`}
                          aria-label={`Retirer ${m.fullName}`}
                        >
                          <UserMinus className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* INVITATIONS EN ATTENTE */}
            {invitations.length > 0 && (
              <div className="pt-3 space-y-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                  Invitations en attente ({invitations.length})
                </h4>
                {invitations.map((inv) => {
                  const meta = getStaffRoleMeta(inv.role);
                  const link = buildInviteLink(inv.inviteCode);
                  const waText = `Bonjour ${inv.fullName}, je t'invite à rejoindre l'équipe de *${currentRestaurant.name}* sur Foodi en tant que *${meta.label}*.\n\n1. Ouvre ce lien : ${link}\n2. Code d'accès : *${inv.inviteCode}*\n3. Crée ton mot de passe et démarre !`;
                  const waUrl = `https://wa.me/?text=${encodeURIComponent(waText)}`;
                  return (
                    <div
                      key={inv.id}
                      className="rounded-2xl bg-white border border-[var(--app-border-strong)] p-3 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold flex items-center gap-1.5 flex-wrap">
                            <span>{inv.fullName}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${meta.badgeClass}`}
                            >
                              {meta.emoji} {meta.label}
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] truncate">
                            {inv.email} • Code : <strong className="font-mono">{inv.inviteCode}</strong>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleRevokeInvite(inv)}
                          className="text-[11px] font-bold text-red-600 hover:underline"
                        >
                          Annuler
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => void copyInviteLink(inv)}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl foodi-soft border border-[var(--app-border-strong)] text-[11px] font-extrabold inline-flex items-center justify-center gap-1 hover:border-[var(--brand-primary)]"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copier lien</span>
                        </button>
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#16A34A] text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1 hover:bg-[#15803D]"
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

          {/* FORMULAIRE INVITER UN MEMBRE */}
          {canManageTeam && (
            <form
              onSubmit={handleCreateInvite}
              className="lg:col-span-5 rounded-3xl foodi-soft border border-[var(--app-border-strong)] p-4 space-y-3"
            >
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[var(--brand-accent)]" />
                <h4 className="text-sm font-extrabold">Inviter un collaborateur</h4>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                  Prénom &amp; Nom *
                </label>
                <input
                  required
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="Ex: Awa Ndiaye (Caissière)"
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--app-border-strong)] bg-white text-xs font-semibold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                  Email du collaborateur *
                </label>
                <input
                  required
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="awa@exemple.com"
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--app-border-strong)] bg-white text-xs font-semibold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                  Rôle attribué
                </label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as Exclude<StaffRole, 'owner'>)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--app-border-strong)] bg-white text-xs font-bold"
                >
                  <option value="cashier">💳 Caissier(ère) — POS, KDS, Rapport Z &amp; Menu</option>
                  <option value="kitchen">🔥 Cuisine (KDS) — Tickets cuisine &amp; Ruptures</option>
                  <option value="manager">🧭 Gérant — Exploitation complète + Équipe</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={creating}
                className="w-full min-h-[44px] py-2.5 rounded-full btn-accent disabled:opacity-60 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{creating ? 'Création...' : "Générer le code d'invitation"}</span>
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
