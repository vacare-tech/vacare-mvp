import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { data, error } = await supabaseAdmin
      .from('configuracoes_site')
      .select('valor')
      .eq('chave','home_hero_imagem_url')
      .maybeSingle();
    if (error) throw error;
    return NextResponse.json({
      ok:true,
      hero_imagem_url:data?.valor || null,
    }, { headers:{ 'Cache-Control':'no-store, max-age=0' } });
  } catch (error) {
    console.error('Erro ao carregar hero:', error);
    return NextResponse.json({ ok:false, erro:'Não foi possível carregar a imagem do hero.' }, { status:500 });
  }
}
