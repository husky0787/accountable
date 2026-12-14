import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ColumnDef } from '@tanstack/react-table';
import { describe, expect, it } from 'vitest';
import { DataTable } from './DataTable';

interface RowItem {
  id: number;
  name: string;
  value: number;
}

const columns: ColumnDef<RowItem, unknown>[] = [
  { accessorKey: 'name', header: 'Name' },
  { accessorKey: 'value', header: 'Value' },
];

const rows: RowItem[] = [
  { id: 1, name: 'Beta Co', value: 200 },
  { id: 2, name: 'Alpha Co', value: 500 },
];

describe('DataTable', () => {
  it('filters rows via search, toggles sort on header click, and renders empty state', async () => {
    const user = userEvent.setup();
    render(
      <DataTable
        data={rows}
        columns={columns}
        searchPlaceholder="Search items..."
        emptyTitle="Nothing here"
      />,
    );

    // Sort ascending by Name
    const nameSortBtn = screen.getByRole('button', { name: /Name/i });
    await user.click(nameSortBtn);
    let bodyRows = within(screen.getByRole('table'))
      .getAllByRole('row')
      .slice(1);
    expect(bodyRows[0]).toHaveTextContent('Alpha Co');
    expect(bodyRows[1]).toHaveTextContent('Beta Co');

    // Toggle descending
    await user.click(nameSortBtn);
    bodyRows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
    expect(bodyRows[0]).toHaveTextContent('Beta Co');

    // Filter via search
    const searchInput = screen.getByPlaceholderText('Search items...');
    await user.type(searchInput, 'Alpha');
    expect(screen.getByText('Alpha Co')).toBeInTheDocument();
    expect(screen.queryByText('Beta Co')).not.toBeInTheDocument();

    // Empty state on no match
    await user.clear(searchInput);
    await user.type(searchInput, 'Nonexistent');
    expect(screen.getByRole('status')).toHaveTextContent('Nothing here');
  });
});
