import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export async function POST(request) {
  const token = (request.headers.get('authorization') || '')
    .replace(/^Bearer\s+/i,'')
    .trim();
  if (!token) return NextResponse.json({ ok:false, erro:'Sessão inválida.' }, { status:401 });
  try {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data?.user) {
      return NextResponse.json({ ok:false, erro:'Sessão inválida.' }, { status:401 });
    }
    const body = await request.json();
    const senha = String(body?.senha || '');
    if (!senha) return NextResponse.json({ ok:false, erro:'Informe a senha atual.' }, { status:400 });
    const key =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const temp = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, key, {
      auth:{ autoRefreshToken:false, persistSession:false },
    });
    const { error: senhaError } = await temp.auth.signInWithPassword({
      email:data.user.email,
      password:senha,
    });
    if (senhaError) {
      return NextResponse.json({ ok:false, erro:'Senha incorreta.' }, { status:401 });
    }
    return NextResponse.json({ ok:true, email:data.user.email });
  } catch (error) {
    console.error('Erro ao revelar e-mail:', error);
    return NextResponse.json({ ok:false, erro:'Não foi possível revelar o e-mail.' }, { status:500 });
  }
}
