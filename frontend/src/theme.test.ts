import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  THEME_STORAGE_KEY,
  applyTheme,
  readStoredTheme,
  useTheme,
} from './theme';

describe('theme utilities and hook', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('defaults to light mode when storage is empty or invalid', () => {
    expect(readStoredTheme()).toBe('light');

    window.localStorage.setItem(THEME_STORAGE_KEY, 'invalid-mode');
    expect(readStoredTheme()).toBe('light');

    window.localStorage.setItem(THEME_STORAGE_KEY, 'DARK');
    expect(readStoredTheme()).toBe('light');
  });

  it('ignores OS prefers-color-scheme dark preference and keeps light default', () => {
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockReturnValue({
      matches: true,
      media: '(prefers-color-scheme: dark)',
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    });

    try {
      expect(readStoredTheme()).toBe('light');
      const { result } = renderHook(() => useTheme());
      expect(result.current.theme).toBe('light');
      expect(document.documentElement.dataset.theme).toBe('light');
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  it('restores dark mode when stored in localStorage', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    expect(readStoredTheme()).toBe('dark');

    const { result } = renderHook(() => useTheme());
    expect(result.current.theme).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
  });

  it('handles localStorage read and write exceptions safely', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('Storage disabled');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Quota exceeded');
    });

    expect(readStoredTheme()).toBe('light');
    expect(() => applyTheme('dark')).not.toThrow();
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
  });

  it('updates DOM attributes, colorScheme, and localStorage on toggle', () => {
    const { result } = renderHook(() => useTheme());

    expect(result.current.theme).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');

    act(() => {
      result.current.toggleTheme();
    });

    expect(result.current.theme).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    act(() => {
      result.current.toggleTheme();
    });

    expect(result.current.theme).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });
});
