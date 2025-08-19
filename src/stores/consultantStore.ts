import { create } from 'zustand';
import { invokeEdgeFunction } from '../lib/supabase';
import type { Consultant } from '../types/database';

interface ConsultantFilters {
  categoryId?: string;
  minPrice?: number;
  maxPrice?: number;
  onlineOnly?: boolean;
  minRating?: number;
  searchQuery?: string;
  sortBy?: 'rating' | 'price_low' | 'price_high' | 'name';
}

interface ConsultantState {
  consultants: Consultant[];
  loading: boolean;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  filters: ConsultantFilters;
  
  searchConsultants: (filters?: ConsultantFilters) => Promise<void>;
  setPage: (page: number) => void;
  setFilters: (filters: ConsultantFilters) => void;
  clearFilters: () => void;
}

const DEFAULT_FILTERS: ConsultantFilters = {
  sortBy: 'rating',
  onlineOnly: false,
};

export const useConsultantStore = create<ConsultantState>((set, get) => ({
  consultants: [],
  loading: false,
  total: 0,
  page: 1,
  limit: 20,
  totalPages: 0,
  filters: DEFAULT_FILTERS,

  searchConsultants: async (newFilters?: ConsultantFilters) => {
    try {
      set({ loading: true });
      
      const state = get();
      const filters = newFilters ? { ...state.filters, ...newFilters } : state.filters;
      
      // Build query parameters
      const params = new URLSearchParams();
      
      if (filters.categoryId) params.append('category_id', filters.categoryId);
      if (filters.minPrice !== undefined) params.append('min_price', filters.minPrice.toString());
      if (filters.maxPrice !== undefined) params.append('max_price', filters.maxPrice.toString());
      if (filters.onlineOnly) params.append('online_only', 'true');
      if (filters.minRating !== undefined) params.append('min_rating', filters.minRating.toString());
      if (filters.searchQuery) params.append('q', filters.searchQuery);
      if (filters.sortBy) params.append('sort_by', filters.sortBy);
      
      params.append('page', state.page.toString());
      params.append('limit', state.limit.toString());
      
      // Call search-consultants function with GET-like approach
      const response = await fetch(
        `https://eglyvuruujqrgsgakkpf.supabase.co/functions/v1/search-consultants?${params.toString()}`,
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
          },
        }
      );
      
      if (!response.ok) {
        throw new Error('Danışman arama başarısız');
      }
      
      const result = await response.json();
      
      if (result.data) {
        set({
          consultants: result.data.consultants,
          total: result.data.total,
          totalPages: result.data.totalPages,
          filters: newFilters ? { ...state.filters, ...newFilters } : state.filters,
          loading: false,
        });
      } else {
        throw new Error(result.error?.message || 'Danışman arama başarısız');
      }
    } catch (error: any) {
      console.error('Danışman arama hatası:', error);
      set({ 
        consultants: [], 
        loading: false,
        total: 0,
        totalPages: 0,
      });
      throw error;
    }
  },

  setPage: (page: number) => {
    set({ page });
    get().searchConsultants();
  },

  setFilters: (newFilters: ConsultantFilters) => {
    set({ 
      filters: { ...get().filters, ...newFilters }, 
      page: 1 // Reset to first page when filters change
    });
  },

  clearFilters: () => {
    set({ 
      filters: DEFAULT_FILTERS, 
      page: 1 
    });
    get().searchConsultants(DEFAULT_FILTERS);
  },
}));
