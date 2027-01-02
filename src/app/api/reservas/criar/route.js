import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

function parseJson(texto) {
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

export async function POST(request) {
  const token = (request.headers.get('authorization') || '')
    .replace(/^Bearer\s+/i, '')
    .trim();
  if (!token) {
    return NextResponse.json({ ok:false, erro:'Sessão inválida.' }, { status:401 });
  }
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data?.user) {
    return NextResponse.json({ ok:false, erro:'Sessão inválida.' }, { status:401 });
  }

  try {
    const body = await request.json();
    const excursaoId = String(body?.p_excursao_id || '');
    const passageiros = body?.p_passageiros;
    if (!excursaoId || !Array.isArray(passageiros) || passageiros.length < 1) {
      return NextResponse.json({ ok:false, erro:'Dados da reserva inválidos.' }, { status:400 });
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const apikey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const response = await fetch(`${url}/rest/v1/rpc/reservar_vagas_excursao`, {
      method:'POST',
      headers:{
        'Content-Type':'application/json',
        'Accept':'application/json',
        'Authorization':`Bearer ${token}`,
        'apikey':apikey,
      },
      body:JSON.stringify({
        p_excursao_id:excursaoId,
        p_passageiros:passageiros,
      }),
    });
    const texto = await response.text();
    const resultado = parseJson(texto);
    if (!response.ok) {
      const mensagem = String(resultado?.message || texto || '');
      if (/documento duplicado|já existe uma reserva ativa|23505|duplicate/i.test(mensagem)) {
        return NextResponse.json({
          ok:false,
          erro:'Já existe uma reserva ativa para este documento nesta excursão.',
        }, { status:409 });
      }
      return NextResponse.json({
        ok:false,
        erro:'Não foi possível criar a reserva.',
      }, { status:400 });
    }
    if (resultado?.ok === false && resultado?.motivo === 'documento_duplicado') {
      return NextResponse.json({
        ok:false,
        erro:'Já existe uma reserva ativa para este documento nesta excursão.',
        motivo:'documento_duplicado',
      }, { status:409 });
    }
    if (resultado?.ok === false) {
      return NextResponse.json({
        ok:false,
        erro:'Não foi possível criar a reserva.',
        motivo:resultado?.motivo,
      }, { status:400 });
    }
    return NextResponse.json({ ok:true, data:resultado });
  } catch (error) {
    console.error('Erro ao criar reserva:', error);
    return NextResponse.json({
      ok:false,
      erro:'Não foi possível criar a reserva.',
    }, { status:500 });
  }
}
