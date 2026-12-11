import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  Briefcase,
  ChevronDown,
  ChevronUp,
  MapPin,
  Music,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Star,
  Trophy,
  Wrench,
} from 'lucide-react';
import type { SearchEventParams } from '../api/client';

interface SearchFiltersProps {
  filters: SearchEventParams;
  onChange: (next: SearchEventParams) => void;
  onSearch: (overrideFilters?: SearchEventParams) => void;
  onReset: () => void;
  loading: boolean;
  resultCount: number;
}

const CATEGORY_TABS = [
  { id: '', label: 'All Events', Icon: Sparkles },
  { id: 'concert', label: 'Concert', Icon: Music },
  { id: 'conference', label: 'Conference', Icon: Briefcase },
  { id: 'sports', label: 'Sports', Icon: Trophy },
  { id: 'theatre', label: 'Theatre', Icon: Star },
  { id: 'comedy', label: 'Comedy', Icon: Smile },
  { id: 'workshop', label: 'Workshop', Icon: Wrench },
];

export function SearchFilters({
  filters,
  onChange,
  onSearch,
  onReset,
  loading,
  resultCount,
}: SearchFiltersProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSearch();
  };

  const updateField = (field: keyof SearchEventParams, value: string) => {
    onChange({ ...filters, [field]: value });
  };

  const selectCategory = (category: string) => {
    const next = { ...filters, category };
    onChange(next);
    onSearch(next);
  };

  const activeFilterCount = Object.values(filters).filter((v) => v && v.trim()).length;

  return (
    <div className="filter-shell">
      <div className="category-pills-bar" role="tablist" aria-label="Filter by category">
        {CATEGORY_TABS.map(({ id, label, Icon }) => {
          const isActive = (filters.category || '') === id;
          return (
            <button
              key={id || 'all'}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`category-pill ${isActive ? 'active' : ''}`}
              onClick={() => selectCategory(id)}
              disabled={loading}
            >
              <Icon size={15} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      <form className="filter-panel" onSubmit={handleSubmit}>
        <div className="filter-primary-row grid gap-3">
          <div className="input-wrap">
            <span className="input-icon-left">
              <Search size={16} />
            </span>
            <input
              id="filter-name" aria-label="Search event name"
              className="input input-has-left"
              type="text"
              placeholder="Search events, artists, shows"
              value={filters.name || ''}
              onChange={(e) => updateField('name', e.target.value)}
            />
          </div>

          <div className="input-wrap">
            <span className="input-icon-left">
              <MapPin size={16} />
            </span>
            <input
              id="filter-venue" aria-label="Search venue"
              className="input input-has-left"
              type="text"
              placeholder="Venue or city"
              value={filters.venue || ''}
              onChange={(e) => updateField('venue', e.target.value)}
            />
          </div>

          <button
            type="button"
            className="btn btn-secondary"
            aria-expanded={showAdvanced}
            onClick={() => setShowAdvanced((prev) => !prev)}
          >
            <SlidersHorizontal size={15} />
            <span>Filters</span>
            {showAdvanced ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>

          <button type="submit" className="btn btn-primary" disabled={loading}>
            <Search size={15} />
            <span>{loading ? 'Searching...' : 'Search'}</span>
          </button>
        </div>

        {showAdvanced && (
          <div className="filter-advanced-grid">
            <div className="field">
              <label htmlFor="filter-start">From Date</label>
              <input
                id="filter-start"
                className="input"
                type="date"
                value={filters.startDate || ''}
                onChange={(e) => updateField('startDate', e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="filter-end">To Date</label>
              <input
                id="filter-end"
                className="input"
                type="date"
                value={filters.endDate || ''}
                onChange={(e) => updateField('endDate', e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="filter-min-price">Min Price (₹)</label>
              <input
                id="filter-min-price"
                className="input"
                type="number"
                min="0"
                placeholder="0"
                value={filters.minPrice || ''}
                onChange={(e) => updateField('minPrice', e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="filter-max-price">Max Price (₹)</label>
              <input
                id="filter-max-price"
                className="input"
                type="number"
                min="0"
                placeholder="5000"
                value={filters.maxPrice || ''}
                onChange={(e) => updateField('maxPrice', e.target.value)}
              />
            </div>
          </div>
        )}

        <div className="filter-footer">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span>
              Showing <strong style={{ color: 'var(--text-primary)' }}>{resultCount}</strong>{' '}
              upcoming event{resultCount === 1 ? '' : 's'}
            </span>
            {activeFilterCount > 0 && (
              <span className="filter-count-pill">
                {activeFilterCount} filter{activeFilterCount > 1 ? 's' : ''} active
              </span>
            )}
          </div>

          {activeFilterCount > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onReset}
              disabled={loading}
            >
              <RotateCcw size={14} />
              Clear all filters
            </button>
          )}
        </div>
      </form>
    </div>
  );
}