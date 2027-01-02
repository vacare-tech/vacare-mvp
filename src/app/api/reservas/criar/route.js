import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import {
  nomeCompletoValido,
  validarCPF,
  validarPassaporte,
} from '@/lib/validacoesViajante';

export const dynamic = 'force-dynamic';

function parseJson(texto) {
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }

  function normalizarDocumentoReserva(documento) {
    return String(documento || '').toUpperCase().replace(/[^A-Z0-9]/g,'');
  }

  function documentoValido(documento) {
    const normalizado = normalizarDocumentoReserva(documento);
    if (normalizado.length === 11) return validarCPF(normalizado);
    return validarPassaporte(normalizado);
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
    const bruto = body?.p_passageiros ?? body?.passageiros;
    const passageiros = Array.isArray(bruto) ? bruto : bruto ? [bruto] : [];
    if (!excursaoId || passageiros.length < 1) {
      return NextResponse.json({ ok:false, erro:'Dados da reserva inválidos.' }, { status:400 });
    }

    const normalizados = [];
    for (const passageiro of passageiros) {
      const nome = String(passageiro?.nome_completo || '').trim();
      const documento = String(passageiro?.documento || '').trim();
      if (!nomeCompletoValido(nome) || !documentoValido(documento)) {
        return NextResponse.json({
          ok:false,
          erro:'Todos os passageiros precisam de nome completo e documento válidos.',
        }, { status:400 });
      }
      const documentoNormalizado = normalizarDocumentoReserva(documento);
      if (normalizados.includes(documentoNormalizado)) {
        return NextResponse.json({
          ok:false,
          erro:'Há documentos repetidos entre os passageiros informados.',
        }, { status:400 });
      }
      normalizados.push(documentoNormalizado);
    }

    const { data: excursao, error: excursaoError } = await supabaseAdmin
      .from('excursoes')
      .select('vagas_disponiveis,vagas_totais')
      .eq('id', excursaoId)
      .maybeSingle();
    if (excursaoError) throw excursaoError;
    const vagasLivres = excursao?.vagas_disponiveis ??
      excursao?.vagas_totais ??
      40;
    if (passageiros.length > Number(vagasLivres)) {
      return NextResponse.json({
        ok:false,
        erro:'Não há vagas suficientes para o total de passageiros informado.',
      }, { status:400 });
    }

    const { data: reservasAtivas, error: reservasError } = await supabaseAdmin
      .from('excursao_passageiros')
      .select('nome_completo,documento')
      .eq('excursao_id', excursaoId)
      .neq('status_pagamento','cancelado')
      .neq('status_aprovacao','recusado');
    if (reservasError) throw reservasError;
    for (const reserva of reservasAtivas || []) {
      const existente = normalizarDocumentoReserva(reserva.documento);
      const indice = normalizados.indexOf(existente);
      if (indice >= 0) {
        return NextResponse.json({
          ok:false,
          erro:`Já existe uma reserva ativa para o documento de ${passageiros[indice]?.nome_completo || 'este passageiro'} nesta excursão.`,
          documento:normalizados[indice],
        }, { status:409 });
      }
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
