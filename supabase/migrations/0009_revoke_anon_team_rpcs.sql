-- ============================================================================
-- Foodi SaaS — Migration 0009 : Durcissement privilèges EXECUTE (Défense en profondeur)
--   Révoque explicitement EXECUTE au rôle anon sur les 4 RPC privées d'équipe
--   (Supabase accorde par défaut EXECUTE à anon sur les nouvelles fonctions public).
-- ============================================================================

revoke execute on function public.get_restaurant_team(uuid) from anon, public;
grant execute on function public.get_restaurant_team(uuid) to authenticated;

revoke execute on function public.update_team_member_role(uuid, uuid, text) from anon, public;
grant execute on function public.update_team_member_role(uuid, uuid, text) to authenticated;

revoke execute on function public.remove_team_member(uuid, uuid) from anon, public;
grant execute on function public.remove_team_member(uuid, uuid) to authenticated;

revoke execute on function public.accept_staff_invitation(text) from anon, public;
grant execute on function public.accept_staff_invitation(text) to authenticated;
