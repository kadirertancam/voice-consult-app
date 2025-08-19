// Database types
export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          user_id: string;
          email: string | null;
          full_name: string | null;
          avatar_url: string | null;
          phone: string | null;
          bio: string | null;
          is_active: boolean;
          is_verified: boolean;
          is_online: boolean;
          last_seen: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          email?: string | null;
          full_name?: string | null;
          avatar_url?: string | null;
          phone?: string | null;
          bio?: string | null;
          is_active?: boolean;
          is_verified?: boolean;
          is_online?: boolean;
          last_seen?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          email?: string | null;
          full_name?: string | null;
          avatar_url?: string | null;
          phone?: string | null;
          bio?: string | null;
          is_active?: boolean;
          is_verified?: boolean;
          is_online?: boolean;
          last_seen?: string | null;
          updated_at?: string;
        };
      };
      roles: {
        Row: {
          id: string;
          user_id: string;
          role_type: 'admin' | 'consultant' | 'customer';
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          role_type?: 'admin' | 'consultant' | 'customer';
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          role_type?: 'admin' | 'consultant' | 'customer';
          is_active?: boolean;
          updated_at?: string;
        };
      };
      categories: {
        Row: {
          id: string;
          name: string;
          description: string | null;
          icon_url: string | null;
          is_active: boolean;
          display_order: number;
          created_at: string;
          updated_at: string;
        };
      };
      wallets: {
        Row: {
          id: string;
          user_id: string;
          balance: number;
          currency: string;
          is_active: boolean;
          last_transaction_at: string | null;
          created_at: string;
          updated_at: string;
        };
      };
      calls: {
        Row: {
          id: string;
          caller_id: string;
          consultant_id: string;
          status: 'pending' | 'ringing' | 'connected' | 'ended' | 'failed' | 'cancelled';
          start_time: string | null;
          end_time: string | null;
          duration_seconds: number;
          cost: number;
          currency: string;
          quality_score: number | null;
          connection_quality: any | null;
          signaling_data: any | null;
          created_at: string;
          updated_at: string;
        };
      };
      transactions: {
        Row: {
          id: string;
          user_id: string;
          transaction_type: 'deposit' | 'withdraw' | 'payment' | 'refund' | 'admin_adjustment';
          amount: number;
          balance_before: number;
          balance_after: number;
          description: string | null;
          stripe_payment_intent_id: string | null;
          call_id: string | null;
          status: 'pending' | 'completed' | 'failed' | 'cancelled';
          metadata: any | null;
          created_at: string;
        };
      };
    };
  };
}

// Application types
export interface User {
  id: string;
  email: string;
  profile: Profile;
  role: Role;
  wallet?: Wallet;
}

export interface Profile {
  id: string;
  user_id: string;
  email: string | null;
  full_name: string | null;
  avatar_url: string | null;
  phone: string | null;
  bio: string | null;
  is_active: boolean;
  is_verified: boolean;
  is_online: boolean;
  last_seen: string | null;
  created_at: string;
  updated_at: string;
}

export interface Role {
  id: string;
  user_id: string;
  role_type: 'admin' | 'consultant' | 'customer';
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  name: string;
  description: string | null;
  icon_url: string | null;
  is_active: boolean;
  display_order: number;
}

export interface Consultant {
  id: string;
  full_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  is_online: boolean;
  last_seen: string | null;
  categories: Category[];
  rate: {
    per_minute: number;
    currency: string;
    minimum_duration: number;
  } | null;
  rating: {
    average: number;
    count: number;
  };
  created_at: string;
}

export interface Wallet {
  id: string;
  user_id: string;
  balance: number;
  currency: string;
  is_active: boolean;
  last_transaction_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Call {
  id: string;
  caller_id: string;
  consultant_id: string;
  status: 'pending' | 'ringing' | 'connected' | 'ended' | 'failed' | 'cancelled';
  start_time: string | null;
  end_time: string | null;
  duration_seconds: number;
  cost: number;
  currency: string;
  quality_score: number | null;
  connection_quality: any | null;
  signaling_data: any | null;
  created_at: string;
  updated_at: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  transaction_type: 'deposit' | 'withdraw' | 'payment' | 'refund' | 'admin_adjustment';
  amount: number;
  balance_before: number;
  balance_after: number;
  description: string | null;
  stripe_payment_intent_id: string | null;
  call_id: string | null;
  status: 'pending' | 'completed' | 'failed' | 'cancelled';
  metadata: any | null;
  created_at: string;
}

// WebRTC types
export interface RTCConfig {
  iceServers: RTCIceServer[];
}

export interface SignalingMessage {
  callId: string;
  action: 'answer' | 'connect' | 'end' | 'ice' | 'reject';
  sdp?: RTCSessionDescriptionInit;
  iceCandidate?: RTCIceCandidate;
  eventType?: string;
  eventData?: any;
}

// Stripe types
export interface CoinPackage {
  name: string;
  coins: number;
  price: number;
  currency: string;
  popular?: boolean;
  bonus?: number;
}
