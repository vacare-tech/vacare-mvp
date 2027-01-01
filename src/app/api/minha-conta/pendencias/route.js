import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { verificarPendenciasConta } from '@/lib/pendenciasConta';

export async function GET(request) {
  const authorization = request.headers.get('authorization') || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (!token) return NextResponse.json({ ok:false, erro:'Sessão inválida.' }, { status:401 });
  try {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data?.user) {
      return NextResponse.json({ ok:false, erro:'Sessão inválida.' }, { status:401 });
    }
    const { data: admin } = await supabaseAdmin
      .from('admins')
      .select('user_id')
      .eq('user_id', data.user.id)
      .maybeSingle();
    const pendencias = await verificarPendenciasConta(data.user.id);
    return NextResponse.json({ ok:true, ehAdmin:Boolean(admin), pendencias });
  } catch (error) {
    console.error('Erro ao consultar pendências da conta:', error);
    return NextResponse.json({ ok:false, erro:'Não foi possível consultar pendências.' }, { status:500 });
  }
}
