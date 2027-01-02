'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import { supabase } from '@/lib/supabase';
import { buscarEstadoCpf } from '@/lib/cpfUsuario';
import { formatarTelefone } from '@/lib/validacoesViajante';

function formatarMoeda(valor) {
  return Number(valor || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function formatarData(dataStr) {
  if (!dataStr) return '-';
  const partes = String(dataStr).split('T')[0].split('-');
  if (partes.length !== 3) return dataStr;
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

export default function PainelOrganizador() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [temCpf, setTemCpf] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [erro, setErro] = useState('');
  const [org, setOrg] = useState(null);
  const [excursoes, setExcursoes] = useState([]);
  const [custosPorExcursao, setCustosPorExcursao] = useState({});
  const [passageirosPorExcursao, setPassageirosPorExcursao] = useState({});
  const [filtroStatus, setFiltroStatus] = useState('todas');
  const [copiadoId, setCopiadoId] = useState(null);
  const [bio, setBio] = useState('');
  const [salvandoBio, setSalvandoBio] = useState(false);
  const [feedbackBio, setFeedbackBio] = useState('');

  useEffect(() => {
    async function carregarPainel() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session?.user) {
          router.push('/login');
          return;
        }
        const { data: adminData } = await supabase.rpc('is_admin');
        const admin = Boolean(adminData);
        setIsAdmin(admin);
        if (!admin) {
          const estadoCpf = await buscarEstadoCpf(
            supabase,
            session.user.id,
            session.user.user_metadata?.cpf
          );
          setTemCpf(estadoCpf.temCpf);
        }

        const { data: orgData, error: orgError } = await supabase
          .from('organizadores')
          .select('*')
          .eq('user_id', session.user.id)
          .maybeSingle();

        if (orgError) throw orgError;

        if (!orgData) {
          router.push('/organizador');
          return;
        }

        setOrg(orgData);
        setBio(orgData.bio || '');

        if (orgData.status !== 'aprovado') {
          return;
        }

        const { data: excursoesData, error: excError } = await supabase
          .from('excursoes')
          .select('*')
          .eq('organizador_id', orgData.id)
          .order('data_ida', { ascending: true });

        if (excError) throw excError;

        const listaExcursoes = excursoesData || [];
        setExcursoes(listaExcursoes);

        if (listaExcursoes.length > 0) {
          const ids = listaExcursoes.map((e) => e.id);

          const [custosRes, passageirosRes] = await Promise.all([
            supabase
              .from('excursao_custos')
              .select('id, excursao_id, tipo, valor')
              .in('excursao_id', ids),
            supabase
              .from('excursao_passageiros')
              .select('id, excursao_id, valor_pago, status_pagamento, status_aprovacao')
              .in('excursao_id', ids),
          ]);

          if (custosRes.error) throw custosRes.error;
          if (passageirosRes.error) throw passageirosRes.error;

          const mapaCustos = {};
          for (const item of custosRes.data || []) {
            if (!mapaCustos[item.excursao_id]) mapaCustos[item.excursao_id] = [];
            mapaCustos[item.excursao_id].push(item);
          }

          const mapaPassageiros = {};
          for (const item of passageirosRes.data || []) {
            if (!mapaPassageiros[item.excursao_id]) mapaPassageiros[item.excursao_id] = [];
            mapaPassageiros[item.excursao_id].push(item);
          }

          setCustosPorExcursao(mapaCustos);
          setPassageirosPorExcursao(mapaPassageiros);
        }
      } catch (err) {
        console.error('Erro ao carregar painel do organizador:', err);
        setErro('Não foi possível carregar os dados do painel. Tente recarregar a página.');
      } finally {
        setLoading(false);
      }
    }

    carregarPainel();
  }, [router]);

  async function copiarLink(excursaoId) {
    try {
      const url = `${window.location.origin}/excursoes/${excursaoId}`;
      await navigator.clipboard.writeText(url);
      setCopiadoId(excursaoId);
      setTimeout(() => setCopiadoId(null), 2000);
    } catch (err) {
      console.error('Erro ao copiar link:', err);
    }
  }

  async function salvarBio() {
    setFeedbackBio('');
    setSalvandoBio(true);
    try {
      const {data:{session}}=await supabase.auth.getSession();
      const response=await fetch('/api/organizador/perfil',{
        method:'PATCH',
        headers:{'Content-Type':'application/json',Authorization:`Bearer ${session?.access_token||''}`},
        body:JSON.stringify({bio}),
      });
      const data=await response.json();
      if(!response.ok||!data.ok) throw new Error(data.erro||'Não foi possível salvar.');
      setFeedbackBio('Bio salva com sucesso!');
      setOrg((o)=>({...o,bio:data.bio}));
    } catch(error) {
      setFeedbackBio(error.message||'Não foi possível salvar.');
    } finally {
      setSalvandoBio(false);
    }
  }

  async function reenviarAjustes(id) {
      const { error } = await supabase
        .from('excursoes')
        .update({
          status: 'em_analise',
          motivo_rejeicao: null,
          verificada: false,
        })
        .eq('id', id);
      if (error) {
        console.error('Erro ao reenviar ajustes:', error);
        setErro('Não foi possível reenviar a excursão.');
        return;
      }
      setExcursoes((lista) =>
        lista.map((item) =>
          item.id === id
            ? { ...item, status: 'em_analise', motivo_rejeicao: null, verificada: false }
            : item
        )
      );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8F8F8] font-sans text-[#324855]">
        <Navbar />
        <div className="flex justify-center items-center py-24">
          <p className="text-sm font-semibold text-gray-500">Carregando painel...</p>
        </div>
      </div>
    );
  }

  if (org?.status === 'pendente') {
    return (
      <div className="min-h-screen bg-[#F8F8F8] font-sans text-[#324855]">
        <Navbar />
        <main className="max-w-lg mx-auto px-4 py-16">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 text-center">
            <span className="inline-block bg-amber-100 text-amber-800 text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full mb-4">
              Pendente de aprovação
            </span>
            <h1 className="text-2xl font-extrabold text-[#324855] mb-3">
              Seu cadastro de organizador está em análise
            </h1>
            <p className="text-sm text-gray-600 leading-relaxed mb-6">
              Sua conta já está ativa! Nossa equipe está verificando seus dados de organizador.
              Assim que aprovado, você poderá criar e publicar suas excursões por aqui.
            </p>
            <div className="bg-[#F8F8F8] rounded-xl p-4 text-left text-sm space-y-1 mb-6 border border-gray-100">
              <p>
                <span className="text-gray-500">Nome:</span>{' '}
                <strong className="text-[#324855]">{org.nome}</strong>
              </p>
              {org.cidade && (
                <p>
                  <span className="text-gray-500">Cidade:</span>{' '}
                  <strong className="text-[#324855]">{org.cidade}</strong>
                </p>
              )}
              {org.email && (
                <p>
                  <span className="text-gray-500">E-mail:</span>{' '}
                  <strong className="text-[#324855]">{org.email}</strong>
                </p>
              )}
              {org.whatsapp && (
                <p>
                  <span className="text-gray-500">WhatsApp:</span>{' '}
                  <strong className="text-[#324855]">{formatarTelefone(org.whatsapp)}</strong>
                </p>
              )}
              {org.experiencia && (
                <p>
                  <span className="text-gray-500">Experiência:</span>{' '}
                  <strong className="text-[#324855]">{org.experiencia}</strong>
                </p>
              )}
            </div>
            <button
              type="button"
              disabled
              className="inline-block bg-gray-200 text-gray-500 text-sm font-bold px-6 py-3 rounded-xl cursor-not-allowed"
            >
              + Nova excursão — aguardando aprovação
            </button>
          </div>
        </main>
      </div>
    );
  }

  if (org?.status === 'rejeitado') {
    return (
      <div className="min-h-screen bg-[#F8F8F8] font-sans text-[#324855]">
        <Navbar />
        <main className="max-w-lg mx-auto px-4 py-16">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 text-center">
            <span className="inline-block bg-red-100 text-red-700 text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full mb-4">
              Solicitação não aprovada
            </span>
            <h1 className="text-2xl font-extrabold text-[#324855] mb-3">
              Não foi possível aprovar seu cadastro
            </h1>
            <p className="text-sm text-gray-600 leading-relaxed mb-6">
              {org.motivo_rejeicao || 'Se quiser entender o motivo ou enviar informações adicionais sobre suas excursões, fale com a equipe da Vacare.'}
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link
                href="/contato"
                className="bg-[#E35336] hover:bg-[#c84126] text-white text-sm font-bold px-6 py-3 rounded-xl transition"
              >
                Corrigir dados com a equipe
              </Link>
              <button
                type="button"
                onClick={async () => {
                  const { error } = await supabase
                    .from('organizadores')
                    .update({ status:'pendente' })
                    .eq('id', org.id);
                  if (error) {
                    console.error('Erro ao reenviar solicitação:', error);
                    setErro('Não foi possível reenviar a solicitação.');
                    return;
                  }
                  setOrg((prev) => ({ ...prev, status:'pendente', motivo_rejeicao:null }));
                }}
                className="border border-[#324855] hover:bg-[#324855] hover:text-white text-[#324855] text-sm font-bold px-6 py-3 rounded-xl transition"
              >
                Reenviar solicitação
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // Métricas gerais do organizador
  const excursoesPublicadas = excursoes.filter((e) => e.status === 'publicada').length;
  const todosPassageirosAtivos = Object.values(passageirosPorExcursao)
    .flat()
    .filter(
      (p) =>
        p.status_pagamento !== 'cancelado' &&
        p.status_aprovacao === 'aprovado'
    );
  const totalPassageirosAtivos = todosPassageirosAtivos.length;
  const receitaRecebida = todosPassageirosAtivos.reduce(
    (acc, p) => acc + Number(p.valor_pago || 0),
    0
  );

  const excursoesFiltradas = excursoes.filter((e) => {
    if (filtroStatus === 'todas') return true;
    return e.status === filtroStatus;
  });

  const abas = [
    { id: 'todas', label: 'Todas', count: excursoes.length },
    {
      id: 'publicada',
      label: 'Publicadas',
      count: excursoes.filter((e) => e.status === 'publicada').length,
    },
    {
      id: 'em_analise',
      label: 'Em análise',
      count: excursoes.filter((e) => e.status === 'em_analise').length,
    },
    {
      id: 'rejeitada',
      label: 'Rejeitadas',
      count: excursoes.filter((e) => e.status === 'rejeitada').length,
    },
    {
      id: 'rascunho',
      label: 'Rascunhos',
      count: excursoes.filter((e) => e.status === 'rascunho').length,
    },
    {
      id: 'encerrada',
      label: 'Encerradas',
      count: excursoes.filter((e) => e.status === 'encerrada').length,
    },
  ];

  const badgeStatus = {
    publicada: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    rascunho: 'bg-amber-50 text-amber-700 border-amber-200',
    em_analise: 'bg-amber-50 text-amber-800 border-amber-200',
    ajustes_solicitados: 'bg-amber-100 text-amber-900 border-amber-300',
    rejeitada: 'bg-red-50 text-red-700 border-red-200',
    encerrada: 'bg-gray-100 text-gray-600 border-gray-200',
  };

  const labelStatus = {
    publicada: 'Publicada',
    rascunho: 'Rascunho',
    em_analise: 'Em análise',
    ajustes_solicitados: 'Ajustes solicitados',
    rejeitada: 'Rejeitada',
    encerrada: 'Encerrada',
  };

  return (
    <div className="min-h-screen bg-[#F8F8F8] font-sans text-[#324855]">
      <Navbar />

      <main className="max-w-6xl mx-auto px-4 py-10">
        {/* Cabeçalho */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
          <div>
            <div className="flex flex-wrap items-center gap-2.5 mb-1">
              <span className="bg-[#FFD0C7]/70 text-[#E35336] text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full">
                Organizador aprovado
              </span>
            </div>
            <h1 className="text-3xl font-extrabold text-[#324855]">
              Olá, {org?.nome?.split(' ')[0] || 'Organizador'}
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              Gerencie suas excursões, custos, Magic Number e passageiros em um só lugar.
            </p>
          </div>

          <div className="flex flex-col items-start sm:items-end gap-3">
            <Link
              href="/minha-conta"
              className="text-xs font-bold text-[#324855] underline"
            >
              Gerenciar foto em Minha Conta
            </Link>
            {org?.id && (
              <Link href={`/organizadores/${org.id}`} className="text-xs font-bold text-[#E35336] underline">
                Ver minha página pública
              </Link>
            )}
            <Link
              href={!isAdmin && !temCpf ? '/minha-conta#cpf' : '/organizador/excursoes/nova'}
              className="inline-flex items-center justify-center bg-[#E35336] hover:bg-[#c84126] text-white font-bold text-sm px-6 py-3.5 rounded-xl shadow-sm transition cursor-pointer"
            >
              {!isAdmin && !temCpf ? 'Completar CPF para criar excursão' : '+ Nova excursão'}
            </Link>
          </div>
        </div>

        {erro && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-700 text-sm font-medium rounded-xl p-4">
            {erro}
          </div>
        )}

        {!isAdmin && !temCpf && (
          <div className="mb-6 bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900">
            Complete seu cadastro informando o CPF antes de criar ou gerenciar excursões.
            <Link href="/minha-conta#cpf" className="font-bold underline ml-2">Completar cadastro</Link>
          </div>
        )}

        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 mb-8">
          <h2 className="text-lg font-extrabold text-[#324855]">Minha Bio pública</h2>
          <p className="text-xs text-gray-500 mt-1">Conte aos viajantes sua experiência e estilo de organização.</p>
          <textarea
            value={bio}
            onChange={(e)=>setBio(e.target.value.slice(0,400))}
            maxLength={400}
            className="w-full border border-slate-300 rounded-xl px-3.5 py-3 text-sm mt-4 min-h-28 focus:border-[#E35336] focus:ring-2 focus:ring-[#FFD0C7] outline-none"
            placeholder="Escreva uma bio pública..."
          />
          <div className="flex items-center justify-between gap-3 mt-3">
            <span className="text-xs text-gray-500">{bio.length}/400 caracteres</span>
            <button type="button" onClick={salvarBio} disabled={salvandoBio} className="bg-[#E35336] hover:bg-[#c94429] disabled:opacity-50 text-white text-sm font-bold px-5 py-2.5 rounded-xl">
              {salvandoBio?'Salvando...':'Salvar bio'}
            </button>
          </div>
          {feedbackBio&&<p className="text-xs font-bold text-[#324855] mt-3">{feedbackBio}</p>}
        </section>

        {/* 3 Cards de Resumo */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
              Excursões publicadas
            </p>
            <p className="text-3xl font-extrabold text-[#324855] mt-2">
              {excursoesPublicadas}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
              Passageiros ativos
            </p>
            <p className="text-3xl font-extrabold text-[#324855] mt-2">
              {totalPassageirosAtivos}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
              Receita recebida
            </p>
            <p className="text-3xl font-extrabold text-[#E35336] mt-2">
              {formatarMoeda(receitaRecebida)}
            </p>
          </div>
        </section>

        {/* Abas de filtro */}
        <div className="flex flex-wrap items-center gap-2 mb-6">
          {abas.map((aba) => {
            const ativa = filtroStatus === aba.id;
            return (
              <button
                key={aba.id}
                type="button"
                onClick={() => setFiltroStatus(aba.id)}
                className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
                  ativa
                    ? 'bg-[#324855] text-white shadow-sm'
                    : 'bg-white text-gray-600 border border-gray-200 hover:border-[#324855]/40'
                }`}
              >
                {aba.label} ({aba.count})
              </button>
            );
          })}
        </div>

        {/* Lista de Excursões ou Estado Vazio */}
        {excursoes.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-12 text-center">
            <h2 className="text-xl font-extrabold text-[#324855] mb-2">
              Você ainda não cadastrou nenhuma excursão
            </h2>
            <p className="text-sm text-gray-500 max-w-md mx-auto mb-6">
              Crie sua primeira viagem para calcular o Magic Number, controlar custos e
              organizar a lista de passageiros sem depender de planilhas.
            </p>
            <Link
              href={!isAdmin && !temCpf ? '/minha-conta#cpf' : '/organizador/excursoes/nova'}
              className="inline-block bg-[#E35336] hover:bg-[#c84126] text-white font-bold text-sm px-6 py-3.5 rounded-xl shadow-sm transition"
            >
              {!isAdmin && !temCpf ? 'Completar CPF para criar excursão' : '+ Criar primeira excursão'}
            </Link>
          </div>
        ) : excursoesFiltradas.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-10 text-center">
            <p className="text-sm font-semibold text-gray-500">
              Nenhuma excursão encontrada neste filtro.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {excursoesFiltradas.map((exc) => {
              const custos = custosPorExcursao[exc.id] || [];
              // Só aprovados contam para ocupação e Magic Number do painel.
              const passageirosAtivos = (passageirosPorExcursao[exc.id] || []).filter(
                (p) =>
                  p.status_pagamento !== 'cancelado' &&
                  p.status_aprovacao === 'aprovado'
              );
              const solicitacoesPendentes = (passageirosPorExcursao[exc.id] || []).filter(
                (p) =>
                  p.status_pagamento !== 'cancelado' &&
                  p.status_aprovacao === 'pendente'
              );
              const ativos = passageirosAtivos.length;
              const pagantesConfirmados = passageirosAtivos.filter(
                (p) =>
                  p.status_pagamento === 'sinal' ||
                  p.status_pagamento === 'quitado' ||
                  Number(p.valor_pago || 0) > 0
              ).length;
              const vagasTotais = Number(exc.vagas_totais || exc.vagas_disponiveis || 40);
              const pctOcupacao = Math.min(100, Math.round((ativos / vagasTotais) * 100));

              const custoFixo = custos
                .filter((c) => c.tipo === 'fixo')
                .reduce((acc, c) => acc + Number(c.valor || 0), 0);
              const custoVar = custos
                .filter((c) => c.tipo === 'variavel')
                .reduce((acc, c) => acc + Number(c.valor || 0), 0);
              const preco = Number(exc.preco || 0);
              const margem = preco - custoVar;

              const temCustos = custos.length > 0;
              const magicNumber =
                temCustos && margem > 0
                  ? custoFixo === 0
                    ? 0
                    : Math.ceil(custoFixo / margem)
                  : null;
              const viagemPaga =
                magicNumber !== null && pagantesConfirmados >= magicNumber;
              const pctMagic =
                magicNumber !== null && vagasTotais > 0
                  ? Math.min(100, Math.round((magicNumber / vagasTotais) * 100))
                  : null;

              return (
                <article
                  key={exc.id}
                  className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 flex flex-col justify-between gap-5"
                >
                  <div>
                    {/* Badges de status e visibilidade */}
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                            badgeStatus[exc.status] || badgeStatus.publicada
                          }`}
                        >
                          {labelStatus[exc.status] || exc.status}
                        </span>
                        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#F8F8F8] text-[#324855] border border-gray-200">
                          {exc.visibilidade === 'link' ? 'Só por link' : 'Pública'}
                        </span>
                        {solicitacoesPendentes.length > 0 && (
                          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                            {solicitacoesPendentes.length} solicitação(ões) pendente(s)
                          </span>
                        )}
                      </div>
                      <span className="text-lg font-extrabold text-[#E35336]">
                        {formatarMoeda(preco)}
                      </span>
                    </div>

                    {/* Título e rota */}
                    <h2 className="text-xl font-extrabold text-[#324855] leading-snug">
                      {exc.titulo}
                    </h2>
                    {exc.status === 'ajustes_solicitados' && (
                      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mt-3">
                        <p className="text-xs font-extrabold text-amber-900">
                          Ajustes solicitados pela Vacare
                        </p>
                        <p className="text-xs text-amber-800 mt-1">
                          {exc.motivo_rejeicao || 'A equipe solicitou ajustes.'}
                        </p>
                        <button
                          type="button"
                          onClick={() => reenviarAjustes(exc.id)}
                          className="mt-3 bg-amber-600 text-white text-[11px] font-bold px-3 py-2 rounded-lg"
                        >
                          Corrigir e reenviar para análise
                        </button>
                      </div>
                    )}
                    {exc.status === 'rejeitada' && (
                      <div className="bg-red-50 border border-red-200 rounded-xl p-3 mt-3">
                        <p className="text-xs font-extrabold text-red-800">
                          Excursão rejeitada definitivamente
                        </p>
                        <p className="text-xs text-red-700 mt-1">
                          {exc.motivo_rejeicao || 'A equipe rejeitou esta excursão.'}
                        </p>
                        <p className="text-[11px] text-red-700 mt-2">
                          Esta excursão não pode ser reenviada pelo organizador.
                        </p>
                      </div>
                    )}
                    <p className="text-sm text-gray-600 mt-1">
                      {exc.origem} <span className="text-[#E35336] font-bold">→</span>{' '}
                      <strong className="text-[#324855]">{exc.destino}</strong>
                    </p>
                    <p className="text-xs font-medium text-gray-500 mt-1.5">
                      {formatarData(exc.data_ida)} até {formatarData(exc.data_volta)}
                    </p>
                    {exc.status === 'rejeitada' && (
                      <p className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded-lg p-2 mt-3">
                        Motivo: {exc.motivo_rejeicao || 'Não informado.'}
                      </p>
                    )}

                    {/* Ocupação e Termômetro do Magic Number */}
                    <div className="mt-5 p-4 rounded-xl bg-[#F8F8F8] border border-gray-100">
                      <div className="flex items-center justify-between text-xs font-bold mb-2">
                        <span className="text-[#324855]">
                          Reservas: {ativos} / {vagasTotais} vagas
                        </span>
                        <span className="text-gray-500">{pctOcupacao}%</span>
                      </div>

                      <div className="relative w-full h-2.5 bg-gray-200 rounded-full overflow-visible">
                        <div
                          className={`h-full rounded-full transition-all ${
                            !temCustos
                              ? 'bg-[#324855]'
                              : margem <= 0
                              ? 'bg-red-500'
                              : viagemPaga
                              ? 'bg-emerald-500'
                              : 'bg-amber-400'
                          }`}
                          style={{ width: `${pctOcupacao}%` }}
                        />
                        {pctMagic !== null && magicNumber <= vagasTotais && magicNumber > 0 && (
                          <div
                            title={`Magic Number: ${magicNumber} passageiros`}
                            className="absolute -top-1 w-0.5 h-4 bg-[#324855]"
                            style={{ left: `${pctMagic}%` }}
                          />
                        )}
                      </div>

                      <div className="mt-2.5 text-xs font-semibold">
                        <p className="text-gray-500 mb-1">
                          Pagantes confirmados: {pagantesConfirmados}
                        </p>
                        {!temCustos ? (
                          <p className="text-gray-500">
                            Adicione custos no painel da viagem para calcular o Magic Number.
                          </p>
                        ) : margem <= 0 ? (
                          <p className="text-red-600">
                            Preço menor ou igual ao custo variável ({formatarMoeda(custoVar)}).
                          </p>
                        ) : viagemPaga ? (
                          <p className="text-emerald-700">
                            Viagem paga! Entrou no lucro (Magic Number: {magicNumber}).
                          </p>
                        ) : magicNumber > vagasTotais ? (
                          <p className="text-red-600">
                            Atenção: precisa de {magicNumber} pagantes para empatar, mas só há{' '}
                            {vagasTotais} vagas.
                          </p>
                        ) : (
                          <p className="text-amber-700">
                            Faltam {Math.max(0, magicNumber - pagantesConfirmados)}{' '}
                            {magicNumber - pagantesConfirmados === 1
                              ? 'pagante confirmado'
                              : 'pagantes confirmados'} para a viagem se pagar
                            (Magic Number: {magicNumber}).
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Ações do card */}
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Link
                      href={!isAdmin && !temCpf ? '/minha-conta#cpf' : `/organizador/excursoes/${exc.id}`}
                      className="flex-1 text-center bg-[#324855] hover:bg-[#E35336] text-white text-xs font-bold py-3 px-4 rounded-xl transition"
                    >
                      {!isAdmin && !temCpf ? 'Completar CPF para gerenciar' : 'Gerenciar excursão'}
                    </Link>
                    <button
                      type="button"
                      onClick={() => copiarLink(exc.id)}
                      className="border border-gray-200 hover:border-[#324855] text-[#324855] text-xs font-bold py-3 px-4 rounded-xl transition cursor-pointer"
                    >
                      {copiadoId === exc.id ? 'Copiado!' : 'Copiar link'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}