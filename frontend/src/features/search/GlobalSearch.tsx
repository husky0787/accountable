import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { ContactStatusBadge, StageBadge } from '../../components/Badges';
import { formatCurrency } from '../../format';
import {
  EMPTY_SEARCH_RESULTS,
  searchRecords,
  type GlobalSearchResults,
  type SearchContact,
  type SearchDeal,
  type SearchOrganization,
} from './searchApi';
import './GlobalSearch.css';

interface FlatSearchItem {
  key: string;
  path: string;
  group: 'organizations' | 'contacts' | 'deals';
  org?: SearchOrganization;
  contact?: SearchContact;
  deal?: SearchDeal;
}

function flattenResults(results: GlobalSearchResults): FlatSearchItem[] {
  const items: FlatSearchItem[] = [];
  for (const org of results.organizations) {
    items.push({
      key: `org-${org.id}`,
      path: `/organizations/${org.id}`,
      group: 'organizations',
      org,
    });
  }
  for (const contact of results.contacts) {
    items.push({
      key: `contact-${contact.id}`,
      path: `/contacts/${contact.id}`,
      group: 'contacts',
      contact,
    });
  }
  for (const deal of results.deals) {
    items.push({
      key: `deal-${deal.id}`,
      path: `/deals/${deal.id}`,
      group: 'deals',
      deal,
    });
  }
  return items;
}

function SearchResultRow({
  item,
  optionId,
  active,
  onSelect,
  onHover,
}: {
  item: FlatSearchItem;
  optionId: string;
  active: boolean;
  onSelect: (path: string) => void;
  onHover: () => void;
}) {
  return (
    <button
      id={optionId}
      type="button"
      role="option"
      aria-selected={active}
      className={`global-search-option${active ? ' active' : ''}`}
      onMouseEnter={onHover}
      onMouseDown={(event) => {
        event.preventDefault();
        onSelect(item.path);
      }}
    >
      {item.org && (
        <>
          <span className="global-search-name">{item.org.name}</span>
          {item.org.industry && (
            <span className="global-search-meta">{item.org.industry}</span>
          )}
        </>
      )}
      {item.contact && (
        <>
          <span className="global-search-name">{item.contact.name}</span>
          <span className="global-search-meta-group">
            {item.contact.organization_name && (
              <span className="global-search-meta">
                {item.contact.organization_name}
              </span>
            )}
            <ContactStatusBadge status={item.contact.status} />
          </span>
        </>
      )}
      {item.deal && (
        <>
          <span className="global-search-name">{item.deal.name}</span>
          <span className="global-search-meta-group">
            <StageBadge stage={item.deal.stage} />
            <span className="global-search-value mono">
              {formatCurrency(item.deal.value)}
            </span>
          </span>
        </>
      )}
    </button>
  );
}

function SearchGroupSection({
  title,
  items,
  indexOffset,
  activeIndex,
  listboxId,
  onSelect,
  onHoverIndex,
}: {
  title: string;
  items: FlatSearchItem[];
  indexOffset: number;
  activeIndex: number;
  listboxId: string;
  onSelect: (path: string) => void;
  onHoverIndex: (index: number) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="global-search-group" role="group" aria-label={title}>
      <div className="global-search-group-title">{title}</div>
      {items.map((item, idx) => {
        const flatIndex = indexOffset + idx;
        return (
          <SearchResultRow
            key={item.key}
            item={item}
            optionId={`${listboxId}-opt-${flatIndex}`}
            active={activeIndex === flatIndex}
            onSelect={onSelect}
            onHover={() => onHoverIndex(flatIndex)}
          />
        );
      })}
    </div>
  );
}

export interface GlobalSearchProps {
  debounceMs?: number;
}

export function GlobalSearch({ debounceMs = 180 }: GlobalSearchProps) {
  const navigate = useNavigate();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState('');
  const [results, setResults] =
    useState<GlobalSearchResults>(EMPTY_SEARCH_RESULTS);
  const [loadedQuery, setLoadedQuery] = useState('');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const flatItems = useMemo(() => flattenResults(results), [results]);
  const orgItems = useMemo(
    () => flatItems.filter((item) => item.group === 'organizations'),
    [flatItems],
  );
  const contactItems = useMemo(
    () => flatItems.filter((item) => item.group === 'contacts'),
    [flatItems],
  );
  const dealItems = useMemo(
    () => flatItems.filter((item) => item.group === 'deals'),
    [flatItems],
  );

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      searchRecords(trimmed, controller.signal)
        .then((data) => {
          if (controller.signal.aborted) return;
          setResults(data);
          setLoadedQuery(trimmed);
          setSearchError(null);
          setActiveIndex(-1);
          setLoading(false);
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) return;
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setResults(EMPTY_SEARCH_RESULTS);
          setLoadedQuery('');
          setSearchError(
            err instanceof Error && err.message
              ? err.message
              : 'Unable to search records.',
          );
          setActiveIndex(-1);
          setLoading(false);
        });
    }, debounceMs);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, debounceMs]);

  function handleQueryChange(nextValue: string) {
    setQuery(nextValue);
    setResults(EMPTY_SEARCH_RESULTS);
    setLoadedQuery('');
    setSearchError(null);
    setActiveIndex(-1);
    if (!nextValue.trim()) {
      setLoading(false);
      setOpen(false);
    } else {
      setLoading(true);
      setOpen(true);
    }
  }

  function handleSelect(path: string) {
    setQuery('');
    setResults(EMPTY_SEARCH_RESULTS);
    setLoadedQuery('');
    setSearchError(null);
    setOpen(false);
    setActiveIndex(-1);
    navigate(path);
  }

  function handleClear() {
    setQuery('');
    setResults(EMPTY_SEARCH_RESULTS);
    setLoadedQuery('');
    setSearchError(null);
    setOpen(false);
    setActiveIndex(-1);
    inputRef.current?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
      return;
    }
    if (
      !open ||
      loading ||
      searchError ||
      loadedQuery !== query.trim() ||
      flatItems.length === 0
    ) {
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatItems.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? flatItems.length - 1 : prev - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const chosen = flatItems[activeIndex >= 0 ? activeIndex : 0];
      if (chosen) {
        handleSelect(chosen.path);
      }
    }
  }

  const showDropdown = open && query.trim().length > 0;
  const activeDescendant =
    showDropdown && activeIndex >= 0
      ? `${listboxId}-opt-${activeIndex}`
      : undefined;

  return (
    <div className="global-search" ref={containerRef}>
      <div className="global-search-box">
        <Search size={15} className="global-search-icon" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label="Search records"
          aria-expanded={showDropdown}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeDescendant}
          className="global-search-input"
          placeholder="Search..."
          value={query}
          onChange={(e) => handleQueryChange(e.target.value)}
          onFocus={() => {
            if (query.trim()) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
        />
        {query && (
          <button
            type="button"
            className="global-search-clear"
            aria-label="Clear search"
            onClick={handleClear}
          >
            <X size={14} aria-hidden="true" />
          </button>
        )}
      </div>

      {showDropdown && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Search results"
          className="global-search-dropdown"
        >
          {loading ? (
            <div className="global-search-status">Searching...</div>
          ) : searchError ? (
            <div className="error-banner global-search-error" role="alert">
              {searchError}
            </div>
          ) : flatItems.length === 0 ? (
            <div className="global-search-empty">No matching records</div>
          ) : (
            <>
              <SearchGroupSection
                title="Organizations"
                items={orgItems}
                indexOffset={0}
                activeIndex={activeIndex}
                listboxId={listboxId}
                onSelect={handleSelect}
                onHoverIndex={setActiveIndex}
              />
              <SearchGroupSection
                title="Contacts"
                items={contactItems}
                indexOffset={orgItems.length}
                activeIndex={activeIndex}
                listboxId={listboxId}
                onSelect={handleSelect}
                onHoverIndex={setActiveIndex}
              />
              <SearchGroupSection
                title="Deals"
                items={dealItems}
                indexOffset={orgItems.length + contactItems.length}
                activeIndex={activeIndex}
                listboxId={listboxId}
                onSelect={handleSelect}
                onHoverIndex={setActiveIndex}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}
