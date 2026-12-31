import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { validarCPF, limparCPF } from '@/lib/validacoesViajante';

export async function POST(request) {
  const authorization = request.headers.get('authorization') || '';
  const token = authorization.startsWith('Bearer ')
    ? authorization.slice(7).trim()
    : '';

  if (!token) {
    return NextResponse.json(
      { ok: false, erro: 'Sessão inválida.' },
      { status: 401 }
    );
  }

  try {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data?.user) {
      return NextResponse.json(
        { ok: false, erro: 'Sessão inválida.' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const cpfLimpo = limparCPF(body?.cpf);
    if (!validarCPF(cpfLimpo)) {
      return NextResponse.json(
        { ok: false, erro: 'Informe um CPF válido com 11 dígitos.' },
        { status: 400 }
      );
    }

    const { data: perfil, error: perfilError } = await supabaseAdmin
      .from('perfis')
      .select('id, cpf')
      .eq('id', data.user.id)
      .maybeSingle();
    if (perfilError) throw perfilError;

    if (perfil?.cpf) {
      return NextResponse.json(
        { ok: false, erro: 'Seu CPF já está cadastrado.' },
        { status: 400 }
      );
    }

    if (perfil) {
      const { error: updateError } = await supabaseAdmin
        .from('perfis')
        .update({ cpf: cpfLimpo })
        .eq('id', data.user.id);
      if (updateError) {
        const mensagem = String(updateError.message || '');
        if (
          updateError.code === '23505' ||
          /idx_perfis_cpf_unico|duplicate key|cpf.*duplicate|duplicate.*cpf/i.test(mensagem)
        ) {
          return NextResponse.json(
            { ok: false, erro: 'Este CPF já está cadastrado em outra conta.' },
            { status: 400 }
          );
        }
        throw updateError;
      }
    } else {
      const { error: insertError } = await supabaseAdmin
        .from('perfis')
        .insert([{
          id: data.user.id,
          nome: data.user.user_metadata?.full_name || '',
          role: 'viajante',
          cpf: cpfLimpo,
        }]);
      if (insertError) {
        const mensagem = String(insertError.message || '');
        if (
          insertError.code === '23505' ||
          /idx_perfis_cpf_unico|duplicate key|cpf.*duplicate|duplicate.*cpf/i.test(mensagem)
        ) {
          return NextResponse.json(
            { ok: false, erro: 'Este CPF já está cadastrado em outra conta.' },
            { status: 400 }
          );
        }
        throw insertError;
      }
    }

    const { error: metadataError } = await supabaseAdmin.auth.admin.updateUserById(
      data.user.id,
      {
        user_metadata: {
          ...(data.user.user_metadata || {}),
          cpf: cpfLimpo,
        },
      }
    );
    if (metadataError) throw metadataError;

    return NextResponse.json({ ok: true, cpf: cpfLimpo });
  } catch (error) {
    console.error('Erro ao salvar CPF:', error);
    return NextResponse.json(
      { ok: false, erro: 'Não foi possível salvar o CPF.' },
      { status: 500 }
    );
  }
}
