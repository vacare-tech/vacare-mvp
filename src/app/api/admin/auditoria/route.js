import { NextResponse } from 'next/server';
import { verificarAdminApi } from '@/lib/verificarAdminApi';
import { registrarAuditoriaAdmin } from '@/lib/auditoriaAdmin';

export async function POST(request) {
  const verificacao = await verificarAdminApi(request);
  if (!verificacao.ok) return NextResponse.json({ ok:false, erro:verificacao.erro }, { status:verificacao.status });
  const body = await request.json();
  try {
    await registrarAuditoriaAdmin({
      adminId:verificacao.adminUser.id,
      acao:body?.acao,
      alvoTipo:body?.alvoTipo,
      alvoId:body?.alvoId,
      motivo:body?.motivo || null,
      detalhes:body?.detalhes || {},
    });
    return NextResponse.json({ ok:true });
  } catch (error) {
    console.error('Erro ao registrar auditoria:', error);
    return NextResponse.json({ ok:false, erro:'Não foi possível registrar auditoria.' }, { status:500 });
  }
}
