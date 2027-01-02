import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { extrairPalavrasChave, resumirCondutaOrganizador } from '@/lib/analiseAvaliacoes';

async function usuario(request) {
  const token=(request.headers.get('authorization')||'').replace(/^Bearer\s+/i,'').trim();
  if (!token) return null;
  const { data,error }=await supabaseAdmin.auth.getUser(token);
  return error?null:data?.user||null;
}

export async function POST(request,{params}) {
  try {
    const user=await usuario(request);
    if (!user) return NextResponse.json({ok:false,erro:'Sessão inválida.'},{status:401});
    const {id}=await params;
    const body=await request.json();
    const excursaoId=String(body.excursao_id||'');
    const nota=Number(body.nota);
    const comentario=String(body.comentario||'').trim();
    const tags=Array.isArray(body.tags)?body.tags:[];
    if (!excursaoId || !Number.isInteger(nota) || nota<0 || nota>5) return NextResponse.json({ok:false,erro:'Nota inválida.'},{status:400});
    if (comentario.length<10 || comentario.length>800) return NextResponse.json({ok:false,erro:'Comentário deve ter entre 10 e 800 caracteres.'},{status:400});
    const {data:org}=await supabaseAdmin.from('organizadores').select('id,user_id,status').eq('id',id).eq('status','aprovado').maybeSingle();
    if (!org) return NextResponse.json({ok:false,erro:'Organizador não encontrado.'},{status:404});
    if (org.user_id===user.id) return NextResponse.json({ok:false,erro:'Você não pode avaliar a si mesmo.'},{status:403});
    const {data:exc}=await supabaseAdmin.from('excursoes').select('id,organizador_id,data_volta').eq('id',excursaoId).eq('organizador_id',id).maybeSingle();
    if (!exc) return NextResponse.json({ok:false,erro:'Excursão inválida.'},{status:400});
    const {data:reservas}=await supabaseAdmin.from('excursao_passageiros').select('id').eq('excursao_id',excursaoId).eq('user_id',user.id).neq('status_pagamento','cancelado').in('status_aprovacao',['aprovado','pendente']).limit(1);
    if (!reservas?.length) return NextResponse.json({ok:false,erro:'Você precisa ter uma reserva cadastrada nesta excursão.'},{status:403});
    // Futuro: exigir exc.data_volta < hoje para permitir avaliação somente após a excursão concluída.
    const palavras_chave=extrairPalavrasChave(comentario,tags);
    const {data:criada,error}=await supabaseAdmin.from('avaliacoes_organizadores').insert({
      organizador_id:id,excursao_id:excursaoId,viajante_id:user.id,nota,comentario,palavras_chave,
    }).select('*').single();
    if (error) {
      if (/duplicate|unique/i.test(error.message||'')) return NextResponse.json({ok:false,erro:'Você já avaliou esta excursão.'},{status:409});
      throw error;
    }
    const {data:todas}=await supabaseAdmin.from('avaliacoes_organizadores').select('nota,palavras_chave').eq('organizador_id',id);
    return NextResponse.json({ok:true,avaliacao:criada,resumo:resumirCondutaOrganizador(todas||[])});
  } catch(error) {
    console.error('Erro ao criar avaliação:',error);
    return NextResponse.json({ok:false,erro:'Não foi possível salvar a avaliação.'},{status:500});
  }
}
