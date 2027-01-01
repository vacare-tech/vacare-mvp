import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'crypto';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { verificarPendenciasConta } from '@/lib/pendenciasConta';

function publicClient() {
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, key, {
    auth:{ autoRefreshToken:false, persistSession:false },
  });
}

async function atualizarPerfilAnonimo(userId) {
  const { data: perfil, error } = await supabaseAdmin
    .from('perfis')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!perfil) return;
  const update = {};
  if ('status_conta' in perfil) update.status_conta = 'encerrada';
  if ('encerrada_em' in perfil) update.encerrada_em = new Date().toISOString();
  if ('motivo_bloqueio' in perfil) update.motivo_bloqueio = null;
  if ('nome' in perfil) update.nome = 'Conta encerrada';
  if ('cpf' in perfil) update.cpf = null;
  if ('email' in perfil) update.email = null;
  if ('whatsapp' in perfil) update.whatsapp = null;
  if ('telefone' in perfil) update.telefone = null;
  const { error: updateError } = await supabaseAdmin
    .from('perfis')
    .update(update)
    .eq('id', userId);
  if (updateError) throw updateError;
}

async function anonimizarOrganizador(userId) {
  const { data: org, error } = await supabaseAdmin
    .from('organizadores')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!org) return;
  const emailSintetico = `encerrada-org-${org.id}@anon.vacare.local`;
  const update = {};
  if ('nome' in org) update.nome = 'Organizador encerrado';
  if ('email' in org) update.email = emailSintetico;
  if ('whatsapp' in org) update.whatsapp = '';
  if ('telefone' in org) update.telefone = null;
  if ('cidade' in org) update.cidade = null;
  if ('experiencia' in org) update.experiencia = null;
  if ('descricao' in org) update.descricao = null;
  if ('redes_sociais' in org) update.redes_sociais = null;
  const { error: updateError } = await supabaseAdmin
    .from('organizadores')
    .update(update)
    .eq('id', org.id);
  if (updateError) throw updateError;
}

export async function POST(request) {
  const authorization = request.headers.get('authorization') || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (!token) return NextResponse.json({ ok:false, erro:'Sessão inválida.' }, { status:401 });
  try {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data?.user) {
      return NextResponse.json({ ok:false, erro:'Sessão inválida.' }, { status:401 });
    }
    const body = await request.json();
    const senhaAtual = String(body?.senhaAtual || '');
    const confirmacao = String(body?.confirmacao || '');
    if (confirmacao !== 'ENCERRAR') {
      return NextResponse.json({ ok:false, erro:'Digite ENCERRAR para confirmar.' }, { status:400 });
    }
    if (!senhaAtual) {
      return NextResponse.json({ ok:false, erro:'Informe a senha atual.' }, { status:400 });
    }
    const { data: admin } = await supabaseAdmin
      .from('admins')
      .select('user_id')
      .eq('user_id', data.user.id)
      .maybeSingle();
    if (admin) {
      return NextResponse.json({
        ok:false,
        erro:'Contas administrativas não podem ser encerradas por aqui.',
      }, { status:403 });
    }
    const temp = publicClient();
    const { error: senhaError } = await temp.auth.signInWithPassword({
      email:data.user.email,
      password:senhaAtual,
    });
    if (senhaError) {
      return NextResponse.json({ ok:false, erro:'Senha atual incorreta.' }, { status:401 });
    }
    const pendencias = await verificarPendenciasConta(data.user.id);
    if (pendencias.possuiBloqueioEncerramento) {
      return NextResponse.json({
        ok:false,
        erro:'Resolva as pendências ativas antes de encerrar sua conta.',
        pendencias,
      }, { status:409 });
    }

    await supabaseAdmin.from('excursao_lista_espera').delete().eq('user_id', data.user.id);
    await supabaseAdmin.from('viajante_passageiros_salvos').delete().eq('user_id', data.user.id);
    await supabaseAdmin.from('notificacoes').delete().eq('user_id', data.user.id);

    const possuiHistorico =
      pendencias.possuiHistoricoPassado ||
      pendencias.possuiHistoricoAuditoria;
    if (possuiHistorico) {
      await atualizarPerfilAnonimo(data.user.id);
      await anonimizarOrganizador(data.user.id);
      const senhaForte = randomBytes(32).toString('hex');
      const emailSintetico = `encerrada-${data.user.id}@anon.vacare.local`;
      const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(
        data.user.id,
        {
          email:emailSintetico,
          email_confirm:true,
          password:senhaForte,
          user_metadata:{},
          ban_duration:'876000h',
        }
      );
      if (authError) throw authError;
      return NextResponse.json({ ok:true, modo:'anonimizada' });
    }

    const { data: org } = await supabaseAdmin
      .from('organizadores')
      .select('id')
      .eq('user_id', data.user.id)
      .maybeSingle();
    if (org?.id) {
      await supabaseAdmin.from('organizadores').delete().eq('id', org.id);
    }
    await supabaseAdmin.from('perfis').delete().eq('id', data.user.id);
    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(data.user.id);
    if (deleteError) throw deleteError;
    return NextResponse.json({ ok:true, modo:'excluida' });
  } catch (error) {
    console.error('Erro ao encerrar conta:', error);
    return NextResponse.json({ ok:false, erro:'Não foi possível encerrar a conta.' }, { status:500 });
  }
}
