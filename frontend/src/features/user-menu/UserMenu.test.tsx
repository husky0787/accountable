import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api';
import { THEME_STORAGE_KEY, ThemeProvider } from '../../theme';
import { AuthProvider } from '../auth/AuthContext';
import { TEST_AUTH_STORAGE_KEY } from '../auth/authClient';
import { UserMenu } from './UserMenu';

function seedSession(displayName = 'Alex Chen', email = 'alex@example.com') {
  window.localStorage.setItem(
    TEST_AUTH_STORAGE_KEY,
    JSON.stringify({
      accessToken: 'tok-user-menu',
      user: { id: 'u1', email, display_name: displayName },
    }),
  );
}

describe('UserMenu', () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('shows initials, opens identity summary, switches theme, closes on Escape/outside, and signs out', async () => {
    const user = userEvent.setup();
    seedSession('Alex Chen', 'alex@example.com');
    vi.spyOn(api.auth, 'config').mockResolvedValue({
      mode: 'test',
      supabase_url: null,
      supabase_publishable_key: null,
    });

    render(
      <ThemeProvider>
        <AuthProvider>
          <div data-testid="outside">Outside</div>
          <UserMenu />
        </AuthProvider>
      </ThemeProvider>,
    );

    const trigger = await screen.findByRole('button', {
      name: 'User menu for Alex Chen',
    });
    expect(trigger).toHaveTextContent('AC');

    await user.click(trigger);
    expect(screen.getByText('Alex Chen')).toBeInTheDocument();
    expect(screen.getByText('alex@example.com')).toBeInTheDocument();

    // Switch theme to Dark, Light, System
    await user.click(screen.getByRole('button', { name: 'Dark' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    await user.click(screen.getByRole('button', { name: 'Light' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');

    await user.click(screen.getByRole('button', { name: 'System' }));
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('system');

    // Escape closes menu
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    // Outside click closes menu
    await user.click(trigger);
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByTestId('outside'));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    // Sign out clears stored test session
    await user.click(trigger);
    await user.click(screen.getByRole('menuitem', { name: 'Sign out' }));
    await waitFor(() =>
      expect(window.localStorage.getItem(TEST_AUTH_STORAGE_KEY)).toBeNull(),
    );
  });
});
