import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { verificarAdminApi } from '@/lib/verificarAdminApi';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request) {
  const verificacao = await verificarAdminApi(request);
  if (!verificacao.ok) {
    return NextResponse.json(
      { ok:false, erro:verificacao.erro },
      { status:verificacao.status }
    );
  }

  const { searchParams } = new URL(request.url);
  const q = String(searchParams.get('q') || '').trim();
  const excluirId = String(searchParams.get('excluir_id') || '').trim();
  if (excluirId && !UUID_REGEX.test(excluirId)) {
    return NextResponse.json(
      { ok:false, erro:'Identificador do organizador atual inválido.' },
      { status:400 }
    );
  }

  const termo = q
    .replace(/[%_,()"'*\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const resultados = [];
  const tamanhoLote = 1000;
  let inicio = 0;

  try {
    while (resultados.length < 20) {
      let consulta = supabaseAdmin
        .from('organizadores')
        .select('id,nome,email,cidade,user_id,status')
        .eq('status', 'aprovado')
        .order('nome', { ascending:true })
        .range(inicio, inicio + tamanhoLote - 1);
      if (excluirId) consulta = consulta.neq('id', excluirId);
      if (termo) {
        consulta = consulta.or(
          `nome.ilike.%${termo}%,email.ilike.%${termo}%,cidade.ilike.%${termo}%`
        );
      }
      const { data: lote, error } = await consulta;
      if (error) throw error;
      if (!lote || lote.length === 0) break;

      const userIds = lote.map((item) => item.user_id).filter(Boolean);
      if (userIds.length === 0) {
        if (lote.length < tamanhoLote) break;
        inicio += tamanhoLote;
        continue;
      }
      const { data: perfisAtivos, error: perfisError } = await supabaseAdmin
        .from('perfis')
        .select('id,status_conta')
        .in('id', userIds)
        .eq('status_conta', 'ativa');
      if (perfisError) throw perfisError;
      const idsAtivos = new Set((perfisAtivos || []).map((item) => item.id));
      for (const item of lote) {
        if (!idsAtivos.has(item.user_id)) continue;
        resultados.push({
          id:item.id,
          nome:item.nome || '',
          email:item.email || '',
          cidade:item.cidade || '',
        });
        if (resultados.length === 20) break;
      }
      if (lote.length < tamanhoLote) break;
      inicio += tamanhoLote;
    }
    return NextResponse.json({ ok:true, organizadores:resultados });
  } catch (error) {
    console.error('Erro ao buscar organizadores:', error);
    return NextResponse.json(
      { ok:false, erro:'Não foi possível buscar organizadores.' },
      { status:500 }
    );
  }
}
