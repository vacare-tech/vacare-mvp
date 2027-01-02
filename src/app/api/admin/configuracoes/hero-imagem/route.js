import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { verificarAdminApi } from '@/lib/verificarAdminApi';

const MIME_EXT = { 'image/jpeg':'jpg','image/png':'png','image/webp':'webp' };

function magicValido(bytes, tipo) {
  if (tipo === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8;
  if (tipo === 'image/png') return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  return tipo === 'image/webp' &&
    String.fromCharCode(...bytes.slice(0,4)) === 'RIFF' &&
    String.fromCharCode(...bytes.slice(8,12)) === 'WEBP';
}

async function arquivoAtual() {
  const { data } = await supabaseAdmin
    .from('configuracoes_site')
    .select('valor')
    .eq('chave','home_hero_imagem_url')
    .maybeSingle();
  return data?.valor || '';
}

async function removerAtual(url) {
  if (!url.includes('/storage/v1/object/public/site-assets/')) return;
  const path = url.split('/storage/v1/object/public/site-assets/')[1];
  if (path) await supabaseAdmin.storage.from('site-assets').remove([path]);
}

export async function POST(request) {
  const verificacao = await verificarAdminApi(request);
  if (!verificacao.ok) return NextResponse.json({ ok:false, erro:verificacao.erro }, { status:verificacao.status });
  try {
    const form = await request.formData();
    const file = form.get('imagem');
    if (!(file instanceof File)) return NextResponse.json({ ok:false, erro:'Selecione uma imagem.' }, { status:400 });
    if (!MIME_EXT[file.type]) return NextResponse.json({ ok:false, erro:'Formato inválido. Use JPG, PNG ou WebP.' }, { status:400 });
    if (file.size > 5242880) return NextResponse.json({ ok:false, erro:'Imagem maior que 5 MB.' }, { status:400 });
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!magicValido(bytes,file.type)) return NextResponse.json({ ok:false, erro:'Conteúdo da imagem inválido.' }, { status:400 });
    const anterior = await arquivoAtual();
    const path = `hero/home-hero-${Date.now()}-${randomUUID()}.${MIME_EXT[file.type]}`;
    const { error: uploadError } = await supabaseAdmin.storage.from('site-assets').upload(path,file,{
      contentType:file.type,
      upsert:false,
    });
    if (uploadError) throw uploadError;
    const { data: publicData } = supabaseAdmin.storage.from('site-assets').getPublicUrl(path);
    const url = publicData.publicUrl;
    const { error:updateError } = await supabaseAdmin.from('configuracoes_site').upsert({
      chave:'home_hero_imagem_url',
      valor:url,
      atualizado_em:new Date().toISOString(),
      atualizado_por:verificacao.adminUser.id,
    }, { onConflict:'chave' });
    if (updateError) throw updateError;
    await removerAtual(anterior);
    return NextResponse.json({ ok:true, hero_imagem_url:url });
  } catch (error) {
    console.error('Erro ao enviar hero:', error);
    return NextResponse.json({ ok:false, erro:'Não foi possível enviar a imagem.' }, { status:500 });
  }
}

export async function DELETE(request) {
  const verificacao = await verificarAdminApi(request);
  if (!verificacao.ok) return NextResponse.json({ ok:false, erro:verificacao.erro }, { status:verificacao.status });
  try {
    const anterior = await arquivoAtual();
    await removerAtual(anterior);
    const { error } = await supabaseAdmin.from('configuracoes_site').upsert({
      chave:'home_hero_imagem_url',
      valor:null,
      atualizado_em:new Date().toISOString(),
      atualizado_por:verificacao.adminUser.id,
    }, { onConflict:'chave' });
    if (error) throw error;
    return NextResponse.json({ ok:true, hero_imagem_url:null });
  } catch (error) {
    console.error('Erro ao remover hero:', error);
    return NextResponse.json({ ok:false, erro:'Não foi possível remover a imagem.' }, { status:500 });
  }
}
