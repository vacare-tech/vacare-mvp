import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { verificarAdminApi } from '@/lib/verificarAdminApi';
import { registrarCpfBloqueado, liberarCpfBloqueado } from '@/lib/cpfBlocklist';
import { registrarAuditoriaAdmin } from '@/lib/auditoriaAdmin';

export async function POST(request, { params }) {
  const verificacao = await verificarAdminApi(request);
  if (!verificacao.ok) return NextResponse.json({ ok:false, erro:verificacao.erro }, { status:verificacao.status });
  const { id } = await params;
  const body = await request.json();
  const acao = body?.acao;
  const motivo = String(body?.motivo || '').trim();
  if (id === verificacao.adminUser.id) return NextResponse.json({ ok:false, erro:'Você não pode banir a própria conta.' }, { status:400 });
  const { data: admin } = await supabaseAdmin.from('admins').select('user_id').eq('user_id', id).maybeSingle();
  if (admin) return NextResponse.json({ ok:false, erro:'Não é permitido banir outro administrador.' }, { status:400 });
  if (['suspender','banir'].includes(acao) && !motivo) return NextResponse.json({ ok:false, erro:'Informe o motivo.' }, { status:400 });
  try {
    const { data: perfil } = await supabaseAdmin
      .from('perfis')
      .select('cpf,status_conta')
      .eq('id', id)
      .maybeSingle();
    const statusAnterior = perfil?.status_conta || 'ativa';
    if (acao === 'suspender' || acao === 'banir') {
      const statusConta = acao === 'suspender' ? 'suspensa' : 'banida';
      const motivoPausa =
        acao === 'suspender'
          ? 'Organizador suspenso pela plataforma'
          : 'Organizador banido pela plataforma';
      await supabaseAdmin.from('perfis').update({ status_conta:statusConta, motivo_bloqueio:motivo }).eq('id', id);
      await supabaseAdmin.auth.admin.updateUserById(id, { ban_duration:'876000h' });
      const { data: org } = await supabaseAdmin.from('organizadores').select('id').eq('user_id', id).maybeSingle();
      if (org?.id) {
        await supabaseAdmin.from('excursoes').update({
          reservas_pausadas:true,
          motivo_pausa:motivoPausa,
        }).eq('organizador_id', org.id).in('status', ['publicada','em_analise','ajustes_solicitados']);
        if (acao === 'banir') {
          await supabaseAdmin.from('excursoes').update({
            motivo_pausa:motivoPausa,
          }).eq('organizador_id', org.id)
            .eq('reservas_pausadas', true)
            .eq('motivo_pausa', 'Organizador suspenso pela plataforma');
        }
      }
      if (acao === 'banir' && perfil?.cpf) {
        await registrarCpfBloqueado({ cpf:perfil.cpf, motivo, adminId:verificacao.adminUser.id });
      }
      await registrarAuditoriaAdmin({
        adminId:verificacao.adminUser.id,
        acao:acao === 'suspender' ? 'suspender_conta' : 'banir_conta',
        alvoTipo:'usuario', alvoId:id, motivo,
      });
    } else if (acao === 'reativar') {
      await supabaseAdmin.from('perfis').update({ status_conta:'ativa', motivo_bloqueio:null }).eq('id', id);
      await supabaseAdmin.auth.admin.updateUserById(id, { ban_duration:'none' });
      if (perfil?.cpf) await liberarCpfBloqueado(perfil.cpf);
      let excursoesRetomadas = 0;
      if (statusAnterior === 'suspensa') {
        const { data: org } = await supabaseAdmin
          .from('organizadores')
          .select('id')
          .eq('user_id', id)
          .maybeSingle();
        if (org?.id) {
          const { data: excursoesSuspensas } = await supabaseAdmin
            .from('excursoes')
            .select('id')
            .eq('organizador_id', org.id)
            .eq('reservas_pausadas', true)
            .eq('motivo_pausa', 'Organizador suspenso pela plataforma');
          excursoesRetomadas = excursoesSuspensas?.length || 0;
          await supabaseAdmin.from('excursoes').update({
            reservas_pausadas:false,
            motivo_pausa:null,
          }).eq('organizador_id', org.id)
            .eq('reservas_pausadas', true)
            .eq('motivo_pausa', 'Organizador suspenso pela plataforma');
        }
      }
      await registrarAuditoriaAdmin({
        adminId:verificacao.adminUser.id,
        acao:'reativar_conta',
        alvoTipo:'usuario', alvoId:id,
        detalhes:{ statusAnterior, excursoesRetomadas },
      });
    } else {
      return NextResponse.json({ ok:false, erro:'Ação inválida.' }, { status:400 });
    }
    return NextResponse.json({ ok:true });
  } catch (error) {
    console.error('Erro ao banir/reativar:', error);
    return NextResponse.json({ ok:false, erro:'Não foi possível alterar o status da conta.' }, { status:500 });
  }
}
