import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { verificarAdminApi } from '@/lib/verificarAdminApi';

function estaBanido(user) {
  if (!user.banned_until) return false;
  return new Date(user.banned_until).getTime() > Date.now();
}

export async function GET(request) {
  const verificacao = await verificarAdminApi(request);
  if (!verificacao.ok) {
    return NextResponse.json(
      { ok: false, erro: verificacao.erro },
      { status: verificacao.status }
    );
  }

  try {
    const usuariosAuth = [];
    let page = 1;
    while (true) {
      const { data, error } = await supabaseAdmin.auth.admin.listUsers({
        page,
        perPage: 200,
      });
      if (error) throw error;
      const lote = data?.users || [];
      usuariosAuth.push(...lote);
      if (lote.length < 200) break;
      page += 1;
    }

    const [orgRes, adminsRes, excRes, passRes, perfisRes] = await Promise.all([
      supabaseAdmin.from('organizadores').select('*'),
      supabaseAdmin.from('admins').select('user_id'),
      supabaseAdmin.from('excursoes').select('organizador_id'),
      supabaseAdmin.from('excursao_passageiros').select('user_id'),
      supabaseAdmin.from('perfis').select('id,status_conta,motivo_bloqueio'),
    ]);

    if (orgRes.error) throw orgRes.error;
    if (adminsRes.error) throw adminsRes.error;
    if (excRes.error) throw excRes.error;
    if (passRes.error) throw passRes.error;
    if (perfisRes.error) throw perfisRes.error;

    const organizadoresPorUser = new Map(
      (orgRes.data || []).map((item) => [item.user_id, item])
    );
    const adminsSet = new Set(
      (adminsRes.data || []).map((item) => item.user_id)
    );
    const excursaoContagem = new Map();
    for (const item of excRes.data || []) {
      if (!item.organizador_id) continue;
      excursaoContagem.set(
        item.organizador_id,
        (excursaoContagem.get(item.organizador_id) || 0) + 1
      );
    }
    const reservaContagem = new Map();
    for (const item of passRes.data || []) {
      if (!item.user_id) continue;
      reservaContagem.set(
        item.user_id,
        (reservaContagem.get(item.user_id) || 0) + 1
      );
    }
    const perfisPorUser = new Map((perfisRes.data || []).map((p) => [p.id,p]));

    const trintaDiasAtras = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const usuarios = usuariosAuth.map((user) => {
      const organizador = organizadoresPorUser.get(user.id) || null;
      const perfil = perfisPorUser.get(user.id) || null;
      const ehAdmin = adminsSet.has(user.id);
      const metadata = user.user_metadata || {};
      const nome =
        metadata.full_name ||
        metadata.name ||
        organizador?.nome ||
        'Sem nome';
      return {
        id: user.id,
        nome,
        email: user.email || '',
        telefone: organizador?.whatsapp || metadata.phone || metadata.whatsapp || '',
        created_at: user.created_at,
        last_sign_in_at: user.last_sign_in_at || null,
        email_confirmed_at: user.email_confirmed_at || null,
        banned_until: user.banned_until || null,
        ativo:
          Boolean(user.email_confirmed_at) &&
          !estaBanido(user),
        ehAdmin,
        statusConta:perfil?.status_conta || 'ativa',
        motivoBloqueio:perfil?.motivo_bloqueio || '',
        organizador,
        papel: organizador ? 'organizador' : 'viajante',
        statusOrganizador: organizador?.status || null,
        quantidadeExcursões: organizador
          ? excursaoContagem.get(organizador.id) || 0
          : 0,
        quantidadeReservas: reservaContagem.get(user.id) || 0,
      };
    });

    usuarios.sort((a, b) => {
      const aData = new Date(a.last_sign_in_at || a.created_at || 0).getTime();
      const bData = new Date(b.last_sign_in_at || b.created_at || 0).getTime();
      return bData - aData;
    });

    const organizadores = usuarios.filter((u) => u.papel === 'organizador').length;
    const viajantes = usuarios.filter((u) => u.papel === 'viajante').length;
    const ativosUltimos30Dias = usuarios.filter((u) => {
      if (!u.last_sign_in_at) return false;
      return new Date(u.last_sign_in_at).getTime() >= trintaDiasAtras;
    }).length;

    return NextResponse.json({
      ok: true,
      resumo: {
        total: usuarios.length,
        organizadores,
        viajantes,
        ativosUltimos30Dias,
      },
      usuarios,
    });
  } catch (error) {
    console.error('Erro ao listar usuários administrativos:', error);
    const mensagem = String(error?.message || error || '');
    if (mensagem.includes('SUPABASE_SERVICE_ROLE_KEY')) {
      return NextResponse.json(
        { ok: false, erro: mensagem },
        { status: 500 }
      );
    }
    return NextResponse.json(
      { ok: false, erro: 'Não foi possível carregar os usuários.' },
      { status: 500 }
    );
  }
}
