import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { api, configureApiAuth, type AuthUser } from '../../api';
import {
  createAuthAdapter,
  type AuthAdapter,
  type AuthSession,
} from './authClient';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

export interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  mode: 'supabase' | 'test';
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [session, setSession] = useState<AuthSession | null>(null);
  const [mode, setMode] = useState<'supabase' | 'test'>('supabase');
  const adapterRef = useRef<AuthAdapter | null>(null);
  const tokenRef = useRef<string | null>(null);

  const applySession = useCallback((next: AuthSession | null) => {
    tokenRef.current = next?.accessToken ?? null;
    setSession(next);
    setStatus(next ? 'authenticated' : 'unauthenticated');
  }, []);

  const handleUnauthorized = useCallback(() => {
    tokenRef.current = null;
    setSession(null);
    setStatus('unauthenticated');
    const adapter = adapterRef.current;
    if (adapter) {
      void adapter.signOut().catch(() => {
        // ignore sign-out cleanup errors after 401
      });
    }
  }, []);

  useEffect(() => {
    configureApiAuth({
      getAccessToken: () => tokenRef.current,
      onUnauthorized: handleUnauthorized,
    });
    return () => {
      configureApiAuth({ getAccessToken: null, onUnauthorized: null });
    };
  }, [handleUnauthorized]);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | null = null;

    api.auth
      .config()
      .then(async (config) => {
        if (!active) return;
        const adapter = createAuthAdapter(config);
        adapterRef.current = adapter;
        setMode(adapter.mode);
        unsubscribe = adapter.onSessionChange((nextSession) => {
          if (active) {
            applySession(nextSession);
          }
        });
        const initialSession = await adapter.getSession();
        if (active) {
          applySession(initialSession);
        }
      })
      .catch(() => {
        if (active) {
          applySession(null);
        }
      });

    return () => {
      active = false;
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, [applySession]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const adapter = adapterRef.current;
      if (!adapter) {
        throw new Error('Authentication service is unavailable.');
      }
      const nextSession = await adapter.signIn(email, password);
      applySession(nextSession);
    },
    [applySession],
  );

  const signOut = useCallback(async () => {
    const adapter = adapterRef.current;
    applySession(null);
    if (adapter) {
      await adapter.signOut();
    }
  }, [applySession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user: session?.user ?? null,
      mode,
      signIn,
      signOut,
    }),
    [status, session, mode, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
