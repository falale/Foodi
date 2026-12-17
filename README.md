# Foodi — Application Web SaaS de Restauration (Afrique de l'Ouest)

Application web Full-Stack (**React 19 + Vite 6 + TypeScript + Tailwind CSS + PWA + Supabase**) pensée pour les restaurants établis et petits restaurants de rue (Dakar, Abidjan, Conakry, Cotonou) :

- **Multi-tenant sécurisé par RLS (Supabase PostgreSQL)** : chaque restaurant dispose de son espace isolé + **essai gratuit 14 jours** (Plan Performance).
- **Caisse Rapide POS (`0 %` commission)** : Wave, Orange Money & Espèces, numérotation croissante par restaurant (`Ticket N° 1`, `Ticket N° 2`…), impression ticket & envoi WhatsApp direct.
- **Écran Cuisine KDS 1-tap** : suivi temps réel (`Reçue → En cuisine → Prêt → En route → Livré`) via Supabase Realtime.
- **Menu, Catégories, Photos & QR Code** : ajout/édition de plats et catégories, upload de photos compressées dans Supabase Storage (`dish-images`), rupture de stock 1-clic, QR Code par table.
- **Livreurs & GPS Live** : zones et quartiers pré-calibrés (Dakar, Abidjan, Conakry), portail livreur protégé par PIN (`#/livreur/:slug`), suivi client en direct (`#/t/:token`).
- **Calendrier, Journal des tickets & Carnet Clients** : gestion des réservations/événements, historique des tickets et export CSV.
- **Mode Hors-Ligne PWA** : continuité de service avec file locale synchronisée au retour réseau.

## Démarrage en local

```bash
npm install
cp .env.example .env
# Renseignez VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY dans .env
npm run dev
```

## Configuration Supabase

1. Créez un projet sur [Supabase](https://supabase.com/).
2. Appliquez les migrations SQL du dossier `supabase/migrations/` dans l'ordre (`0001` à `0007`).
3. Renseignez les variables d'environnement (en local dans `.env`, ou dans les réglages de votre hébergeur Vercel / Netlify) :
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY` *(clé publique uniquement — ne jamais exposer `service_role`)*
4. Ajoutez l'URL de votre site dans **Supabase → Authentication → URL Configuration → Redirect URLs**.
