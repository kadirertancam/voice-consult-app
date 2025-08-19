import { createClient } from '@supabase/supabase-js';
import type { Database } from './types/database';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Supabase ortam değişkenleri eksik');
}

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey);

// Real-time subscription için channel oluştur
export const createRealtimeChannel = (channelName: string) => {
  return supabase.channel(channelName);
};

// Auth helper functions
export const getCurrentUser = async () => {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error) {
    console.error('Error getting user:', error);
    return null;
  }
  return user;
};

export const signOut = async () => {
  const { error } = await supabase.auth.signOut();
  if (error) {
    console.error('Error signing out:', error);
    throw error;
  }
};

// Function invocation helper
export const invokeEdgeFunction = async (functionName: string, data: any) => {
  const { data: result, error } = await supabase.functions.invoke(functionName, {
    body: data
  });
  
  if (error) {
    console.error(`Error invoking ${functionName}:`, error);
    throw error;
  }
  
  return result;
};
