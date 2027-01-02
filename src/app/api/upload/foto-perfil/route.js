import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

const MIME_EXT = { 'image/jpeg':'jpg','image/png':'png','image/webp':'webp' };

function magicValido(bytes, tipo) {
  if (tipo === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8;
  if (tipo === 'image/png') {
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  }
  return (
    tipo === 'image/webp' &&
    String.fromCharCode(...bytes.slice(0,4)) === 'RIFF' &&
    String.fromCharCode(...bytes.slice(8,12)) === 'WEBP'
  );
}

async function usuarioSessao(request) {
  const authorization = request.headers.get('authorization') || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (!token) return null;
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

export async function POST(request) {
  const user = await usuarioSessao(request);
  if (!user) return NextResponse.json({ ok:false, erro:'Sessão inválida.' }, { status:401 });
  const form = await request.formData();
  const file = form.get('imagem');
  if (!(file instanceof File)) return NextResponse.json({ ok:false, erro:'Selecione uma imagem.' }, { status:400 });
  if (!MIME_EXT[file.type]) return NextResponse.json({ ok:false, erro:'Formato inválido.' }, { status:400 });
  if (file.size > 4 * 1024 * 1024) return NextResponse.json({ ok:false, erro:'Imagem maior que 4 MB.' }, { status:400 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!magicValido(bytes, file.type)) return NextResponse.json({ ok:false, erro:'Conteúdo da imagem inválido.' }, { status:400 });
  const ext = MIME_EXT[file.type];
  const path = `${user.id}/${Date.now()}-${randomUUID()}.${ext}`;
  const { error: uploadError } = await supabaseAdmin.storage
    .from('perfis-fotos')
    .upload(path, file, { contentType:file.type, upsert:false });
  if (uploadError) return NextResponse.json({ ok:false, erro:'Não foi possível enviar a foto.' }, { status:500 });
  const { data: publicData } = supabaseAdmin.storage.from('perfis-fotos').getPublicUrl(path);
  const url = publicData.publicUrl;
  await supabaseAdmin.from('perfis').update({ foto_url:url }).eq('id', user.id);
  await supabaseAdmin.from('organizadores').update({ foto_url:url }).eq('user_id', user.id);
  return NextResponse.json({ ok:true, url });
}

export async function DELETE(request) {
  const user = await usuarioSessao(request);
  if (!user) return NextResponse.json({ ok:false, erro:'Sessão inválida.' }, { status:401 });
  const { data: perfil } = await supabaseAdmin
    .from('perfis')
    .select('foto_url')
    .eq('id', user.id)
    .maybeSingle();
  const url = perfil?.foto_url || '';
  if (url.includes('/storage/v1/object/public/perfis-fotos/')) {
    const path = url.split('/storage/v1/object/public/perfis-fotos/')[1];
    if (path) await supabaseAdmin.storage.from('perfis-fotos').remove([path]);
  }
  await supabaseAdmin.from('perfis').update({ foto_url:null }).eq('id', user.id);
  await supabaseAdmin.from('organizadores').update({ foto_url:null }).eq('user_id', user.id);
  return NextResponse.json({ ok:true });
}
