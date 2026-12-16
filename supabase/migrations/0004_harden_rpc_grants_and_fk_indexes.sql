-- ============================================================================
-- Foodi SaaS — Migration 0004 : Durcissement des droits EXECUTE RPC & Index FK
-- ============================================================================

-- Restreindre les fonctions réservées aux membres authentifiés (retirer PUBLIC & anon)
revoke execute on function public.create_restaurant_with_owner(text, text, text, text, text) from public, anon;
grant execute on function public.create_restaurant_with_owner(text, text, text, text, text) to authenticated;

revoke execute on function public.is_restaurant_member(uuid) from public, anon;
grant execute on function public.is_restaurant_member(uuid) to authenticated;

revoke execute on function public.is_restaurant_manager(uuid) from public, anon;
grant execute on function public.is_restaurant_manager(uuid) to authenticated;

-- Compléter les 2 index de clés étrangères signalés par Supabase Performance Advisor
create index if not exists idx_delivery_riders_zone on public.delivery_riders(zone_id);
create index if not exists idx_order_items_menu_item on public.order_items(menu_item_id);
