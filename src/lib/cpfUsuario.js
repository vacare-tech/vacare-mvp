// Busca o CPF pela fonte principal e usa o RPC como confirmação segura.
export async function buscarEstadoCpf(supabase, userId, cpfMetadata = '') {
  if (!userId) return { temCpf: false, cpf: '' };

  const [rpcResultado, perfilResultado] = await Promise.all([
    supabase.rpc('usuario_tem_cpf', { p_user_id: userId }),
    supabase.from('perfis').select('cpf').eq('id', userId).maybeSingle(),
  ]);

  const cpfPerfil = perfilResultado.data?.cpf || '';
  const temCpfRpc = rpcResultado.error ? null : Boolean(rpcResultado.data);
  const cpfFallback = String(cpfMetadata || '').replace(/\D/g, '').slice(0, 11);
  const temCpf = Boolean(cpfPerfil) || temCpfRpc === true;

  // O metadata só é usado quando o RPC confirmou que o CPF existe no banco.
  return {
    temCpf,
    cpf: cpfPerfil || (temCpfRpc === true ? cpfFallback : ''),
  };
}
