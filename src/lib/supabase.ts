import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

export const isCloudEnabled: boolean = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase: SupabaseClient<any, 'styrk', 'styrk'> | null = isCloudEnabled
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      db: {
        schema: 'styrk'
      },
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        storage: typeof window !== 'undefined' ? window.localStorage : undefined
      }
    })
  : null;

/** Konverterer brukernavn til intern e-postadresse brukt i Supabase Auth (vises aldri i UI). */
export function usernameToEmail(username: string): string {
  return `${username.trim().toLowerCase()}@styrk.app`;
}

/** Henter brukernavn fra intern e-postadresse for visning. */
export function emailToUsername(email: string | undefined): string {
  if (!email) return '';
  const suffix = '@styrk.app';
  return email.toLowerCase().endsWith(suffix) ? email.slice(0, -suffix.length) : email;
}
