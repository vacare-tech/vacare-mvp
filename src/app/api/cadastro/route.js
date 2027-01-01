import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { limparCPF, validarCPF, limparDigitos } from '@/lib/validacoesViajante';
import { verificarCpfBloqueado } from '@/lib/cpfBlocklist';

function emailValido(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function erroDuplicidade(mensagem) {
  const texto = String(mensagem || '');
  return /duplicate|already registered|already exists|in use|idx_perfis_cpf_unico|cpf.*duplicate|duplicate.*cpf/i.test(texto);
}

export async function POST(request) {
  try {
    const body = await request.json();
    const nomeLimpo = String(body?.nome || '').trim().replace(/\s+/g, ' ');
    const cpfLimpo = limparCPF(body?.cpf);
    const telefoneLimpo = limparDigitos(body?.telefone);
    const emailLimpo = String(body?.email || '').trim().toLowerCase();
    const senha = String(body?.senha || '');
    const emailRedirectTo = String(body?.emailRedirectTo || '').trim();

    if (nomeLimpo.length < 3) {
      return NextResponse.json({ ok:false, erro:'Informe seu nome completo.' }, { status:400 });
    }
    if (!validarCPF(cpfLimpo)) {
      return NextResponse.json({ ok:false, erro:'Informe um CPF válido com 11 dígitos.' }, { status:400 });
    }
    if (await verificarCpfBloqueado(cpfLimpo)) {
      return NextResponse.json({
        ok:false,
        erro:'Este CPF está impedido de criar novas contas na Vacare.',
      }, { status:403 });
    }
    if (!/^[0-9]{10,11}$/.test(telefoneLimpo)) {
      return NextResponse.json({ ok:false, erro:'Telefone deve ter 10 ou 11 dígitos.' }, { status:400 });
    }
    if (!emailValido(emailLimpo)) {
      return NextResponse.json({ ok:false, erro:'Informe um e-mail válido.' }, { status:400 });
    }
    if (senha.length < 8) {
      return NextResponse.json({ ok:false, erro:'A senha deve ter no mínimo 8 caracteres.' }, { status:400 });
    }

    const { data: perfilCpf, error: cpfError } = await supabaseAdmin
      .from('perfis')
      .select('cpf,status_conta')
      .eq('cpf', cpfLimpo)
      .maybeSingle();
    if (cpfError) throw cpfError;

    let emailExiste = false;
    let page = 1;
    while (true) {
      const { data, error } = await supabaseAdmin.auth.admin.listUsers({
        page,
        perPage: 200,
      });
      if (error) throw error;
      const usuarios = data?.users || [];
      if (usuarios.some((u) => String(u.email || '').toLowerCase() === emailLimpo)) {
        emailExiste = true;
        break;
      }
      if (usuarios.length < 200) break;
      page += 1;
    }

    const cpfExiste = Boolean(perfilCpf?.cpf);
    if (perfilCpf?.status_conta === 'banida') {
      return NextResponse.json({
        ok:false,
        erro:'Este CPF está impedido de criar novas contas na Vacare.',
      }, { status:403 });
    }
    if (emailExiste && cpfExiste) {
      return NextResponse.json({
        ok:false,
        erro:'Já existe uma conta cadastrada com este e-mail e este CPF. Faça login para acessar.',
      }, { status:400 });
    }
    if (emailExiste) {
      return NextResponse.json({
        ok:false,
        erro:'Este e-mail já está cadastrado. Faça login ou recupere sua senha.',
      }, { status:400 });
    }
    if (cpfExiste) {
      return NextResponse.json({
        ok:false,
        erro:'Este CPF já está cadastrado em outra conta.',
      }, { status:400 });
    }

    const publicKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const temp = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, publicKey, {
      auth: { autoRefreshToken:false, persistSession:false },
    });

    const { data, error } = await temp.auth.signUp({
      email: emailLimpo,
      password: senha,
      options: {
        data: {
          full_name:nomeLimpo,
          cpf:cpfLimpo,
          phone:telefoneLimpo,
          whatsapp:telefoneLimpo,
        },
        ...(emailRedirectTo ? { emailRedirectTo } : {}),
      },
    });

    if (error) {
      const mensagem = String(error.message || '');
      if (/cpf|idx_perfis_cpf_unico/i.test(mensagem)) {
        return NextResponse.json({
          ok:false,
          erro:'Este CPF já está cadastrado em outra conta.',
        }, { status:400 });
      }
      if (erroDuplicidade(mensagem)) {
        return NextResponse.json({
          ok:false,
          erro:'Este e-mail já está cadastrado. Faça login ou recupere sua senha.',
        }, { status:400 });
      }
      throw error;
    }

    if (data?.user?.identities && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return NextResponse.json({
        ok:false,
        erro:'Este e-mail já está cadastrado. Faça login ou recupere sua senha.',
      }, { status:400 });
    }

    return NextResponse.json({
      ok:true,
      precisaConfirmarEmail: !data?.session,
    });
  } catch (error) {
    console.error('Erro no cadastro:', error);
    const mensagem = String(error?.message || '');
    if (/cpf|idx_perfis_cpf_unico/i.test(mensagem)) {
      return NextResponse.json({
        ok:false,
        erro:'Este CPF já está cadastrado em outra conta.',
      }, { status:400 });
    }
    if (erroDuplicidade(mensagem)) {
      return NextResponse.json({
        ok:false,
        erro:'Este e-mail já está cadastrado. Faça login ou recupere sua senha.',
      }, { status:400 });
    }
    return NextResponse.json({
      ok:false,
      erro:'Não foi possível concluir o cadastro. Tente novamente.',
    }, { status:500 });
  }
}
