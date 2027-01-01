import { NextResponse } from 'next/server';
import { verificarAdminApi } from '@/lib/verificarAdminApi';
import { registrarAuditoriaAdmin } from '@/lib/auditoriaAdmin';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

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

export async function GET(request) {
    const verificacao = await verificarAdminApi(request);
    if (!verificacao.ok) return NextResponse.json({ ok:false, erro:verificacao.erro }, { status:verificacao.status });
    try {
      const { data: logs, error } = await supabaseAdmin
        .from('admin_audit_logs')
        .select('*')
        .order('criado_em', { ascending:false })
        .limit(50);
      if (error) throw error;
      const adminIds = [...new Set((logs || []).map((l) => l.admin_id).filter(Boolean))];
      const admins = {};
      await Promise.all(adminIds.map(async (id) => {
        const { data } = await supabaseAdmin.auth.admin.getUserById(id);
        if (data?.user) {
          admins[id] = {
            nome:data.user.user_metadata?.full_name || data.user.user_metadata?.name || data.user.email || 'Admin',
            email:data.user.email || '',
          };
        }
      }));
      const alvoIds = [...new Set((logs || []).map((l) => l.alvo_id).filter(Boolean))];
      const nomesAlvo = {};
      await Promise.all(alvoIds.map(async (alvoId) => {
        const log = (logs || []).find((l) => l.alvo_id === alvoId);
        if (log?.alvo_tipo === 'organizador') {
          const { data } = await supabaseAdmin.from('organizadores').select('nome').eq('id', alvoId).maybeSingle();
          if (data?.nome) nomesAlvo[alvoId] = data.nome;
        } else if (log?.alvo_tipo === 'excursao') {
          const { data } = await supabaseAdmin.from('excursoes').select('titulo').eq('id', alvoId).maybeSingle();
          if (data?.titulo) nomesAlvo[alvoId] = data.titulo;
        } else if (log?.alvo_tipo === 'usuario') {
          const { data } = await supabaseAdmin.auth.admin.getUserById(alvoId);
          if (data?.user) {
            nomesAlvo[alvoId] =
              data.user.user_metadata?.full_name ||
              data.user.user_metadata?.name ||
              data.user.email ||
              'Usuário';
        }
        }
      }));
      return NextResponse.json({
        ok:true,
        logs:(logs || []).map((log) => ({
          ...log,
          admin_nome:admins[log.admin_id]?.nome || 'Admin',
          admin_email:admins[log.admin_id]?.email || '',
          alvo_nome:nomesAlvo[log.alvo_id] || '',
        })),
      });
    } catch (error) {
      console.error('Erro ao consultar auditoria:', error);
      return NextResponse.json({ ok:false, erro:'Não foi possível consultar auditoria.' }, { status:500 });
    }
  }
