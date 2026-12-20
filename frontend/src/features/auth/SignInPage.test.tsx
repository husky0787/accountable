import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api';
import { AuthProvider } from './AuthContext';
import { SignInPage } from './SignInPage';

describe('SignInPage', () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('validates fields, preserves email on error, and omits sign-up/OAuth links', async () => {
    const user = userEvent.setup();
    vi.spyOn(api.auth, 'config').mockResolvedValue({
      mode: 'test',
      supabase_url: null,
      supabase_publishable_key: null,
    });
    vi.spyOn(api.auth, 'testLogin').mockRejectedValueOnce(
      new Error('Invalid email or password.'),
    );

    render(
      <AuthProvider>
        <SignInPage />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Sign in' }),
      ).toBeInTheDocument(),
    );

    expect(screen.queryByText(/sign up/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/google/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/magic link/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/forgot|reset/i)).not.toBeInTheDocument();

    // Empty submit shows inline validation error
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Enter your email and password.',
    );

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'alex@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'wrong-pass' },
    });
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Invalid email or password.',
      ),
    );
    expect(screen.getByLabelText('Email')).toHaveValue('alex@example.com');
  });

  it('shows disabled Signing in... state while submitting', async () => {
    const user = userEvent.setup();
    vi.spyOn(api.auth, 'config').mockResolvedValue({
      mode: 'test',
      supabase_url: null,
      supabase_publishable_key: null,
    });

    let resolveLogin!: (value: {
      access_token: string;
      token_type: string;
      user: { id: string; email: string; display_name: string };
    }) => void;
    vi.spyOn(api.auth, 'testLogin').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLogin = resolve;
        }),
    );

    render(
      <AuthProvider>
        <SignInPage />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(screen.getByLabelText('Email')).toBeInTheDocument(),
    );

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'alex@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'test-pass' },
    });
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(
      screen.getByRole('button', { name: 'Signing in...' }),
    ).toBeDisabled();

    resolveLogin({
      access_token: 'tok',
      token_type: 'bearer',
      user: { id: '1', email: 'alex@example.com', display_name: 'Alex' },
    });

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled(),
    );
  });
});
