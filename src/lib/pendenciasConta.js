import { supabaseAdmin } from '@/lib/supabaseAdmin';

export async function verificarPendenciasConta(userId) {
  const hoje = new Date().toISOString().slice(0, 10);
  const [{ data: org }, { data: excursoes }, { data: reservas }, { data: espera }, { data: audit }] =
    await Promise.all([
      supabaseAdmin.from('organizadores').select('id').eq('user_id', userId).maybeSingle(),
      supabaseAdmin.from('excursoes').select('id,titulo,status,data_ida,organizador_id,reservas_pausadas'),
      supabaseAdmin.from('excursao_passageiros')
        .select('id,user_id,excursao_id,status_pagamento,status_aprovacao'),
      supabaseAdmin.from('excursao_lista_espera')
        .select('id,status')
        .eq('user_id', userId),
      supabaseAdmin.from('admin_audit_logs')
        .select('id')
        .eq('alvo_id', userId),
    ]);

  const orgId = org?.id;
  const excursoesOrg = (excursoes || []).filter((e) => e.organizador_id === orgId);
  const idsOrg = new Set(excursoesOrg.map((e) => e.id));
  const passageirosAtivos = (reservas || []).filter((p) =>
    idsOrg.has(p.excursao_id) &&
    p.status_pagamento !== 'cancelado' &&
    p.status_aprovacao === 'aprovado'
  );
  const qtdPorExc = {};
  passageirosAtivos.forEach((p) => {
    qtdPorExc[p.excursao_id] = (qtdPorExc[p.excursao_id] || 0) + 1;
  });
  const excursoesAtivas = excursoesOrg
    .filter((e) =>
      ['publicada', 'em_analise', 'ajustes_solicitados'].includes(e.status) ||
      (e.data_ida >= hoje && (qtdPorExc[e.id] || 0) > 0)
    )
    .map((e) => ({
      ...e,
      qtdPassageirosAtivos: qtdPorExc[e.id] || 0,
    }));

  const reservasUsuario = (reservas || []).filter((p) =>
    p.user_id === userId &&
    p.status_pagamento !== 'cancelado' &&
    ['aprovado', 'pendente'].includes(p.status_aprovacao)
  );
  const mapaExc = new Map((excursoes || []).map((e) => [e.id, e]));
  const reservasAtivasViajante = reservasUsuario
    .map((p) => {
      const e = mapaExc.get(p.excursao_id);
      if (!e || e.data_ida < hoje) return null;
      return {
        id:p.id,
        excursao_id:p.excursao_id,
        tituloExcursao:e.titulo,
        status:p.status_aprovacao,
        data_ida:e.data_ida,
      };
    })
    .filter(Boolean);
  const entradasListaEspera = (espera || []).filter((e) =>
    ['aguardando', 'convidado'].includes(e.status)
  ).length;
  const possuiHistoricoPassado =
    excursoesOrg.length > 0 ||
    (reservas || []).some((p) => p.user_id === userId) ||
    (espera || []).length > 0;
  const possuiHistoricoAuditoria = (audit || []).length > 0;
  const totalExcursoesHistorico = excursoesOrg.length;
  const totalReservasHistorico = (reservas || []).filter(
    (p) => p.user_id === userId
  ).length;

  return {
    excursoesAtivas,
    totalPassageirosEmExcursoes: passageirosAtivos.length,
    reservasAtivasViajante,
    entradasListaEspera,
    possuiHistoricoPassado:
      possuiHistoricoPassado || possuiHistoricoAuditoria,
    possuiHistoricoAuditoria,
    totalExcursoesHistorico,
    totalReservasHistorico,
    possuiBloqueioEncerramento:
      excursoesAtivas.length > 0 || reservasAtivasViajante.length > 0,
  };
}
