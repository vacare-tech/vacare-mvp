import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { correspondeBusca } from '@/lib/normalizarBusca';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = String(searchParams.get('q') || '').trim();
    const offset = Math.max(0, parseInt(searchParams.get('offset') || '0', 10) || 0);
    const limitSolicitado = parseInt(searchParams.get('limit') || '12', 10) || 12;
    const limit = Math.min(50, Math.max(1, limitSolicitado));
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
    return NextResponse.json({
      ok:true,
      excursoes:pagina,
      total,
      temMais:offset + pagina.length < total,
    });
  } catch (error) {
    console.error('Erro ao consultar vitrine:', error);
    return NextResponse.json(
      { ok:false, erro:'Não foi possível carregar as excursões.' },
      { status:500 }
    );
  }
}
