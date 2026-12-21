import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, configureApiAuth } from './api';

describe('api client', () => {
  afterEach(() => {
    configureApiAuth({ getAccessToken: null, onUnauthorized: null });
    vi.restoreAllMocks();
  });

  it('builds query strings and calls resource endpoints', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [],
    });
    vi.stubGlobal('fetch', fetchMock);

    await api.auth.config();
    await api.auth.testLogin({
      email: 'alex@example.com',
      display_name: 'Alex Chen',
    });

    await api.dashboard.get();
    await api.organizations.list({
      search: 'North',
      sort_by: 'name',
      sort_dir: 'asc',
    });
    await api.organizations.get(1);
    await api.organizations.create({ name: 'Acme' });
    await api.organizations.update(1, { industry: 'SaaS' });
    await api.organizations.delete(1);

    await api.contacts.list({ status: 'lead', search: '' });
    await api.contacts.get(2);
    await api.contacts.create({ name: 'Jane', status: 'lead' });
    await api.contacts.update(2, { status: 'qualified' });
    await api.contacts.delete(2);

    await api.deals.list({ stage: 'New' });
    await api.deals.get(3);
    await api.deals.create({ name: 'Deal A', stage: 'New', value: 100 });
    await api.deals.update(3, { value: 200 });
    await api.deals.move(3, { stage: 'Qualified', position: 0 });
    await api.deals.delete(3);

    await api.activities.create({
      type: 'note',
      description: 'Hello',
      contact_id: 2,
    });
    await api.activities.update(4, { follow_up_done: true });
    await api.activities.delete(4);

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/config',
      expect.any(Object),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/test-login',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/organizations?search=North&sort_by=name&sort_dir=asc',
      expect.any(Object),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/contacts?status=lead',
      expect.any(Object),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/deals?stage=New',
      expect.any(Object),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/deals/3/move',
      expect.objectContaining({ method: 'PATCH' }),
    );
  });

  it('attaches Bearer token on protected calls and notifies on 401', async () => {
    const onUnauthorized = vi.fn();
    configureApiAuth({
      getAccessToken: () => 'unit-test-token',
      onUnauthorized,
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok' }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          mode: 'test',
          supabase_url: null,
          supabase_publishable_key: null,
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({ detail: 'Invalid or expired token' }),
      });
    vi.stubGlobal('fetch', fetchMock);

    await api.dashboard.get();
    const firstHeaders = fetchMock.mock.calls[0][1].headers as Headers;
    expect(firstHeaders.get('Authorization')).toBe('Bearer unit-test-token');

    await api.auth.config();
    const configHeaders = fetchMock.mock.calls[1][1].headers as Headers;
    expect(configHeaders.get('Authorization')).toBeNull();

    await expect(api.organizations.list()).rejects.toThrow(
      'Invalid or expired token',
    );
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(onUnauthorized).toHaveBeenCalledWith('unit-test-token');
  });

  it('extracts string, validation array, and fallback error details', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: false,
          status: 404,
          json: async () => ({ detail: 'Deal not found' }),
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 422,
          json: async () => ({ detail: [{ msg: 'Invalid URL' }] }),
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 500,
          json: async () => {
            throw new Error('invalid json');
          },
        }),
    );

    await expect(api.deals.get(99)).rejects.toThrow('Deal not found');
    await expect(api.organizations.create({ name: 'X' })).rejects.toThrow(
      'Invalid URL',
    );
    await expect(api.dashboard.get()).rejects.toThrow(
      'Request failed with status 500',
    );
  });
});
