import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

let clienteAdmin = null;

export function getSupabaseAdmin() {
  if (!serviceRoleKey) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY precisa ser configurada no .env.local e na Vercel.'
    );
  }
  if (!supabaseUrl) {
    throw new Error(
      'NEXT_PUBLIC_SUPABASE_URL precisa ser configurada no .env.local e na Vercel.'
    );
  }
  if (!clienteAdmin) {
    clienteAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return clienteAdmin;
}

export const supabaseAdmin = new Proxy({}, {
  get(_target, propriedade) {
    return getSupabaseAdmin()[propriedade];
  },
});
