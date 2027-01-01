import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { verificarAdminApi } from '@/lib/verificarAdminApi';
import { registrarAuditoriaAdmin } from '@/lib/auditoriaAdmin';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request, { params }) {
  const verificacao = await verificarAdminApi(request);
  if (!verificacao.ok) return NextResponse.json({ ok:false, erro:verificacao.erro }, { status:verificacao.status });
  const { id } = await params;
  const body = await request.json();
  const novoOrganizadorId = body?.novoOrganizadorId;
  if (!UUID_REGEX.test(String(novoOrganizadorId || ''))) {
    return NextResponse.json({ ok:false, erro:'Organizador selecionado inválido.' }, { status:400 });
  }
  const retomar = Boolean(body?.retomar);
  const acaoRetomar = Boolean(body?.acaoRetomar);
  const preservarEstadoPausa = Boolean(body?.preservarEstadoPausa);
  const motivo = String(body?.motivo || '').trim();
  const { data: excursaoAntes } = await supabaseAdmin.from('excursoes')
    .select('titulo,organizador_id,reservas_pausadas').eq('id', id).maybeSingle();
  if (!excursaoAntes) {
    return NextResponse.json({ ok:false, erro:'Excursão não encontrada.' }, { status:404 });
  }
  if (!acaoRetomar && novoOrganizadorId === excursaoAntes.organizador_id) {
    return NextResponse.json(
      { ok:false, erro:'Esta excursão já pertence a este organizador.' },
      { status:400 }
    );
  }
  const { data: org } = await supabaseAdmin.from('organizadores')
    .select('id,status,user_id')
    .eq('id', novoOrganizadorId).maybeSingle();
  if (!org || org.status !== 'aprovado') return NextResponse.json({ ok:false, erro:'Organizador inválido ou não aprovado.' }, { status:400 });
  if (acaoRetomar && novoOrganizadorId !== excursaoAntes.organizador_id) {
    return NextResponse.json(
      { ok:false, erro:'Retomar reservas só pode usar o organizador atual da excursão.' },
      { status:400 }
    );
  }
  const { data: perfil } = await supabaseAdmin.from('perfis').select('status_conta').eq('id', org.user_id).maybeSingle();
  if (!perfil || perfil.status_conta !== 'ativa') {
    return NextResponse.json(
      { ok:false, erro:'Novo organizador não está ativo.' },
      { status:400 }
    );
  }
  const pausadaFinal = acaoRetomar
    ? false
    : preservarEstadoPausa
    ? Boolean(excursaoAntes?.reservas_pausadas)
    : retomar
    ? false
    : true;
  const { error } = await supabaseAdmin.from('excursoes').update({
    organizador_id:novoOrganizadorId,
    reservas_pausadas:pausadaFinal,
    motivo_pausa:pausadaFinal
      ? 'Transferência concluída — decisão manual sobre retomada'
      : null,
  }).eq('id', id);
  if (error) return NextResponse.json({ ok:false, erro:'Não foi possível transferir.' }, { status:500 });
  await registrarAuditoriaAdmin({
    adminId:verificacao.adminUser.id,
    acao:acaoRetomar ? 'retomar_reservas' : 'transferir_excursao',
    alvoTipo:'excursao', alvoId:id, motivo,
    detalhes:{ organizadorAnterior:excursaoAntes?.organizador_id || null, novoOrganizador:novoOrganizadorId, retomar },
  });
  const { data: passageiros } = await supabaseAdmin
    .from('excursao_passageiros')
    .select('user_id')
    .eq('excursao_id', id)
    .in('status_aprovacao', ['aprovado','pendente'])
    .neq('status_pagamento', 'cancelado');
  const ids = [...new Set((passageiros || []).map((p) => p.user_id).filter(Boolean))];
  if (!acaoRetomar && ids.length) {
    await supabaseAdmin.from('notificacoes').insert(ids.map((userId) => ({
      user_id:userId,
      tipo:'transferencia_organizador',
      titulo:'Mudança de organizador na sua excursão',
      mensagem:`A excursão "${excursaoAntes?.titulo || 'selecionada'}" passou para o novo organizador responsável ${org.nome}. Os dados da reserva, incluindo acessibilidade/PcD quando informados, foram repassados para continuidade do embarque. Você pode cancelar sua reserva ou falar com a equipe caso não concorde.`,
      link:`/excursoes/${id}`,
    })));
  }
  return NextResponse.json({ ok:true, reservas_pausadas:pausadaFinal });
}
