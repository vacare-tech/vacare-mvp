import { supabaseAdmin } from '@/lib/supabaseAdmin';

export async function registrarAuditoriaAdmin({
  adminId,
  acao,
  alvoTipo,
  alvoId,
  motivo = null,
  detalhes = {},
}) {
  const { error } = await supabaseAdmin.from('admin_audit_logs').insert([{
    admin_id:adminId,
    acao,
    alvo_tipo:alvoTipo,
    alvo_id:String(alvoId),
    motivo,
    detalhes,
  }]);
  if (error) {
    console.error('Erro ao inserir log de auditoria:', error);
    throw error;
  }
}
