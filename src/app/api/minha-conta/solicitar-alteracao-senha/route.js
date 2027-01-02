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
    const emailDigitado = String(body?.email || '').trim().toLowerCase();
    const emailConta = String(data.user.email || '').trim().toLowerCase();
    if (!emailDigitado || emailDigitado !== emailConta) {
      return NextResponse.json({
        ok:false,
        erro:'E-mail inválido. Digite exatamente o e-mail vinculado à sua conta.',
      }, { status:400 });
    }
    const key =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const temp = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, key, {
      auth:{ autoRefreshToken:false, persistSession:false },
    });
    const origin = new URL(request.url).origin;
    const { error: resetError } = await temp.auth.resetPasswordForEmail(emailConta, {
      redirectTo:`${origin}/redefinir-senha`,
    });
    if (resetError) throw resetError;
    return NextResponse.json({ ok:true, mensagem:'Instruções enviadas para o e-mail vinculado à conta.' });
  } catch (error) {
    console.error('Erro ao solicitar alteração de senha:', error);
    return NextResponse.json({ ok:false, erro:'Não foi possível enviar as instruções.' }, { status:500 });
  }
}
