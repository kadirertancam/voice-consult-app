import { create } from 'zustand';
import { supabase, getCurrentUser } from '../lib/supabase';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import type { User, Profile, Role, Wallet } from '../types/database';

interface AuthState {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<void>;
  signOut: () => Promise<void>;
  checkUser: () => Promise<void>;
  updateProfile: (updates: Partial<Profile>) => Promise<void>;
  setOnlineStatus: (isOnline: boolean) => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  loading: true,

  signIn: async (email: string, password: string) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;

      if (data.user) {
        await get().checkUser();
      }
    } catch (error: any) {
      throw new Error(error.message || 'Giriş başarısız');
    }
  },

  signUp: async (email: string, password: string, fullName: string) => {
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
          },
        },
      });

      if (error) throw error;

      if (data.user) {
        // Create profile and default role
        const profileData = {
          user_id: data.user.id,
          email: data.user.email,
          full_name: fullName,
          is_active: true,
          is_verified: false,
          is_online: true,
        };

        const { error: profileError } = await supabase
          .from('profiles')
          .insert(profileData);

        if (profileError) {
          console.error('Profil oluşturma hatası:', profileError);
        }

        // Create default customer role
        const { error: roleError } = await supabase
          .from('roles')
          .insert({
            user_id: data.user.id,
            role_type: 'customer',
            is_active: true,
          });

        if (roleError) {
          console.error('Rol oluşturma hatası:', roleError);
        }

        // Create wallet
        const { error: walletError } = await supabase
          .from('wallets')
          .insert({
            user_id: data.user.id,
            balance: 0,
            currency: 'USD',
            is_active: true,
          });

        if (walletError) {
          console.error('Cüzdan oluşturma hatası:', walletError);
        }
      }
    } catch (error: any) {
      throw new Error(error.message || 'Kayıt başarısız');
    }
  },

  signOut: async () => {
    try {
      // Set offline status before signing out
      const currentUser = get().user;
      if (currentUser) {
        await get().setOnlineStatus(false);
      }

      const { error } = await supabase.auth.signOut();
      if (error) throw error;

      set({ user: null, loading: false });
    } catch (error: any) {
      console.error('Çıkış hatası:', error);
      throw error;
    }
  },

  checkUser: async () => {
    try {
      set({ loading: true });
      const supabaseUser = await getCurrentUser();

      if (!supabaseUser) {
        set({ user: null, loading: false });
        return;
      }

      // Get user profile
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', supabaseUser.id)
        .maybeSingle();

      if (profileError) {
        console.error('Profil alma hatası:', profileError);
        set({ user: null, loading: false });
        return;
      }

      // Get user role
      const { data: role, error: roleError } = await supabase
        .from('roles')
        .select('*')
        .eq('user_id', supabaseUser.id)
        .eq('is_active', true)
        .maybeSingle();

      if (roleError) {
        console.error('Rol alma hatası:', roleError);
        set({ user: null, loading: false });
        return;
      }

      // Get user wallet
      const { data: wallet, error: walletError } = await supabase
        .from('wallets')
        .select('*')
        .eq('user_id', supabaseUser.id)
        .maybeSingle();

      if (walletError) {
        console.error('Cüzdan alma hatası:', walletError);
      }

      if (profile && role) {
        const user: User = {
          id: supabaseUser.id,
          email: supabaseUser.email || '',
          profile,
          role,
          wallet: wallet || undefined,
        };

        set({ user, loading: false });

        // Set online status
        await get().setOnlineStatus(true);
      } else {
        set({ user: null, loading: false });
      }
    } catch (error) {
      console.error('Kullanıcı kontrol hatası:', error);
      set({ user: null, loading: false });
    }
  },

  updateProfile: async (updates: Partial<Profile>) => {
    try {
      const currentUser = get().user;
      if (!currentUser) throw new Error('Kullanıcı girişi gerekli');

      const { data, error } = await supabase
        .from('profiles')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('user_id', currentUser.id)
        .select()
        .maybeSingle();

      if (error) throw error;

      if (data) {
        set({
          user: {
            ...currentUser,
            profile: data,
          },
        });
      }
    } catch (error: any) {
      console.error('Profil güncelleme hatası:', error);
      throw error;
    }
  },

  setOnlineStatus: async (isOnline: boolean) => {
    try {
      const currentUser = get().user;
      if (!currentUser) return;

      const updates: Partial<Profile> = {
        is_online: isOnline,
        last_seen: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      await supabase
        .from('profiles')
        .update(updates)
        .eq('user_id', currentUser.id);

      set({
        user: {
          ...currentUser,
          profile: {
            ...currentUser.profile,
            ...updates,
          },
        },
      });
    } catch (error) {
      console.error('Çevrimiçi durum güncelleme hatası:', error);
    }
  },
}));

// Initialize auth state on app start
if (typeof window !== 'undefined') {
  useAuthStore.getState().checkUser();

  // Listen to auth changes
  supabase.auth.onAuthStateChange((_event, session) => {
    if (session?.user) {
      useAuthStore.getState().checkUser();
    } else {
      useAuthStore.setState({ user: null, loading: false });
    }
  });

  // Set offline status when user leaves
  window.addEventListener('beforeunload', () => {
    const user = useAuthStore.getState().user;
    if (user) {
      useAuthStore.getState().setOnlineStatus(false);
    }
  });
}
