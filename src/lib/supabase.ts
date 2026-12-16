import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Client Supabase sécurisé (Contrôle n°3 audit-securite-saas.md) :
 * - Utilise STRICTEMENT la clé publique ANON (VITE_SUPABASE_ANON_KEY).
 * - Si les variables ne sont pas renseignées, retourne null et l'application
 *   bascule proprement sur son moteur local persistant multi-restaurants.
 */
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('votre-projet') &&
    !supabaseAnonKey.includes('votre-cle')
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true
      }
    })
  : null;
