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
  const unsubscribeRef = useRef<(() => void) | null>(null);
  const mountedRef = useRef(true);

  const applySession = useCallback((next: AuthSession | null) => {
    tokenRef.current = next?.accessToken ?? null;
    setSession(next);
    setStatus(next ? 'authenticated' : 'unauthenticated');
  }, []);

  const ensureAdapter = useCallback(async (): Promise<AuthAdapter> => {
    if (adapterRef.current) {
      return adapterRef.current;
    }
    const config = await api.auth.config();
    const adapter = createAuthAdapter(config);
    if (!mountedRef.current) {
      return adapter;
    }
    adapterRef.current = adapter;
    setMode(adapter.mode);
    unsubscribeRef.current?.();
    unsubscribeRef.current = adapter.onSessionChange((nextSession) => {
      if (mountedRef.current) {
        applySession(nextSession);
      }
    });
    return adapter;
  }, [applySession]);

  const handleUnauthorized = useCallback((requestToken: string | null) => {
    const currentToken = tokenRef.current;
    if (!currentToken || requestToken !== currentToken) {
      return;
    }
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
    mountedRef.current = true;

    ensureAdapter()
      .then((adapter) => adapter.getSession())
      .then((initialSession) => {
        if (mountedRef.current) {
          applySession(initialSession);
        }
      })
      .catch(() => {
        if (mountedRef.current) {
          applySession(null);
        }
      });

    return () => {
      mountedRef.current = false;
      unsubscribeRef.current?.();
      unsubscribeRef.current = null;
    };
  }, [applySession, ensureAdapter]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      let adapter = adapterRef.current;
      if (!adapter) {
        try {
          adapter = await ensureAdapter();
        } catch {
          throw new Error('Authentication service is unavailable.');
        }
      }
      const nextSession = await adapter.signIn(email, password);
      applySession(nextSession);
    },
    [applySession, ensureAdapter],
  );

  const signOut = useCallback(async () => {
    const adapter = adapterRef.current;
    if (adapter) {
      await adapter.signOut();
    }
    applySession(null);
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
