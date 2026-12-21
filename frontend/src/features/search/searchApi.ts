import {
  apiRequest,
  toQuery,
  type ContactStatus,
  type DealStage,
} from '../../api';

export interface SearchOrganization {
  id: number;
  name: string;
  industry: string | null;
}

export interface SearchContact {
  id: number;
  name: string;
  organization_name: string | null;
  status: ContactStatus;
}

export interface SearchDeal {
  id: number;
  name: string;
  organization_name: string | null;
  stage: DealStage;
  value: number;
}

export interface GlobalSearchResults {
  organizations: SearchOrganization[];
  contacts: SearchContact[];
  deals: SearchDeal[];
}

export const EMPTY_SEARCH_RESULTS: GlobalSearchResults = {
  organizations: [],
  contacts: [],
  deals: [],
};

export function searchRecords(
  query: string,
  signal?: AbortSignal,
): Promise<GlobalSearchResults> {
  return apiRequest<GlobalSearchResults>(
    `/api/search${toQuery({ q: query })}`,
    { signal },
  );
}
