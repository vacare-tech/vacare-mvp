import { createHmac } from 'crypto';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

function segredo() {
  const secret = process.env.CPF_BLOCKLIST_SECRET;
  if (!secret) throw new Error('CPF_BLOCKLIST_SECRET não configurada no servidor.');
  return secret;
}

export function gerarHashCpf(cpf) {
  const digitos = String(cpf || '').replace(/\D/g, '');
  if (!/^[0-9]{11}$/.test(digitos)) throw new Error('CPF inválido para blocklist.');
  return createHmac('sha256', segredo()).update(digitos).digest('hex');
}

export async function verificarCpfBloqueado(cpf) {
  const hash = gerarHashCpf(cpf);
  const { data, error } = await supabaseAdmin
    .from('cpfs_bloqueados')
    .select('id')
    .eq('cpf_hash', hash)
    .eq('ativo', true)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function registrarCpfBloqueado({ cpf, motivo, adminId }) {
  const hash = gerarHashCpf(cpf);
  const { error } = await supabaseAdmin.from('cpfs_bloqueados').upsert({
    cpf_hash:hash,
    motivo,
    admin_id:adminId,
    ativo:true,
    atualizado_em:new Date().toISOString(),
  }, { onConflict:'cpf_hash' });
  if (error) throw error;
}

export async function liberarCpfBloqueado(cpf) {
  const hash = gerarHashCpf(cpf);
  const { error } = await supabaseAdmin.from('cpfs_bloqueados')
    .update({ ativo:false, atualizado_em:new Date().toISOString() })
    .eq('cpf_hash', hash);
  if (error) throw error;
}
