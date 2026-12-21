import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GlobalSearch } from './GlobalSearch';
import * as searchApi from './searchApi';

describe('GlobalSearch', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows grouped results, hides empty groups, and navigates on click', async () => {
    const user = userEvent.setup();
    vi.spyOn(searchApi, 'searchRecords').mockResolvedValue({
      organizations: [
        { id: 1, name: 'Northwind Logistics', industry: 'Logistics' },
      ],
      contacts: [],
      deals: [
        {
          id: 9,
          name: 'Northwind Hub',
          organization_name: 'Northwind Logistics',
          stage: 'Negotiation',
          value: 68000,
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <GlobalSearch debounceMs={0} />
        <Routes>
          <Route path="/" element={<div>Home</div>} />
          <Route path="/deals/:id" element={<div>Deal Detail 9</div>} />
        </Routes>
      </MemoryRouter>,
    );

    const input = screen.getByRole('combobox', { name: 'Search records' });
    fireEvent.change(input, { target: { value: 'north' } });

    await waitFor(() =>
      expect(screen.getByText('Northwind Logistics')).toBeInTheDocument(),
    );
    expect(
      screen.getByRole('group', { name: 'Organizations' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('group', { name: 'Contacts' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Deals' })).toBeInTheDocument();
    expect(screen.getByText('$68,000')).toBeInTheDocument();

    fireEvent.mouseDown(screen.getByRole('option', { name: /Northwind Hub/ }));
    expect(screen.getByText('Deal Detail 9')).toBeInTheDocument();
    expect(input).toHaveValue('');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    // Clear button resets query
    fireEvent.change(input, { target: { value: 'abc' } });
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(input).toHaveValue('');
  });

  it('supports keyboard navigation, Escape, outside click, and empty state', async () => {
    vi.spyOn(searchApi, 'searchRecords')
      .mockResolvedValueOnce({
        organizations: [
          { id: 2, name: 'Helios Mfg', industry: 'Manufacturing' },
        ],
        contacts: [
          {
            id: 5,
            name: 'Hannah Lindqvist',
            organization_name: 'Northwind',
            status: 'customer',
          },
        ],
        deals: [],
      })
      .mockResolvedValueOnce({
        organizations: [],
        contacts: [],
        deals: [],
      });

    render(
      <MemoryRouter initialEntries={['/']}>
        <div data-testid="outside">Outside</div>
        <GlobalSearch debounceMs={0} />
        <Routes>
          <Route path="/" element={<div>Home</div>} />
          <Route path="/contacts/:id" element={<div>Contact Detail 5</div>} />
        </Routes>
      </MemoryRouter>,
    );

    const input = screen.getByRole('combobox', { name: 'Search records' });
    fireEvent.change(input, { target: { value: 'h' } });

    await waitFor(() =>
      expect(screen.getByText('Hannah Lindqvist')).toBeInTheDocument(),
    );

    // ArrowDown twice moves to the second result (Contact 5), Enter navigates
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(screen.getByText('Contact Detail 5')).toBeInTheDocument();

    // Empty state + Escape + outside click
    fireEvent.change(input, { target: { value: 'zzzzz' } });
    await waitFor(() =>
      expect(screen.getByText('No matching records')).toBeInTheDocument(),
    );
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    fireEvent.focus(input);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByTestId('outside'));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('aborts stale requests when the user keeps typing', async () => {
    const signals: AbortSignal[] = [];
    vi.spyOn(searchApi, 'searchRecords').mockImplementation(
      (q, signal) =>
        new Promise((resolve) => {
          if (signal) signals.push(signal);
          if (q === 'final') {
            resolve({
              organizations: [{ id: 3, name: 'Final Corp', industry: null }],
              contacts: [],
              deals: [],
            });
          }
        }),
    );

    render(
      <MemoryRouter>
        <GlobalSearch debounceMs={0} />
      </MemoryRouter>,
    );

    const input = screen.getByRole('combobox', { name: 'Search records' });
    fireEvent.change(input, { target: { value: 'first' } });
    await waitFor(() => expect(signals).toHaveLength(1));

    fireEvent.change(input, { target: { value: 'final' } });
    await waitFor(() =>
      expect(screen.getByText('Final Corp')).toBeInTheDocument(),
    );
    expect(signals[0].aborted).toBe(true);
  });

  it('does not navigate to stale results on Enter while searching and shows error banner on failure', async () => {
    const deferred: {
      resolve: ((value: searchApi.GlobalSearchResults) => void) | null;
    } = { resolve: null };
    vi.spyOn(searchApi, 'searchRecords').mockImplementation((q) => {
      if (q === 'Northwind') {
        return Promise.resolve({
          organizations: [
            { id: 1, name: 'Northwind Logistics', industry: 'Logistics' },
          ],
          contacts: [],
          deals: [],
        });
      }
      if (q === 'Hannah') {
        return new Promise((resolve) => {
          deferred.resolve = resolve;
        });
      }
      return Promise.reject(new Error('Search service unavailable'));
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <GlobalSearch debounceMs={0} />
        <Routes>
          <Route path="/" element={<div>Home</div>} />
          <Route path="/organizations/:id" element={<div>Org Detail 1</div>} />
        </Routes>
      </MemoryRouter>,
    );

    const input = screen.getByRole('combobox', { name: 'Search records' });
    fireEvent.change(input, { target: { value: 'Northwind' } });
    await waitFor(() =>
      expect(screen.getByText('Northwind Logistics')).toBeInTheDocument(),
    );

    // Type a new query and press Enter while still loading: must stay on Home.
    fireEvent.change(input, { target: { value: 'Hannah' } });
    expect(screen.getByText('Searching...')).toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByText('Home')).toBeInTheDocument();
    expect(screen.queryByText('Org Detail 1')).not.toBeInTheDocument();

    deferred.resolve?.({ organizations: [], contacts: [], deals: [] });

    // Service failure displays alert error instead of "No matching records".
    fireEvent.change(input, { target: { value: 'error-case' } });
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Search service unavailable',
      ),
    );
    expect(screen.queryByText('No matching records')).not.toBeInTheDocument();
  });
});
