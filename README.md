# Foodi — Application Web SaaS de Restauration (Afrique de l'Ouest)

Application web Full-Stack & **Mobile-First** (**React 19 + Vite 6 + TypeScript + Tailwind CSS + PWA + Supabase**) pensée pour les restaurants établis et petits restaurants de rue (Dakar, Abidjan, Conakry, Cotonou) :

- **Multi-tenant sécurisé par RLS (Supabase PostgreSQL)** : isolation stricte par restaurant + **essai gratuit 14 jours** (Plan Performance).
- **Caisse Rapide POS (`0 %` commission)** : Wave, Orange Money & Espèces, numérotation croissante propre à chaque restaurant (`Ticket N° 1`, `Ticket N° 2`…), codes promo, impression ticket & envoi WhatsApp direct (« Merci de votre commande »).
- **Écran Cuisine KDS 1-tap + Sonnette Audio hors-ligne** : alertes sonores Web Audio automatiques à l'arrivée d'une commande, suivi temps réel (`Reçue → En cuisine → Prêt → En route → Livré`) via Supabase Realtime.
- **Clôture de Caisse Journalière (Rapport Z)** : contrôle du tiroir-caisse espèces avec calcul d'écart en direct, historique Cloud (`cash_closures`), ticket Z imprimable & partage WhatsApp gérant en 1 clic.
- **Équipe & Rôles sécurisés (RBAC)** : invitation par code & lien WhatsApp (`#/rejoindre?code=...`), rôles `Propriétaire`, `Gérant`, `Caissier(ère)` et `Cuisine (KDS)` avec accès filtrés et révocation sécurisée.
- **Fidélité Clients, Codes Promo & Relance WhatsApp** : points fidélité automatiques (`1 pt / 500 FCFA`), paliers `Nouveau / Habitué / VIP Or`, récompenses dès `50 pts`, codes promo (% ou FCFA) validés côté serveur, campagnes de relance WhatsApp en 1 clic.
- **Menu, Catégories, Photos & QR Code** : ajout/édition de plats et catégories, upload de photos compressées dans Supabase Storage (`dish-images`), rupture de stock 1-clic, QR Code par table.
- **Livreurs & GPS Live** : 36 quartiers calibrés GPS (Dakar, Abidjan, Conakry), portail livreur protégé par PIN (`#/livreur/:slug`), suivi client en direct (`#/t/:token`).
- **Calendrier & Mode Hors-Ligne PWA** : réservations/traiteur, journal de caisse + export CSV, et continuité 2G hors-ligne.

## Démarrage en local

```bash
npm install
cp .env.example .env
# Renseignez VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY dans .env
npm run dev
```

## Configuration Supabase

1. Créez un projet sur [Supabase](https://supabase.com/).
2. Appliquez les migrations SQL du dossier `supabase/migrations/` dans l'ordre (`0001` à `0010`).
3. Renseignez les variables d'environnement (en local dans `.env`, ou dans les réglages de votre hébergeur Vercel / Netlify) :
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY` *(clé publique uniquement — ne jamais exposer `service_role`)*
4. Ajoutez l'URL de votre site dans **Supabase → Authentication → URL Configuration → Redirect URLs**.
