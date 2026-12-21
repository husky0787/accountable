import {
  createClient,
  type Session,
  type SupabaseClient,
} from '@supabase/supabase-js';
import { api, type AuthConfig, type AuthUser } from '../../api';

export const TEST_AUTH_STORAGE_KEY = 'accountable-test-auth';

export interface AuthSession {
  accessToken: string;
  user: AuthUser;
}

export interface AuthAdapter {
  mode: 'supabase' | 'test';
  getSession: () => Promise<AuthSession | null>;
  signIn: (
    email: string,
    password: string,
    displayName?: string,
  ) => Promise<AuthSession>;
  signOut: () => Promise<void>;
  onSessionChange: (
    listener: (session: AuthSession | null) => void,
  ) => () => void;
}

export function resolveDisplayName(
  email: string,
  metadata?: Record<string, unknown> | null,
): string {
  if (metadata) {
    for (const key of ['display_name', 'full_name', 'name']) {
      const value = metadata[key];
      if (typeof value === 'string' && value.trim()) {
        return value.trim();
      }
    }
  }
  return email.trim();
}

export function getUserInitials(displayName: string, email?: string): string {
  const source = displayName.trim() || (email ?? '').trim();
  if (!source) return '?';

  if (source.includes('@')) {
    const localPart = source.split('@')[0] ?? '';
    const segments = localPart
      .split(/[._-]+/)
      .map((part) => part.trim())
      .filter(Boolean);
    if (segments.length >= 2) {
      return `${segments[0][0]}${segments[segments.length - 1][0]}`.toUpperCase();
    }
    return localPart.slice(0, 2).toUpperCase() || '?';
  }

  const words = source.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
  }
  return words[0].slice(0, 2).toUpperCase();
}

function readStoredTestSession(): AuthSession | null {
  try {
    const raw = window.localStorage.getItem(TEST_AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (
      typeof parsed.accessToken === 'string' &&
      parsed.accessToken &&
      parsed.user &&
      typeof parsed.user.email === 'string' &&
      typeof parsed.user.display_name === 'string'
    ) {
      return {
        accessToken: parsed.accessToken,
        user: {
          id: String(parsed.user.id ?? parsed.user.email),
          email: parsed.user.email,
          display_name: parsed.user.display_name,
        },
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredTestSession(session: AuthSession | null): void {
  try {
    if (session) {
      window.localStorage.setItem(
        TEST_AUTH_STORAGE_KEY,
        JSON.stringify(session),
      );
    } else {
      window.localStorage.removeItem(TEST_AUTH_STORAGE_KEY);
    }
  } catch {
    // ignore storage failures
  }
}

function createTestAuthAdapter(): AuthAdapter {
  const listeners = new Set<(session: AuthSession | null) => void>();

  function notify(session: AuthSession | null): void {
    for (const listener of listeners) {
      listener(session);
    }
  }

  return {
    mode: 'test',
    async getSession() {
      return readStoredTestSession();
    },
    async signIn(email, password, displayName) {
      const response = await api.auth.testLogin({
        email: email.trim(),
        password,
        display_name: displayName,
      });
      const session: AuthSession = {
        accessToken: response.access_token,
        user: response.user,
      };
      writeStoredTestSession(session);
      notify(session);
      return session;
    },
    async signOut() {
      writeStoredTestSession(null);
      notify(null);
    },
    onSessionChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

function mapSupabaseSession(session: Session | null): AuthSession | null {
  if (!session?.access_token || !session.user?.email) {
    return null;
  }
  const email = session.user.email;
  const metadata = (session.user.user_metadata ?? null) as Record<
    string,
    unknown
  > | null;
  return {
    accessToken: session.access_token,
    user: {
      id: session.user.id,
      email,
      display_name: resolveDisplayName(email, metadata),
    },
  };
}

type SupabaseClientFactory = (
  url: string,
  key: string,
) => Pick<SupabaseClient, 'auth'>;

function createSupabaseAuthAdapter(
  config: AuthConfig,
  factory: SupabaseClientFactory = createClient,
): AuthAdapter {
  if (!config.supabase_url || !config.supabase_publishable_key) {
    return {
      mode: 'supabase',
      async getSession() {
        return null;
      },
      async signIn() {
        throw new Error('Authentication is not configured on the server.');
      },
      async signOut() {
        // no-op when unconfigured
      },
      onSessionChange() {
        return () => {};
      },
    };
  }

  const supabase = factory(
    config.supabase_url,
    config.supabase_publishable_key,
  );

  return {
    mode: 'supabase',
    async getSession() {
      const { data } = await supabase.auth.getSession();
      return mapSupabaseSession(data.session);
    },
    async signIn(email, password) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error || !data.session) {
        throw new Error(error?.message || 'Invalid email or password.');
      }
      const mapped = mapSupabaseSession(data.session);
      if (!mapped) {
        throw new Error('Unable to read account session.');
      }
      return mapped;
    },
    async signOut() {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) {
        throw new Error(error.message || 'Unable to sign out.');
      }
    },
    onSessionChange(listener) {
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        listener(mapSupabaseSession(session));
      });
      return () => {
        data.subscription.unsubscribe();
      };
    },
  };
}

export function createAuthAdapter(
  config: AuthConfig,
  deps?: { createSupabaseClient?: SupabaseClientFactory },
): AuthAdapter {
  if (config.mode === 'test') {
    return createTestAuthAdapter();
  }
  return createSupabaseAuthAdapter(config, deps?.createSupabaseClient);
}
