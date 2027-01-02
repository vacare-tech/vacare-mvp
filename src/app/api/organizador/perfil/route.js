import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export async function PATCH(request) {
  const token=(request.headers.get('authorization')||'').replace(/^Bearer\s+/i,'').trim();
  if (!token) return NextResponse.json({ok:false,erro:'Sessão inválida.'},{status:401});
  const {data,error}=await supabaseAdmin.auth.getUser(token);
  if (error||!data?.user) return NextResponse.json({ok:false,erro:'Sessão inválida.'},{status:401});
  const body=await request.json();
  const bio=String(body.bio||'').trim();
  if (bio.length>400) return NextResponse.json({ok:false,erro:'Bio deve ter no máximo 400 caracteres.'},{status:400});
  const {data:org,error:orgError}=await supabaseAdmin.from('organizadores').select('id').eq('user_id',data.user.id).maybeSingle();
  if (orgError||!org) return NextResponse.json({ok:false,erro:'Organizador não encontrado.'},{status:404});
  const {error:updateError}=await supabaseAdmin.from('organizadores').update({bio}).eq('id',org.id);
  if (updateError) return NextResponse.json({ok:false,erro:'Não foi possível salvar a bio.'},{status:500});
  return NextResponse.json({ok:true,bio});
}
