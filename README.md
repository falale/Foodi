# Foodi App — Application Web Scalable (React 19 + Vite + TypeScript + PWA + Supabase)

Application web quotidienne pour restaurants et petits restaurants de rue d'Afrique de l'Ouest :
- Inscription multi-restaurants + Essai gratuit **14 jours** (Plan Performance, sans carte bancaire)
- Caisse Rapide POS (`0 %` commission Wave / Orange Money / Espèces)
- Écran Cuisine KDS 1-tap + Tickets imprimables & notifications WhatsApp
- Menu CRUD + Rupture de stock 1-clic + Générateur QR Code par table
- Menu Client Public (`#/m/:slug`) + Suivi Ticket temps réel (`#/t/:token`)
- Mode Hors-Ligne PWA + file locale de synchronisation

## Démarrage local

```powershell
cd foodi-app
npm install
npm run dev
```

## Connexion Supabase (optionnelle pour le mode Cloud Multi-Restaurants)

1. Copier `.env.example` vers `.env` et renseigner `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` (jamais `service_role`).
2. Exécuter `supabase/migrations/0001_initial_schema.sql` dans le SQL Editor de votre projet Supabase.
