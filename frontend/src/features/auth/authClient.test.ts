import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api';
import {
  TEST_AUTH_STORAGE_KEY,
  createAuthAdapter,
  getUserInitials,
  resolveDisplayName,
} from './authClient';

describe('authClient helpers and adapters', () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('resolves display name across the 4-step fallback chain', () => {
    expect(
      resolveDisplayName('alex@example.com', {
        display_name: '  Alex Chen ',
        full_name: 'A. C.',
        name: 'Alex',
      }),
    ).toBe('Alex Chen');
    expect(
      resolveDisplayName('alex@example.com', {
        display_name: ' ',
        full_name: 'Alex Full',
        name: 'Alex',
      }),
    ).toBe('Alex Full');
    expect(resolveDisplayName('alex@example.com', { name: 'Alex Short' })).toBe(
      'Alex Short',
    );
    expect(resolveDisplayName('alex@example.com', {})).toBe('alex@example.com');
  });

  it('derives 1-2 character initials from display names and email fallbacks', () => {
    expect(getUserInitials('Alex Chen')).toBe('AC');
    expect(getUserInitials('Mary Jane Watson')).toBe('MW');
    expect(getUserInitials('Maya')).toBe('MA');
    expect(getUserInitials('X')).toBe('X');
    expect(getUserInitials('alex.chen@example.com')).toBe('AC');
    expect(getUserInitials('alex_lee@example.com')).toBe('AL');
    expect(getUserInitials('alex@example.com')).toBe('AL');
  });

  it('signs in, restores session, and signs out in offline test mode', async () => {
    vi.spyOn(api.auth, 'testLogin').mockResolvedValue({
      access_token: 'test-token-1',
      token_type: 'bearer',
      user: {
        id: 'test-alex@example.com',
        email: 'alex@example.com',
        display_name: 'Alex Chen',
      },
    });

    const adapter = createAuthAdapter({
      mode: 'test',
      supabase_url: null,
      supabase_publishable_key: null,
    });
    const changes: Array<string | null> = [];
    const unsubscribe = adapter.onSessionChange((next) => {
      changes.push(next?.accessToken ?? null);
    });

    expect(await adapter.getSession()).toBeNull();

    const session = await adapter.signIn('alex@example.com', 'ignored');
    expect(session.user.display_name).toBe('Alex Chen');
    expect(window.localStorage.getItem(TEST_AUTH_STORAGE_KEY)).toContain(
      'test-token-1',
    );
    expect((await adapter.getSession())?.accessToken).toBe('test-token-1');

    await adapter.signOut();
    expect(await adapter.getSession()).toBeNull();
    expect(changes).toEqual(['test-token-1', null]);
    unsubscribe();
  });

  it('delegates to injected Supabase client without touching the network', async () => {
    const unsubscribeMock = vi.fn();
    const fakeSupabase = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: {
            session: {
              access_token: 'supa-token',
              user: {
                id: 'u-1',
                email: 'maya@example.com',
                user_metadata: { full_name: 'Maya Lin' },
              },
            },
          },
        }),
        signInWithPassword: vi.fn().mockResolvedValue({
          data: {
            session: {
              access_token: 'supa-token-2',
              user: {
                id: 'u-1',
                email: 'maya@example.com',
                user_metadata: { display_name: 'Maya L' },
              },
            },
          },
          error: null,
        }),
        signOut: vi.fn().mockResolvedValue({ error: null }),
        onAuthStateChange: vi.fn().mockReturnValue({
          data: { subscription: { unsubscribe: unsubscribeMock } },
        }),
      },
    };

    const adapter = createAuthAdapter(
      {
        mode: 'supabase',
        supabase_url: 'https://demo.supabase.co',
        supabase_publishable_key: 'sb_publishable_demo',
      },
      { createSupabaseClient: () => fakeSupabase as never },
    );

    const existing = await adapter.getSession();
    expect(existing?.user.display_name).toBe('Maya Lin');

    const signedIn = await adapter.signIn('maya@example.com', 'secret');
    expect(signedIn.user.display_name).toBe('Maya L');
    expect(fakeSupabase.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'maya@example.com',
      password: 'secret',
    });

    const unsub = adapter.onSessionChange(vi.fn());
    unsub();
    expect(unsubscribeMock).toHaveBeenCalledTimes(1);

    await adapter.signOut();
    expect(fakeSupabase.auth.signOut).toHaveBeenCalledTimes(1);
    expect(fakeSupabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });

    fakeSupabase.auth.signOut.mockResolvedValueOnce({
      error: { message: 'Storage locked' },
    });
    await expect(adapter.signOut()).rejects.toThrow('Storage locked');
  });
});
