-- ============================================================================
-- Foodi SaaS — Migration 0006 : Ciblage strict `TO authenticated` sur toutes
-- les politiques RLS membres (zéro appel inutile pour `anon`, retour 0 ligne)
-- ============================================================================
alter policy "membres lisent leur restaurant" on public.restaurants to authenticated;
alter policy "managers modifient leur restaurant" on public.restaurants to authenticated;
alter policy "membres voient l'équipe de leur restaurant" on public.restaurant_members to authenticated;
alter policy "membres gèrent leurs catégories" on public.categories to authenticated;
alter policy "membres gèrent leur menu" on public.menu_items to authenticated;
alter policy "membres gèrent leurs commandes" on public.orders to authenticated;
alter policy "membres gèrent les lignes de leurs commandes" on public.order_items to authenticated;
alter policy "membres gèrent leurs clients" on public.customers to authenticated;
alter policy "membres lisent leur abonnement" on public.subscriptions to authenticated;
alter policy "members_manage_delivery_zones" on public.delivery_zones to authenticated;
alter policy "members_manage_delivery_riders" on public.delivery_riders to authenticated;
alter policy "members_manage_calendar_events" on public.calendar_events to authenticated;
