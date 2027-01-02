import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { verificarAdminApi } from '@/lib/verificarAdminApi';

const MIME_EXT = {
  'image/jpeg':'jpg',
  'image/png':'png',
  'image/webp':'webp',
};

export async function POST(request) {
  const authorization = request.headers.get('authorization') || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (!token) return NextResponse.json({ ok:false, erro:'Sessão inválida.' }, { status:401 });
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data?.user) return NextResponse.json({ ok:false, erro:'Sessão inválida.' }, { status:401 });
  const admin = await verificarAdminApi(request);
  let permitido = admin.ok;
  if (!permitido) {
    const { data: org } = await supabaseAdmin
      .from('organizadores')
      .select('id,status,user_id')
      .eq('user_id', data.user.id)
      .maybeSingle();
    const { data: perfil } = await supabaseAdmin
      .from('perfis')
      .select('status_conta')
      .eq('id', data.user.id)
      .maybeSingle();
    permitido = Boolean(org?.status === 'aprovado' && perfil?.status_conta === 'ativa');
  }
  if (!permitido) return NextResponse.json({ ok:false, erro:'Acesso permitido apenas ao organizador aprovado/ativo ou Admin.' }, { status:403 });
  const form = await request.formData();
  const file = form.get('imagem');
  if (!(file instanceof File)) return NextResponse.json({ ok:false, erro:'Selecione uma imagem.' }, { status:400 });
  if (!MIME_EXT[file.type]) return NextResponse.json({ ok:false, erro:'Formato inválido.' }, { status:400 });
  if (file.size > 4 * 1024 * 1024) return NextResponse.json({ ok:false, erro:'Imagem maior que 4 MB.' }, { status:400 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const magic =
    bytes[0] === 0xff && bytes[1] === 0xd8 ? 'image/jpeg' :
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 ? 'image/png' :
    String.fromCharCode(...bytes.slice(0,4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8,12)) === 'WEBP' ? 'image/webp' : '';
  if (!magic || magic !== file.type) return NextResponse.json({ ok:false, erro:'Conteúdo da imagem inválido.' }, { status:400 });
  const ext = MIME_EXT[file.type];
  const path = `${data.user.id}/${Date.now()}-${randomUUID()}.${ext}`;
  const { error: uploadError } = await supabaseAdmin.storage
    .from('excursoes-banners')
    .upload(path, file, { contentType:file.type, upsert:false });
  if (uploadError) return NextResponse.json({ ok:false, erro:'Não foi possível enviar o banner.' }, { status:500 });
  const { data: publicData } = supabaseAdmin.storage.from('excursoes-banners').getPublicUrl(path);
  return NextResponse.json({ ok:true, url:publicData.publicUrl });
}
