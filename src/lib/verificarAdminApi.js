import { supabaseAdmin } from '@/lib/supabaseAdmin';

export async function verificarAdminApi(request) {
  const authorization = request.headers.get('authorization') || '';
  const token = authorization.startsWith('Bearer ')
    ? authorization.slice(7).trim()
    : '';

  if (!token) {
    return { ok: false, status: 401, erro: 'Token de acesso não informado.' };
  }

  let data;
  let error;
  try {
    const resposta = await supabaseAdmin.auth.getUser(token);
    data = resposta.data;
    error = resposta.error;
  } catch (erro) {
    return {
      ok: false,
      status: 500,
      erro: erro?.message || 'Não foi possível inicializar o cliente administrativo.',
    };
  }
  if (error || !data?.user) {
    return { ok: false, status: 401, erro: 'Sessão inválida ou expirada.' };
  }

  const { data: admin, error: adminError } = await supabaseAdmin
    .from('admins')
    .select('user_id')
    .eq('user_id', data.user.id)
    .maybeSingle();

  if (adminError) {
    return {
      ok: false,
      status: 500,
      erro: 'Não foi possível verificar a permissão de administrador.',
    };
  }

  if (!admin) {
    return {
      ok: false,
      status: 403,
      erro: 'Acesso restrito a administradores da Vacare.',
    };
  }

  return { ok: true, adminUser: data.user };
}
