export type ContactStatus = 'lead' | 'qualified' | 'customer';
export type DealStage =
  'New' | 'Qualified' | 'Proposal' | 'Negotiation' | 'Won' | 'Lost';
export type ActivityType = 'note' | 'call' | 'email' | 'stage_change';

export interface Organization {
  id: number;
  name: string;
  website: string | null;
  industry: string | null;
  notes: string | null;
  contacts_count: number;
  deals_count: number;
  created_at: string;
  updated_at: string;
}

export interface OrganizationDetail extends Organization {
  contacts: Contact[];
  deals: Deal[];
}

export interface Contact {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  organization_id: number | null;
  organization_name: string | null;
  status: ContactStatus;
  deals_count?: number;
  activities_count?: number;
  sole_activities_count?: number;
  created_at: string;
  updated_at: string;
}

export interface ContactDetail extends Contact {
  sole_activities_count: number;
  organization: {
    id: number;
    name: string;
    industry: string | null;
    website: string | null;
  } | null;
  deals: Deal[];
  activities: Activity[];
}

export interface Deal {
  id: number;
  name: string;
  organization_id: number | null;
  organization_name: string | null;
  contact_id: number | null;
  contact_name: string | null;
  stage: DealStage;
  value: number;
  probability: number;
  expected_revenue: number;
  close_date: string | null;
  is_overdue: boolean;
  position: number;
  activities_count?: number;
  sole_activities_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface DealDetail extends Deal {
  sole_activities_count: number;
  organization: {
    id: number;
    name: string;
    industry: string | null;
    website: string | null;
  } | null;
  contact: {
    id: number;
    name: string;
    email: string | null;
    phone: string | null;
    job_title: string | null;
    status: ContactStatus;
  } | null;
  activities: Activity[];
}

export interface Activity {
  id: number;
  type: ActivityType;
  description: string;
  occurred_at: string;
  contact_id: number | null;
  contact_name: string | null;
  deal_id: number | null;
  deal_name: string | null;
  follow_up_date: string | null;
  follow_up_done: boolean;
  is_overdue: boolean;
  due_status?: 'overdue' | 'due_soon' | 'upcoming';
  created_at: string;
  updated_at: string;
}

export interface FunnelStage {
  stage: Exclude<DealStage, 'Lost'>;
  default_probability: number;
  current_count: number;
  current_value: number;
  cumulative_count: number;
  cumulative_value: number;
  conversion_pct: number;
}

export interface MonthlySeriesPoint {
  month: string;
  label: string;
  won_revenue: number;
  expected_revenue: number;
  won_count: number;
  open_count: number;
  lost_count: number;
}

export interface DashboardData {
  kpis: {
    open_pipeline_value: number;
    open_expected_revenue: number;
    open_deals_count: number;
    won_deals_count: number;
    won_revenue_total: number;
    won_this_month_revenue: number;
    won_this_month_count: number;
    average_won_value: number;
    overdue_deals_count: number;
  };
  funnel: FunnelStage[];
  monthly_series: MonthlySeriesPoint[];
  recent_activities: Activity[];
  follow_ups: Activity[];
}

export interface OrganizationPayload {
  name: string;
  website?: string | null;
  industry?: string | null;
  notes?: string | null;
}

export interface ContactPayload {
  name: string;
  email?: string | null;
  phone?: string | null;
  job_title?: string | null;
  organization_id?: number | null;
  status: ContactStatus;
}

export interface DealPayload {
  name?: string;
  organization_id?: number | null;
  contact_id?: number | null;
  stage?: DealStage;
  value?: number;
  probability?: number | null;
  close_date?: string | null;
}

export interface ActivityPayload {
  type?: ActivityType;
  description?: string;
  occurred_at?: string;
  contact_id?: number | null;
  deal_id?: number | null;
  follow_up_date?: string | null;
  follow_up_done?: boolean;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!response.ok) {
    let detail = `Request failed with status ${response.status}`;
    try {
      const body = await response.json();
      if (typeof body?.detail === 'string') {
        detail = body.detail;
      } else if (Array.isArray(body?.detail) && body.detail[0]?.msg) {
        detail = body.detail[0].msg;
      }
    } catch {
      // ignore non-JSON error bodies
    }
    throw new Error(detail);
  }

  return response.json() as Promise<T>;
}

function toQuery(params?: Record<string, string | undefined | null>): string {
  if (!params) return '';
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.set(key, value);
    }
  }
  const qs = searchParams.toString();
  return qs ? `?${qs}` : '';
}

export const api = {
  dashboard: {
    get: () => request<DashboardData>('/api/dashboard'),
  },
  organizations: {
    list: (params?: { search?: string; sort_by?: string; sort_dir?: string }) =>
      request<Organization[]>(`/api/organizations${toQuery(params)}`),
    get: (id: number) =>
      request<OrganizationDetail>(`/api/organizations/${id}`),
    create: (payload: OrganizationPayload) =>
      request<Organization>('/api/organizations', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (id: number, payload: Partial<OrganizationPayload>) =>
      request<Organization>(`/api/organizations/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    delete: (id: number) =>
      request<{
        deleted: boolean;
        id: number;
        unlinked_contacts: number;
        unlinked_deals: number;
      }>(`/api/organizations/${id}`, { method: 'DELETE' }),
  },
  contacts: {
    list: (params?: {
      search?: string;
      status?: string;
      sort_by?: string;
      sort_dir?: string;
    }) => request<Contact[]>(`/api/contacts${toQuery(params)}`),
    get: (id: number) => request<ContactDetail>(`/api/contacts/${id}`),
    create: (payload: ContactPayload) =>
      request<Contact>('/api/contacts', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (id: number, payload: Partial<ContactPayload>) =>
      request<Contact>(`/api/contacts/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    delete: (id: number) =>
      request<{
        deleted: boolean;
        id: number;
        unlinked_deals: number;
        deleted_activities: number;
        unlinked_activities: number;
      }>(`/api/contacts/${id}`, { method: 'DELETE' }),
  },
  deals: {
    list: (params?: {
      search?: string;
      stage?: string;
      sort_by?: string;
      sort_dir?: string;
    }) => request<Deal[]>(`/api/deals${toQuery(params)}`),
    get: (id: number) => request<DealDetail>(`/api/deals/${id}`),
    create: (payload: DealPayload & { name: string }) =>
      request<Deal>('/api/deals', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (id: number, payload: DealPayload) =>
      request<Deal>(`/api/deals/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    move: (id: number, payload: { stage: DealStage; position: number }) =>
      request<Deal>(`/api/deals/${id}/move`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    delete: (id: number) =>
      request<{
        deleted: boolean;
        id: number;
        deleted_activities: number;
        unlinked_activities: number;
      }>(`/api/deals/${id}`, { method: 'DELETE' }),
  },
  activities: {
    create: (
      payload: ActivityPayload & { type: ActivityType; description: string },
    ) =>
      request<Activity>('/api/activities', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (id: number, payload: ActivityPayload) =>
      request<Activity>(`/api/activities/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    delete: (id: number) =>
      request<{ deleted: boolean; id: number }>(`/api/activities/${id}`, {
        method: 'DELETE',
      }),
  },
};
