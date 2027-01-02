import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { resumirCondutaOrganizador } from '@/lib/analiseAvaliacoes';

async function usuarioSessao(request) {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i,'').trim();
  if (!token) return null;
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  return error ? null : data?.user || null;
}

export async function GET(request, { params }) {
  try {
    const { id } = await params;
    const { data: org, error: orgError } = await supabaseAdmin
      .from('organizadores')
      .select('id,user_id,nome,cidade,instagram,foto_url,bio,created_at,status')
      .eq('id', id)
      .eq('status', 'aprovado')
      .maybeSingle();
    if (orgError) throw orgError;
    if (!org) return NextResponse.json({ ok:false, erro:'Organizador não encontrado.' }, { status:404 });
    const { data: perfil } = await supabaseAdmin
      .from('perfis')
      .select('nome,foto_url,status_conta')
      .eq('id', org.user_id)
      .maybeSingle();
    if (!perfil || perfil.status_conta !== 'ativa') {
      return NextResponse.json({ ok:false, erro:'Organizador não encontrado.' }, { status:404 });
    }
    const { data: reviews } = await supabaseAdmin
      .from('avaliacoes_organizadores')
      .select('*')
      .eq('organizador_id', id)
      .order('criado_em', { ascending:false });
    const viajantesIds = [...new Set((reviews || []).map((r)=>r.viajante_id))];
    const excursaoIds = [...new Set((reviews || []).map((r)=>r.excursao_id))];
    const [viajantesRes, excursoesRes] = await Promise.all([
      viajantesIds.length ? supabaseAdmin.from('perfis').select('id,nome,foto_url').in('id',viajantesIds) : { data:[] },
      excursaoIds.length ? supabaseAdmin.from('excursoes').select('id,titulo').in('id',excursaoIds) : { data:[] },
    ]);
    const viajantes = new Map((viajantesRes.data || []).map((p)=>[p.id,p]));
    const excursoes = new Map((excursoesRes.data || []).map((e)=>[e.id,e]));
    const avaliacoes = (reviews || []).map((r)=>({
      ...r,
      viajante_nome:viajantes.get(r.viajante_id)?.nome || 'Viajante Vacare',
      viajante_foto_url:viajantes.get(r.viajante_id)?.foto_url || '',
      excursao_titulo:excursoes.get(r.excursao_id)?.titulo || 'Excursão',
    }));
    const resumo = resumirCondutaOrganizador(avaliacoes);
    const { data: excursoesPublicas } = await supabaseAdmin
      .from('excursoes')
      .select('*')
      .eq('organizador_id', id)
      .eq('status','publicada')
      .eq('visibilidade','publica')
      .eq('verificada',true)
      .eq('reservas_pausadas',false)
      .order('data_ida',{ascending:true});
    const user = await usuarioSessao(request);
    let excursoesElegiveisParaAvaliar = [];
    if (user && user.id !== org.user_id) {
      const ids = (excursoesPublicas || []).map((e)=>e.id);
      if (ids.length) {
        const { data: reservas } = await supabaseAdmin
          .from('excursao_passageiros')
          .select('excursao_id,status_pagamento,status_aprovacao')
          .eq('user_id',user.id)
          .in('excursao_id',ids)
          .neq('status_pagamento','cancelado')
          .in('status_aprovacao',['aprovado','pendente']);
        const avaliadas = new Set(avaliacoes.filter((a)=>a.viajante_id===user.id).map((a)=>a.excursao_id));
        excursoesElegiveisParaAvaliar = (excursoesPublicas || [])
          .filter((e)=> (reservas || []).some((r)=>r.excursao_id===e.id) && !avaliadas.has(e.id))
          .map((e)=>({ id:e.id,titulo:e.titulo }));
      }
    }
    return NextResponse.json({
      ok:true,
      organizador:{
        id:org.id,nome:perfil.nome || org.nome,cidade:org.cidade,instagram:org.instagram,
        foto_url:org.foto_url || perfil.foto_url || '',bio:org.bio || '',
        created_at:org.created_at,
      },
      avaliacoes,resumo,excursoes:(excursoesPublicas || []),
      excursoesElegiveisParaAvaliar,
    });
  } catch (error) {
    console.error('Erro ao carregar perfil público:',error);
    return NextResponse.json({ ok:false,erro:'Não foi possível carregar o perfil.' },{ status:500 });
  }
}
