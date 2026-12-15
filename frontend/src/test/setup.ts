import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

afterEach(() => {
  cleanup();
  try {
    window.localStorage.clear();
  } catch {
    // Ignore storage cleanup errors when storage is mocked to throw
  }
  delete document.documentElement.dataset.theme;
  document.documentElement.style.colorScheme = '';
});
