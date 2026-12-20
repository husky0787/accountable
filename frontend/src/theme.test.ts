import { act, renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  THEME_STORAGE_KEY,
  ThemeProvider,
  readStoredThemePreference,
  saveThemePreference,
  useTheme,
} from './theme';

function createMatchMediaMock(initialDark: boolean) {
  let matches = initialDark;
  const listeners = new Set<(event: MediaQueryListEvent) => void>();

  const mql = {
    get matches() {
      return matches;
    },
    media: '(prefers-color-scheme: dark)',
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(
      (_event: string, listener: (event: MediaQueryListEvent) => void) => {
        listeners.add(listener);
      },
    ),
    removeEventListener: vi.fn(
      (_event: string, listener: (event: MediaQueryListEvent) => void) => {
        listeners.delete(listener);
      },
    ),
    dispatchEvent: vi.fn(),
  };

  return {
    mock: vi.fn().mockReturnValue(mql),
    setDark(nextDark: boolean) {
      matches = nextDark;
      const event = {
        matches: nextDark,
        media: mql.media,
      } as MediaQueryListEvent;
      for (const listener of listeners) {
        listener(event);
      }
    },
  };
}

function wrapper({ children }: { children: ReactNode }) {
  return createElement(ThemeProvider, null, children);
}

describe('theme utilities and provider', () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    vi.restoreAllMocks();
  });

  it('defaults to system when storage is empty or invalid', () => {
    expect(readStoredThemePreference()).toBe('system');

    window.localStorage.setItem(THEME_STORAGE_KEY, 'invalid-mode');
    expect(readStoredThemePreference()).toBe('system');

    window.localStorage.setItem(THEME_STORAGE_KEY, 'DARK');
    expect(readStoredThemePreference()).toBe('system');
  });

  it('follows OS prefers-color-scheme in system mode and reacts to live changes', () => {
    const controller = createMatchMediaMock(true);
    window.matchMedia = controller.mock;

    const { result } = renderHook(() => useTheme(), { wrapper });
    expect(result.current.preference).toBe('system');
    expect(result.current.resolvedTheme).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');

    act(() => {
      controller.setDark(false);
    });

    expect(result.current.resolvedTheme).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
  });

  it('persists light, dark, and system preferences and restores saved choice', () => {
    const controller = createMatchMediaMock(false);
    window.matchMedia = controller.mock;

    const { result, unmount } = renderHook(() => useTheme(), { wrapper });
    expect(result.current.preference).toBe('system');
    expect(result.current.resolvedTheme).toBe('light');

    act(() => {
      result.current.setPreference('dark');
    });
    expect(result.current.preference).toBe('dark');
    expect(result.current.resolvedTheme).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    // OS changes do not override explicit dark preference
    act(() => {
      controller.setDark(false);
    });
    expect(result.current.resolvedTheme).toBe('dark');

    unmount();

    // New provider restores stored preference
    const restored = renderHook(() => useTheme(), { wrapper });
    expect(restored.result.current.preference).toBe('dark');
    expect(restored.result.current.resolvedTheme).toBe('dark');

    act(() => {
      restored.result.current.setPreference('light');
    });
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');

    act(() => {
      restored.result.current.setPreference('system');
    });
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('system');
  });

  it('handles localStorage read and write exceptions safely', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('Storage disabled');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Quota exceeded');
    });

    expect(readStoredThemePreference()).toBe('system');
    expect(() => saveThemePreference('dark')).not.toThrow();
  });
});
