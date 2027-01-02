import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { limparCPF, validarCPF } from '@/lib/validacoesViajante';
import { verificarCpfBloqueado } from '@/lib/cpfBlocklist';

function emailValido(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function erroDuplicidade(mensagem) {
  const texto = String(mensagem || '');
  return /duplicate|already registered|already exists|in use|idx_perfis_cpf_unico/i.test(texto);
}

export async function POST(request) {
  let novoUserId = null;
  try {
    const contentType = request.headers.get('content-type') || '';
    let body = {};
    let fotoFile = null;
    if (contentType.includes('multipart/form-data')) {
      const form = await request.formData();
      body = Object.fromEntries(form.entries());
      fotoFile = form.get('foto');
    } else {
      body = await request.json();
    }
    const nome = String(body?.nome || '').trim().replace(/\s+/g, ' ');
    const cpf = limparCPF(body?.cpf);
    const telefone = String(body?.telefone || '').replace(/\D/g, '');
    const email = String(body?.email || '').trim().toLowerCase();
    const senha = String(body?.senha || '');
    const cidade = String(body?.cidade || '').trim();
    const experiencia = String(body?.experiencia || '').trim();
    const emailRedirectTo = String(body?.emailRedirectTo || '').trim();

    if (nome.length < 3) {
      return NextResponse.json({ ok:false, erro:'Informe seu nome completo.' }, { status:400 });
    }
    if (!validarCPF(cpf)) {
      return NextResponse.json({ ok:false, erro:'Informe um CPF válido com 11 dígitos.' }, { status:400 });
    }
    if (await verificarCpfBloqueado(cpf)) {
      return NextResponse.json({
        ok:false,
        erro:'Este CPF está impedido de criar novas contas na Vacare.',
      }, { status:403 });
    }
    if (!emailValido(email)) {
      return NextResponse.json({ ok:false, erro:'Informe um e-mail válido.' }, { status:400 });
    }
    if (!/^[0-9]{10,11}$/.test(telefone)) {
      return NextResponse.json({ ok:false, erro:'Telefone deve ter 10 ou 11 dígitos.' }, { status:400 });
    }
    if (senha.length < 8) {
      return NextResponse.json({ ok:false, erro:'A senha deve ter no mínimo 8 caracteres.' }, { status:400 });
    }

    const { data: perfilCpf, error: cpfError } = await supabaseAdmin
      .from('perfis')
      .select('cpf,status_conta')
      .eq('cpf', cpf)
      .maybeSingle();
    if (cpfError) throw cpfError;
    if (perfilCpf?.cpf) {
      if (perfilCpf.status_conta === 'banida') {
        return NextResponse.json({
          ok:false,
          erro:'Este CPF está impedido de criar novas contas na Vacare.',
        }, { status:403 });
      }
      return NextResponse.json({
        ok:false,
        erro:'Este CPF já está cadastrado em outra conta.',
      }, { status:400 });
    }

    let emailExiste = false;
    let pagina = 1;
    while (true) {
      const { data, error } = await supabaseAdmin.auth.admin.listUsers({
        page: pagina,
        perPage: 200,
      });
      if (error) throw error;
      const usuarios = data?.users || [];
      if (usuarios.some((usuario) => String(usuario.email || '').toLowerCase() === email)) {
        emailExiste = true;
        break;
      }
      if (usuarios.length < 200) break;
      pagina += 1;
    }
    if (emailExiste) {
      return NextResponse.json({
        ok:false,
        erro:'Este e-mail já está cadastrado. Faça login ou recupere sua senha.',
      }, { status:400 });
    }

    const publicKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const temp = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, publicKey, {
      auth: { autoRefreshToken:false, persistSession:false },
    });
    const { data, error } = await temp.auth.signUp({
      email,
      password: senha,
      options: {
        data: {
          full_name:nome,
          cpf,
          phone:telefone,
          whatsapp:telefone,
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
    if (
      data?.user?.identities &&
      Array.isArray(data.user.identities) &&
      data.user.identities.length === 0
    ) {
      return NextResponse.json({
        ok:false,
        erro:'Este e-mail já está cadastrado. Faça login ou recupere sua senha.',
      }, { status:400 });
    }
    if (!data?.user?.id) {
      throw new Error('Supabase não retornou o usuário criado.');
    }
    novoUserId = data.user.id;

    const { error: perfilError } = await supabaseAdmin
      .from('perfis')
      .upsert({
        id: novoUserId,
        nome,
        role:'viajante',
        cpf,
      }, { onConflict:'id' });
    if (perfilError) throw perfilError;

    const { error: organizadorError } = await supabaseAdmin
      .from('organizadores')
      .insert([{
        user_id: novoUserId,
        nome,
        email,
        whatsapp:telefone,
        cidade,
        experiencia,
        status:'pendente',
      }]);
    if (organizadorError) throw organizadorError;
    let fotoUrl = null;
    if (fotoFile instanceof File) {
      const bytes = new Uint8Array(await fotoFile.arrayBuffer());
      const magic =
        bytes[0] === 0xff && bytes[1] === 0xd8 ? 'image/jpeg' :
        bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 ? 'image/png' :
        String.fromCharCode(...bytes.slice(0,4)) === 'RIFF' &&
        String.fromCharCode(...bytes.slice(8,12)) === 'WEBP' ? 'image/webp' : '';
      const ext =
        fotoFile.type === 'image/jpeg' ? 'jpg' :
        fotoFile.type === 'image/png' ? 'png' :
        fotoFile.type === 'image/webp' ? 'webp' : '';
      if (!ext || magic !== fotoFile.type || fotoFile.size > 4 * 1024 * 1024) {
        throw new Error('Foto inválida.');
      }
      const path = `${novoUserId}/${Date.now()}-${randomUUID()}.${ext}`;
      const { error: uploadError } = await supabaseAdmin.storage
        .from('organizadores-fotos')
        .upload(path, fotoFile, { contentType:fotoFile.type, upsert:false });
      if (uploadError) throw uploadError;
      const { data: publicData } = supabaseAdmin.storage
        .from('organizadores-fotos')
        .getPublicUrl(path);
      fotoUrl = publicData.publicUrl;
      await supabaseAdmin.from('organizadores').update({ foto_url:fotoUrl }).eq('user_id', novoUserId);
      await supabaseAdmin.from('perfis').update({ foto_url:fotoUrl }).eq('id', novoUserId);
    }

    return NextResponse.json({
      ok:true,
      precisaConfirmarEmail: !data?.session,
      email,
    });
  } catch (error) {
    if (novoUserId) {
      await supabaseAdmin.auth.admin.deleteUser(novoUserId);
    }
    console.error('Erro no cadastro de organizador:', error);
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
