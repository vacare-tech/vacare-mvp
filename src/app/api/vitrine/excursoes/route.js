import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { correspondeBusca } from '@/lib/normalizarBusca';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = String(searchParams.get('q') || '').trim();
    const offset = Math.max(0, parseInt(searchParams.get('offset') || '0', 10) || 0);
    const limitSolicitado = parseInt(searchParams.get('limit') || '12', 10) || 12;
    const limit = Math.min(500, Math.max(1, limitSolicitado));
    const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i,'').trim();
    let userId = null;
    if (token) {
      const { data, error } = await supabaseAdmin.auth.getUser(token);
      if (!error && data?.user) userId = data.user.id;
    }
    const { data: excursoes, error } = await supabaseAdmin
      .from('excursoes')
      .select('*')
      .eq('status', 'publicada')
      .eq('visibilidade', 'publica')
      .eq('verificada', true)
      .eq('reservas_pausadas', false)
      .not('organizador_id', 'is', null)
      .order('data_ida', { ascending:true });
    if (error) throw error;

    const ids = [...new Set((excursoes || []).map((e) => e.organizador_id).filter(Boolean))];
    let organizadores = [];
    if (ids.length) {
      const { data, error: orgError } = await supabaseAdmin
        .from('organizadores')
        .select('id,nome')
        .in('id', ids);
      if (orgError) throw orgError;
      organizadores = data || [];
    }
    const nomes = new Map(organizadores.map((o) => [o.id, o.nome]));
    const excursoesNormalizadas = (excursoes || []).map((e) => ({
      ...e,
      organizador_nome:nomes.get(e.organizador_id) || e.organizador_nome || '',
    }));
    const excursoesFiltradas = q
      ? excursoesNormalizadas.filter((e) => correspondeBusca(e.titulo, q))
      : excursoesNormalizadas;
    const total = excursoesFiltradas.length;
    const pagina = excursoesFiltradas.slice(offset, offset + limit);
    const idsPagina = pagina.map((e) => e.id);
    let reservasPorExcursao = new Map();
    if (userId && idsPagina.length) {
      const { data: reservas, error: reservasError } = await supabaseAdmin
        .from('excursao_passageiros')
        .select('excursao_id')
        .eq('user_id', userId)
        .in('excursao_id', idsPagina)
        .neq('status_pagamento','cancelado')
        .in('status_aprovacao',['aprovado','pendente']);
      if (reservasError) throw reservasError;
      for (const reserva of reservas || []) {
        reservasPorExcursao.set(
          reserva.excursao_id,
          (reservasPorExcursao.get(reserva.excursao_id) || 0) + 1
        );
      }
    }
    const paginaComReservas = pagina.map((e) => ({
      ...e,
      minhas_reservas_ativas:reservasPorExcursao.get(e.id) || 0,
    }));
    return NextResponse.json({
      ok:true,
      excursoes:paginaComReservas,
      total,
      temMais:offset + pagina.length < total,
    }, {
      headers:{
        'Cache-Control':'no-store, max-age=0',
        'Vary':'Authorization',
      },
    });
  } catch (error) {
    console.error('Erro ao consultar vitrine:', error);
    return NextResponse.json(
      { ok:false, erro:'Não foi possível carregar as excursões.' },
      { status:500 }
    );
  }
}
