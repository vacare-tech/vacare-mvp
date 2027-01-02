import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { verificarAdminApi } from '@/lib/verificarAdminApi';
import { registrarAuditoriaAdmin } from '@/lib/auditoriaAdmin';
import { mascararEmail } from '@/lib/mascaraEmail';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request, { params }) {
  const verificacao = await verificarAdminApi(request);
  if (!verificacao.ok) {
    return NextResponse.json(
      { ok:false, erro:verificacao.erro },
      { status:verificacao.status }
    );
  }

  try {
    const { id } = await params;
    if (!UUID_REGEX.test(String(id || ''))) {
      return NextResponse.json(
        { ok:false, erro:'Identificador de usuário inválido.' },
        { status:400 }
      );
    }
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(id);
    if (error || !data?.user) {
      return NextResponse.json(
        { ok:false, erro:'Usuário não encontrado.' },
        { status:404 }
      );
    }
    const targetEmail = String(data.user.email || '').trim().toLowerCase();
    if (!targetEmail) {
      return NextResponse.json(
        { ok:false, erro:'Este usuário não possui e-mail cadastrado.' },
        { status:400 }
      );
    }
    const { data: perfil } = await supabaseAdmin
      .from('perfis')
      .select('status_conta')
      .eq('id', id)
      .maybeSingle();
    if (perfil?.status_conta === 'encerrada') {
      return NextResponse.json(
        { ok:false, erro:'Não é possível enviar redefinição para uma conta encerrada.' },
        { status:400 }
      );
    }

    const key =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const temp = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, key, {
      auth:{ autoRefreshToken:false, persistSession:false },
    });
    const origin = new URL(request.url).origin;
    const { error: resetError } = await temp.auth.resetPasswordForEmail(targetEmail, {
      redirectTo:`${origin}/redefinir-senha`,
    });
    if (resetError) {
      const mensagem = String(resetError.message || '').toLowerCase();
      if (/rate limit|too many|60 seconds|security purposes/i.test(mensagem)) {
        return NextResponse.json(
          { ok:false, erro:'O Supabase limitou os envios. Aguarde alguns minutos antes de tentar novamente.' },
          { status:429 }
        );
      }
      throw resetError;
    }

    await registrarAuditoriaAdmin({
      adminId:verificacao.adminUser.id,
      acao:'admin_enviou_redefinicao_senha',
      alvoTipo:'usuario',
      alvoId:id,
      detalhes:{ email_mascarado:mascararEmail(targetEmail) },
    });
    return NextResponse.json({
      ok:true,
      mensagem:'Link de redefinição enviado para o e-mail cadastrado do usuário.',
      emailMascarado:mascararEmail(targetEmail),
    });
  } catch (error) {
    console.error('Erro ao enviar redefinição pelo admin:', error);
    return NextResponse.json(
      { ok:false, erro:'Não foi possível enviar o link de redefinição.' },
      { status:500 }
    );
  }
}
