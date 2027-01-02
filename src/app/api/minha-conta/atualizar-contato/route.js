import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

async function atualizarColunaOpcionalPerfil(userId, coluna, valor) {
  const { error: schemaError } = await supabaseAdmin
    .from('perfis')
    .select(coluna)
    .limit(1);

  if (schemaError) {
    const msg = schemaError.message || '';
    if (new RegExp(`column.*${coluna}.*does not exist|could not find.*${coluna}.*column`, 'i').test(msg)) {
      return;
    }
    throw schemaError;
  }

  const { error: updateError } = await supabaseAdmin
    .from('perfis')
    .update({ [coluna]: valor })
    .eq('id', userId);
  if (updateError) throw updateError;
}

export async function POST(request) {
  const authorization = request.headers.get('authorization') || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (!token) {
    return NextResponse.json({ ok: false, erro: 'Sessão inválida.' }, { status: 401 });
  }

  try {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data?.user) {
      return NextResponse.json({ ok: false, erro: 'Sessão inválida.' }, { status: 401 });
    }

    const body = await request.json();
    const senhaAtual = String(body?.senhaAtual || '');
    const emailAtual = String(data.user.email || '').trim().toLowerCase();
    const novoEmail = String(body?.novoEmail || '').trim().toLowerCase();
    const novoTelefone = String(body?.novoTelefone || '').replace(/\D/g, '');
    const { data: perfilAtual } = await supabaseAdmin
      .from('perfis')
      .select('whatsapp,telefone')
      .eq('id', data.user.id)
      .maybeSingle();
    const telefoneAtual = String(
      perfilAtual?.whatsapp || perfilAtual?.telefone || data.user.user_metadata?.phone || ''
    ).replace(/\D/g, '');

    if (!senhaAtual) {
      return NextResponse.json({ ok: false, erro: 'Informe a senha atual.' }, { status: 400 });
    }
    if (novoTelefone && !/^[0-9]{10,11}$/.test(novoTelefone)) {
      return NextResponse.json({ ok: false, erro: 'Telefone deve ter 10 ou 11 dígitos.' }, { status: 400 });
    }
    if (novoEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(novoEmail)) {
      return NextResponse.json({ ok: false, erro: 'E-mail inválido.' }, { status: 400 });
    }

    const mudouEmail = Boolean(novoEmail && novoEmail !== emailAtual);
    const mudouTelefone = Boolean(novoTelefone && novoTelefone !== telefoneAtual);
    if (!mudouEmail && !mudouTelefone) {
      return NextResponse.json({ ok: false, erro: 'Nenhuma alteração de contato informada.' }, { status: 400 });
    }

    // Valida a senha atual usando um cliente temporário sem persistir sessão.
    const publicKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    const temp = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, publicKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { error: senhaError } = await temp.auth.signInWithPassword({
      email: emailAtual,
      password: senhaAtual,
    });
    if (senhaError) {
      return NextResponse.json({ ok: false, erro: 'Senha atual incorreta.' }, { status: 401 });
    }

    // Atualiza e-mail e metadados em uma única chamada no Supabase Auth.
    const emailFinal = mudouEmail ? novoEmail : emailAtual;
    const novoMetadata = {
      ...(data.user.user_metadata || {}),
      email: emailFinal,
      ...(novoTelefone ? { phone: novoTelefone, whatsapp: novoTelefone } : {}),
    };

    const authPayload = {
      user_metadata: novoMetadata,
      ...(mudouEmail ? { email: novoEmail, email_confirm: true } : {}),
    };

    const { error: authUpdateError } = await supabaseAdmin.auth.admin.updateUserById(
      data.user.id,
      authPayload
    );
    if (authUpdateError) {
      if (/already|in use|exist|registered/i.test(authUpdateError.message || '')) {
        return NextResponse.json(
          { ok: false, erro: 'Este e-mail já está em uso por outra conta.' },
          { status: 400 }
        );
      }
      throw authUpdateError;
    }

    // Sincroniza em public.perfis (se as colunas existirem) e em public.organizadores.
    const orgUpdate = {};
    if (novoTelefone) {
      await atualizarColunaOpcionalPerfil(data.user.id, 'whatsapp', novoTelefone);
      await atualizarColunaOpcionalPerfil(data.user.id, 'telefone', novoTelefone);
      orgUpdate.whatsapp = novoTelefone;
    }
    if (mudouEmail) {
      await atualizarColunaOpcionalPerfil(data.user.id, 'email', novoEmail);
      orgUpdate.email = novoEmail;
    }

    if (Object.keys(orgUpdate).length > 0) {
      const { error: orgError } = await supabaseAdmin
        .from('organizadores')
        .update(orgUpdate)
        .eq('user_id', data.user.id);
      if (orgError) throw orgError;
    }

    return NextResponse.json({
      ok: true,
      emailAtualizado: mudouEmail,
      telefoneAtualizado: mudouTelefone,
    });
  } catch (error) {
    console.error('Erro ao atualizar contato:', error);
    return NextResponse.json(
      { ok: false, erro: 'Não foi possível atualizar os dados.' },
      { status: 500 }
    );
  }
}