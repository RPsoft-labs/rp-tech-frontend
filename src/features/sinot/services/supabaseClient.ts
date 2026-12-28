import { supabase } from '@/lib/datos/cliente';

export function obtenerSupabase() {
  return supabase();
}
