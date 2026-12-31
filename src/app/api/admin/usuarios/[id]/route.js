import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { verificarAdminApi } from '@/lib/verificarAdminApi';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(request, { params }) {
  const verificacao = await verificarAdminApi(request);
  if (!verificacao.ok) {
    return NextResponse.json(
      { ok: false, erro: verificacao.erro },
      { status: verificacao.status }
    );
  }

  try {
    const { id } = await params;
    if (!UUID_REGEX.test(String(id || ''))) {
      return NextResponse.json(
        { ok: false, erro: 'Identificador de usuário inválido.' },
        { status: 400 }
      );
    }

    const body = await request.json();
    const novaSenha = String(body?.novaSenha || '');
    if (novaSenha.length < 6 || novaSenha.trim().length < 6) {
      return NextResponse.json(
        { ok: false, erro: 'A nova senha deve ter pelo menos 6 caracteres válidos.' },
        { status: 400 }
      );
    }

    const { data: adminAlvo, error: adminError } = await supabaseAdmin
      .from('admins')
      .select('user_id')
      .eq('user_id', id)
      .maybeSingle();
    if (adminError) throw adminError;

    if (adminAlvo && id !== verificacao.adminUser.id) {
      return NextResponse.json(
        {
          ok: false,
          erro: 'Por segurança, você não pode alterar a senha de outro administrador.',
        },
        { status: 400 }
      );
    }

    const { error } = await supabaseAdmin.auth.admin.updateUserById(id, {
      password: novaSenha,
    });
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Erro ao alterar senha:', error);
    return NextResponse.json(
      { ok: false, erro: 'Não foi possível alterar a senha.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request, { params }) {
  const verificacao = await verificarAdminApi(request);
  if (!verificacao.ok) {
    return NextResponse.json(
      { ok: false, erro: verificacao.erro },
      { status: verificacao.status }
    );
  }

  try {
    const { id } = await params;
    if (!UUID_REGEX.test(String(id || ''))) {
      return NextResponse.json(
        { ok: false, erro: 'Identificador de usuário inválido.' },
        { status: 400 }
      );
    }

    if (id === verificacao.adminUser.id) {
      return NextResponse.json(
        { ok: false, erro: 'Você não pode apagar a própria conta administradora.' },
        { status: 400 }
      );
    }

    const { data: adminAlvo, error: adminError } = await supabaseAdmin
      .from('admins')
      .select('user_id')
      .eq('user_id', id)
      .maybeSingle();
    if (adminError) throw adminError;
    if (adminAlvo) {
      return NextResponse.json(
        { ok: false, erro: 'Não é permitido apagar o cadastro de outro administrador.' },
        { status: 400 }
      );
    }

    // 1) Se for organizador, impede apagar enquanto houver excursão ativa na vitrine/análise.
    const { data: organizador, error: orgError } = await supabaseAdmin
      .from('organizadores')
      .select('id')
      .eq('user_id', id)
      .maybeSingle();
    if (orgError) throw orgError;

    if (organizador) {
      const { count: ativasCount, error: ativasError } = await supabaseAdmin
        .from('excursoes')
        .select('id', { count: 'exact', head: true })
        .eq('organizador_id', organizador.id)
        .in('status', ['publicada', 'em_analise', 'ajustes_solicitados']);
      if (ativasError) throw ativasError;

      if ((ativasCount || 0) > 0) {
        return NextResponse.json(
          {
            ok: false,
            erro: `Este organizador possui ${ativasCount} excursão(ões) ativa(s) ou em análise. Encerre-as na aba Excursões antes de apagar o cadastro.`,
          },
          { status: 400 }
        );
      }
    }

    // 2) Desvincula reservas antigas (mantendo o histórico financeiro do organizador) e limpa fila de espera.
    const { error: unlinkPassError } = await supabaseAdmin
      .from('excursao_passageiros')
      .update({ user_id: null })
      .eq('user_id', id);
    if (unlinkPassError) throw unlinkPassError;

    const { error: deleteEsperaError } = await supabaseAdmin
      .from('excursao_lista_espera')
      .delete()
      .eq('user_id', id);
    if (deleteEsperaError) throw deleteEsperaError;

    // 3) Remove perfil de organizador (se houver) e perfil geral antes de apagar no Auth.
    if (organizador) {
      const { error: deleteOrgError } = await supabaseAdmin
        .from('organizadores')
        .delete()
        .eq('id', organizador.id);
      if (deleteOrgError) throw deleteOrgError;
    }

    const { error: deletePerfilError } = await supabaseAdmin
      .from('perfis')
      .delete()
      .eq('id', id);
    if (deletePerfilError) throw deletePerfilError;

    // 4) Apaga o usuário no Supabase Auth (notificações e passageiros salvos caem via CASCADE).
    const { error: deleteAuthError } = await supabaseAdmin.auth.admin.deleteUser(id);
    if (deleteAuthError) {
      const mensagem = String(deleteAuthError.message || '');
      if (/foreign key|constraint|referenc/i.test(mensagem)) {
        return NextResponse.json(
          {
            ok: false,
            erro: 'Não foi possível apagar porque há um registro relacionado com restrição de exclusão.',
          },
          { status: 400 }
        );
      }
      throw deleteAuthError;
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Erro ao apagar usuário:', error);
    const mensagem = String(error?.message || '');
    if (/foreign key|constraint|referenc/i.test(mensagem)) {
      return NextResponse.json(
        {
          ok: false,
          erro: 'Não foi possível apagar porque existem registros vinculados com restrição no banco.',
        },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { ok: false, erro: 'Não foi possível apagar o cadastro deste usuário.' },
      { status: 500 }
    );
  }
}