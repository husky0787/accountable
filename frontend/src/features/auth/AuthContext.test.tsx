import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api';
import { AuthProvider, useAuth } from './AuthContext';
import { TEST_AUTH_STORAGE_KEY } from './authClient';

function AuthHarness() {
  const { status, user, signIn, signOut } = useAuth();
  return (
    <div>
      <div data-testid="status">{status}</div>
      <div data-testid="user">{user?.email ?? 'none'}</div>
      <button
        type="button"
        onClick={() => {
          void signIn('b@example.com', 'pass').catch(() => {});
        }}
      >
        Sign in B
      </button>
      <button
        type="button"
        onClick={() => {
          void signOut().catch(() => {});
        }}
      >
        Sign out
      </button>
    </div>
  );
}

describe('AuthContext', () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('ignores a stale 401 from a previous user token after another user signs in', async () => {
    window.localStorage.setItem(
      TEST_AUTH_STORAGE_KEY,
      JSON.stringify({
        accessToken: 'token-user-a',
        user: {
          id: 'u-a',
          email: 'a@example.com',
          display_name: 'User A',
        },
      }),
    );

    vi.spyOn(api.auth, 'config').mockResolvedValue({
      mode: 'test',
      supabase_url: null,
      supabase_publishable_key: null,
    });
    vi.spyOn(api.auth, 'testLogin').mockResolvedValue({
      access_token: 'token-user-b',
      token_type: 'bearer',
      user: {
        id: 'u-b',
        email: 'b@example.com',
        display_name: 'User B',
      },
    });

    let resolveStaleFetch: ((value: unknown) => void) | null = null;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveStaleFetch = resolve;
          }),
      ),
    );

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('user')).toHaveTextContent('a@example.com'),
    );

    // Start an API call with user A's token before A signs out.
    const staleRequest = api.deals.list().catch(() => null);
    await waitFor(() => expect(resolveStaleFetch).not.toBeNull());

    await act(async () => {
      screen.getByRole('button', { name: 'Sign out' }).click();
    });
    await waitFor(() =>
      expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated'),
    );

    await act(async () => {
      screen.getByRole('button', { name: 'Sign in B' }).click();
    });
    await waitFor(() =>
      expect(screen.getByTestId('user')).toHaveTextContent('b@example.com'),
    );

    // Now user A's delayed 401 arrives: user B must remain signed in.
    await act(async () => {
      resolveStaleFetch?.({
        ok: false,
        status: 401,
        json: async () => ({ detail: 'Expired token A' }),
      });
      await staleRequest;
    });

    expect(screen.getByTestId('status')).toHaveTextContent('authenticated');
    expect(screen.getByTestId('user')).toHaveTextContent('b@example.com');
  });

  it('retries loading auth config on sign-in after initial config fetch fails', async () => {
    const configSpy = vi
      .spyOn(api.auth, 'config')
      .mockRejectedValueOnce(new Error('Service unavailable'))
      .mockResolvedValueOnce({
        mode: 'test',
        supabase_url: null,
        supabase_publishable_key: null,
      });
    vi.spyOn(api.auth, 'testLogin').mockResolvedValue({
      access_token: 'token-user-b',
      token_type: 'bearer',
      user: {
        id: 'u-b',
        email: 'b@example.com',
        display_name: 'User B',
      },
    });

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated'),
    );
    expect(configSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      screen.getByRole('button', { name: 'Sign in B' }).click();
    });

    await waitFor(() =>
      expect(screen.getByTestId('user')).toHaveTextContent('b@example.com'),
    );
    expect(configSpy).toHaveBeenCalledTimes(2);
  });
});
