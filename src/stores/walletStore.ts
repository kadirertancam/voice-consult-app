import { create } from 'zustand';
import { invokeEdgeFunction, supabase } from '../lib/supabase';
import type { Wallet, Transaction, CoinPackage } from '../types/database';
import { loadStripe } from '@stripe/stripe-js';

const stripePublishableKey = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY;
const stripePromise = stripePublishableKey ? loadStripe(stripePublishableKey) : null;

// Predefined coin packages
export const COIN_PACKAGES: CoinPackage[] = [
  {
    name: 'Başlangıç Paketi',
    coins: 100,
    price: 9.99,
    currency: 'usd',
  },
  {
    name: 'Popüler Paket',
    coins: 250,
    price: 19.99,
    currency: 'usd',
    popular: true,
    bonus: 25, // +25 bonus coins
  },
  {
    name: 'Değer Paketi',
    coins: 500,
    price: 34.99,
    currency: 'usd',
    bonus: 75, // +75 bonus coins
  },
  {
    name: 'Premium Paket',
    coins: 1000,
    price: 59.99,
    currency: 'usd',
    bonus: 200, // +200 bonus coins
  },
  {
    name: 'VIP Paket',
    coins: 2500,
    price: 124.99,
    currency: 'usd',
    bonus: 500, // +500 bonus coins
  },
];

interface WalletState {
  wallet: Wallet | null;
  transactions: Transaction[];
  loading: boolean;
  purchaseLoading: boolean;
  
  // Actions
  loadWallet: () => Promise<void>;
  loadTransactions: () => Promise<void>;
  purchaseCoins: (packageInfo: CoinPackage) => Promise<void>;
  refreshBalance: () => Promise<void>;
}

export const useWalletStore = create<WalletState>((set, get) => ({
  wallet: null,
  transactions: [],
  loading: false,
  purchaseLoading: false,

  loadWallet: async () => {
    try {
      set({ loading: true });
      
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        set({ wallet: null, loading: false });
        return;
      }
      
      const { data, error } = await supabase
        .from('wallets')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle();
      
      if (error) {
        console.error('Cüzdan yükleme hatası:', error);
        throw error;
      }
      
      set({ wallet: data, loading: false });
    } catch (error: any) {
      console.error('Cüzdan yükleme hatası:', error);
      set({ wallet: null, loading: false });
      throw error;
    }
  },

  loadTransactions: async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      
      const { data, error } = await supabase
        .from('transactions')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(50);
      
      if (error) {
        console.error('İşlem geçmişi yükleme hatası:', error);
        throw error;
      }
      
      set({ transactions: data || [] });
    } catch (error: any) {
      console.error('İşlem geçmişi yükleme hatası:', error);
      set({ transactions: [] });
    }
  },

  purchaseCoins: async (packageInfo: CoinPackage) => {
    try {
      if (!stripePromise) {
        throw new Error('Stripe yapılandırması eksik');
      }
      
      set({ purchaseLoading: true });
      
      // Calculate total coins (including bonus)
      const totalCoins = packageInfo.coins + (packageInfo.bonus || 0);
      const coinPackage = {
        ...packageInfo,
        coins: totalCoins,
      };
      
      // Create payment intent
      const response = await invokeEdgeFunction('coin-purchase', {
        amount: packageInfo.price,
        coinPackage,
      });
      
      if (!response.data?.clientSecret) {
        throw new Error(response.error?.message || 'Ödeme başlatılamadı');
      }
      
      // Load Stripe and confirm payment
      const stripe = await stripePromise;
      if (!stripe) {
        throw new Error('Stripe yüklenemedi');
      }
      
      const { error: stripeError, paymentIntent } = await stripe.confirmCardPayment(
        response.data.clientSecret,
        {
          payment_method: {
            card: {
              // This would be replaced with actual card element in real implementation
              // For now, we'll show a message that card setup is needed
            },
          },
        }
      );
      
      if (stripeError) {
        throw new Error(stripeError.message || 'Ödeme başarısız');
      }
      
      if (paymentIntent && paymentIntent.status === 'succeeded') {
        // Process the payment
        await invokeEdgeFunction('process-payment', {
          paymentIntentId: paymentIntent.id,
          status: 'succeeded',
        });
        
        // Refresh wallet and transactions
        await get().loadWallet();
        await get().loadTransactions();
        
        return paymentIntent.id;
      }
      
    } catch (error: any) {
      console.error('Coin satın alma hatası:', error);
      throw error;
    } finally {
      set({ purchaseLoading: false });
    }
  },

  refreshBalance: async () => {
    await get().loadWallet();
  },
}));

// Auto-load wallet data when user changes
if (typeof window !== 'undefined') {
  supabase.auth.onAuthStateChange((event, session) => {
    if (session?.user) {
      useWalletStore.getState().loadWallet();
      useWalletStore.getState().loadTransactions();
    } else {
      useWalletStore.setState({ 
        wallet: null, 
        transactions: [],
        loading: false,
        purchaseLoading: false,
      });
    }
  });
}
