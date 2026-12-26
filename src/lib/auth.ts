import { emailToUsername, isCloudEnabled, supabase, usernameToEmail } from './supabase';

export const LOCAL_USER_ID = 'local';

export async function login(username: string, password: string): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase er ikke konfigurert.' };
  const trimmed = username.trim();
  if (!trimmed || !password) return { ok: false, error: 'Fyll inn både brukernavn og passord.' };
  const { error } = await supabase.auth.signInWithPassword({
    email: usernameToEmail(trimmed),
    password
  });
  if (error) {
    return { ok: false, error: 'Feil brukernavn eller passord.' };
  }
  return { ok: true };
}

export async function logout(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export async function getSessionUserId(): Promise<string | null> {
  if (!isCloudEnabled) return LOCAL_USER_ID;
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user?.id ?? null;
}

export async function getDisplayName(): Promise<string> {
  if (!isCloudEnabled) return 'Lokal bruker';
  if (!supabase) return '';
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) return '';
  const meta = user.user_metadata as Record<string, unknown> | undefined;
  const name = meta?.display_name ?? meta?.name;
  if (typeof name === 'string' && name.trim()) return name.trim();
  return emailToUsername(user.email);
}

export function onAuthChange(callback: (userId: string | null) => void): () => void {
  if (!isCloudEnabled || !supabase) {
    return () => {};
  }
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    callback(session?.user?.id ?? null);
  });
  return () => data.subscription.unsubscribe();
}
