import { NextResponse } from 'next/server';
import { verificarAdminApi } from '@/lib/verificarAdminApi';
import { verificarPendenciasConta } from '@/lib/pendenciasConta';

export async function GET(request, { params }) {
  const verificacao = await verificarAdminApi(request);
  if (!verificacao.ok) return NextResponse.json({ ok:false, erro:verificacao.erro }, { status:verificacao.status });
  const { id } = await params;
  try {
    const pendencias = await verificarPendenciasConta(id);
    return NextResponse.json({ ok:true, pendencias });
  } catch (error) {
    console.error('Erro ao consultar pendências:', error);
    return NextResponse.json({ ok:false, erro:'Não foi possível consultar pendências.' }, { status:500 });
  }
}
