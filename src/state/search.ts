import { create } from 'zustand';
import type { Place } from '../objects/nominatim';

/** Results of the last search or map pick. */
type SearchStore = {
  query: string;
  status: 'idle' | 'loading' | 'done' | 'error';
  source: 'search' | 'pick';
  results: Place[];
  setQuery: (q: string) => void;
  start: (source: 'search' | 'pick') => void;
  finish: (results: Place[]) => void;
  fail: () => void;
  clear: () => void;
};

export const useSearch = create<SearchStore>()((set) => ({
  query: '',
  status: 'idle',
  source: 'search',
  results: [],
  setQuery: (query) => set({ query }),
  start: (source) => set({ status: 'loading', source, results: [] }),
  finish: (results) => set({ status: 'done', results }),
  fail: () => set({ status: 'error', results: [] }),
  clear: () => set({ status: 'idle', results: [] }),
}));
