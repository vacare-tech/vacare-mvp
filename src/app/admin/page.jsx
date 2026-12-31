'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import { supabase } from '@/lib/supabase';

function formatarData(data) {
  if (!data) return '-';
  const parte = String(data).split('T')[0];
  const partes = parte.split('-');
  if (partes.length !== 3) return data;
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

function formatarDataHora(data) {
  if (!data) return '-';
  const dataObj = new Date(data);
  if (Number.isNaN(dataObj.getTime())) return data;
  return dataObj.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatarMoeda(valor) {
  return Number(valor || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function badgeStatus(status) {
  const cores = {
    pendente: 'bg-amber-100 text-amber-700',
    aprovado: 'bg-emerald-100 text-emerald-700',
    rejeitado: 'bg-red-100 text-red-700',
    publicada: 'bg-emerald-100 text-emerald-700',
    rascunho: 'bg-gray-100 text-gray-600',
    em_analise: 'bg-amber-100 text-amber-800',
    ajustes_solicitados: 'bg-amber-100 text-amber-800',
    rejeitada: 'bg-red-100 text-red-700',
    encerrada: 'bg-gray-200 text-gray-700',
  };
  return cores[status] || 'bg-gray-100 text-gray-600';
}

function assuntoDaMensagem(mensagem, assuntoColuna) {
  if (assuntoColuna) return assuntoColuna;
  const correspondencia = String(mensagem || '').match(/^\[Assunto:\s*(.+?)\]\s*/);
  return correspondencia?.[1] || 'Sem assunto';
}

function mensagemSemAssunto(mensagem) {
  return String(mensagem || '').replace(/^\[Assunto:\s*.+?\]\s*/, '');
}

export default function AdminPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [acessoNegado, setAcessoNegado] = useState(false);
  const [erro, setErro] = useState('');
  const [aba, setAba] = useState('organizadores');
  const [organizadores, setOrganizadores] = useState([]);
  const [excursoes, setExcursoes] = useState([]);
  const [mensagens, setMensagens] = useState([]);
  const [filtroOrganizadores, setFiltroOrganizadores] = useState('todos');
  const [filtroExcursao, setFiltroExcursao] = useState('todas');
  const [rejeitandoId, setRejeitandoId] = useState(null);
  const [motivoRejeicao, setMotivoRejeicao] = useState('');
  const [modoFeedback, setModoFeedback] = useState('ajustes');
  const [chipsSelecionados, setChipsSelecionados] = useState([]);
  const [acaoEmCurso, setAcaoEmCurso] = useState(null);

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

        const { data: isAdmin, error: adminError } = await supabase.rpc('is_admin');
        if (adminError) throw adminError;
        if (!isAdmin) {
          setAcessoNegado(true);
          return;
        }

        const [orgRes, excRes, msgRes] = await Promise.all([
          supabase
            .from('organizadores')
            .select('*')
            .order('created_at', { ascending: false }),
          supabase
            .from('excursoes')
            .select('*')
            .order('created_at', { ascending: false }),
          supabase
            .from('mensagens_contato')
            .select('*')
            .order('created_at', { ascending: false }),
        ]);

        if (orgRes.error) throw orgRes.error;
        if (excRes.error) throw excRes.error;
        if (msgRes.error) throw msgRes.error;

        const listaOrganizadores = orgRes.data || [];
        setOrganizadores(listaOrganizadores);
        setExcursoes(excRes.data || []);
        setMensagens(msgRes.data || []);
        setFiltroOrganizadores(
          listaOrganizadores.some((item) => item.status === 'pendente')
            ? 'pendentes'
            : 'todos',
        );
      } catch (err) {
        console.error('Erro ao carregar painel administrativo:', err);
        setErro(err.message || 'Não foi possível carregar o painel administrativo.');
      } finally {
        setLoading(false);
      }
    }

    carregarPainel();
  }, [router]);

  const pendentes = organizadores.filter((item) => item.status === 'pendente').length;
  const verificadas = excursoes.filter((item) => item.verificada).length;
  const pendentesAnalise = excursoes.filter(
    (item) => item.status === 'em_analise' && item.visibilidade === 'publica'
  ).length;

  const organizadoresFiltrados = useMemo(() => {
    if (filtroOrganizadores === 'todos') return organizadores;
    const status = {
      pendentes: 'pendente',
      aprovados: 'aprovado',
      rejeitados: 'rejeitado',
    }[filtroOrganizadores];
    return organizadores.filter((item) => item.status === status);
  }, [organizadores, filtroOrganizadores]);

  const excursoesOrdenadas = useMemo(() => {
    const lista = [...excursoes].sort((a, b) => {
      const aPendente = a.status === 'em_analise' && a.visibilidade === 'publica';
      const bPendente = b.status === 'em_analise' && b.visibilidade === 'publica';
      return Number(bPendente) - Number(aPendente);
    });
    if (filtroExcursao === 'pendentes') {
      return lista.filter(
        (item) => item.status === 'em_analise' && item.visibilidade === 'publica'
      );
    }
    return lista;
  }, [excursoes, filtroExcursao]);

  async function alterarStatus(id, status) {
    setAcaoEmCurso(`${id}-${status}`);
    setErro('');
    const { error } = await supabase
      .from('organizadores')
      .update({ status })
      .eq('id', id);
    if (error) {
      console.error('Erro ao atualizar organizador:', error);
      setErro(error.message);
    } else {
      setOrganizadores((lista) =>
        lista.map((item) => (item.id === id ? { ...item, status } : item)),
      );
    }
    setAcaoEmCurso(null);
  }

    async function aprovarExcursao(id) {
      setAcaoEmCurso(`${id}-aprovar`);
      setErro('');
      const { error } = await supabase
        .from('excursoes')
        .update({
          status: 'publicada',
          verificada: true,
          motivo_rejeicao: null,
        })
        .eq('id', id);
      if (error) {
        console.error('Erro ao aprovar excursão:', error);
        setErro(error.message);
      } else {
        setExcursoes((lista) =>
          lista.map((item) =>
            item.id === id
              ? {
                  ...item,
                  status: 'publicada',
                  verificada: true,
                  motivo_rejeicao: null,
                }
              : item
          )
        );
      }
      setAcaoEmCurso(null);
    }

    async function confirmarFeedback(id) {
      const textoLivre = motivoRejeicao.trim();
      const outro = chipsSelecionados.includes('Outro motivo');
      if (outro && !textoLivre) {
        setErro('Explique o "Outro motivo" no campo complementar.');
        return;
      }
      if (chipsSelecionados.length === 0 && !textoLivre) {
        setErro('Escolha um motivo pronto ou explique no campo complementar.');
        return;
      }
      const motivo = [
        ...chipsSelecionados.filter((chip) => chip !== 'Outro motivo'),
        textoLivre,
      ].filter(Boolean).join(' — ');
      const statusNovo =
        modoFeedback === 'ajustes' ? 'ajustes_solicitados' : 'rejeitada';
      setAcaoEmCurso(`${id}-${statusNovo}`);
      setErro('');
      const { error } = await supabase
        .from('excursoes')
        .update({
          status: statusNovo,
          verificada: false,
          motivo_rejeicao: motivo,
        })
        .eq('id', id);
      if (error) {
        console.error('Erro ao rejeitar excursão:', error);
        setErro(error.message);
      } else {
        setExcursoes((lista) =>
          lista.map((item) =>
            item.id === id
              ? {
                  ...item,
                  status: statusNovo,
                  verificada: false,
                  motivo_rejeicao: motivo,
                }
              : item
          )
        );
        setRejeitandoId(null);
        setMotivoRejeicao('');
        setChipsSelecionados([]);
      }
      setAcaoEmCurso(null);
    }

    async function encerrarExcursao(id) {
      setAcaoEmCurso(`${id}-encerrar`);
      setErro('');
      const { error } = await supabase
        .from('excursoes')
        .update({ status: 'encerrada', verificada: false })
        .eq('id', id);
      if (error) {
        console.error('Erro ao encerrar excursão:', error);
        setErro(error.message);
      } else {
        setExcursoes((lista) =>
          lista.map((item) =>
            item.id === id
              ? { ...item, status: 'encerrada', verificada: false }
              : item
          )
        );
      }
      setAcaoEmCurso(null);
    }

    async function reativarExcursao(id) {
      setAcaoEmCurso(`${id}-reativar`);
      setErro('');
      const { error } = await supabase
        .from('excursoes')
        .update({ status: 'publicada', verificada: false })
        .eq('id', id);
      if (error) {
        console.error('Erro ao reativar excursão:', error);
        setErro(error.message);
      } else {
        setExcursoes((lista) =>
          lista.map((item) =>
            item.id === id
              ? { ...item, status: 'publicada', verificada: false }
              : item
          )
        );
      }
      setAcaoEmCurso(null);
    }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8F8F8] text-[#324855]">
        <Navbar />
        <div className="flex justify-center items-center py-24">
          <p className="text-sm font-semibold text-gray-500">Carregando painel...</p>
        </div>
      </div>
    );
  }

  if (acessoNegado) {
    return (
      <div className="min-h-screen bg-[#F8F8F8] text-[#324855]">
        <Navbar />
        <main className="max-w-md mx-auto px-4 py-24">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 text-center">
            <div className="w-14 h-14 mx-auto rounded-full bg-[#FFD0C7] text-[#E35336] flex items-center justify-center text-2xl font-extrabold">
              !
            </div>
            <h1 className="text-2xl font-extrabold mt-5">Acesso restrito</h1>
            <p className="text-sm text-gray-500 mt-2">
              Esta área é exclusiva para administradores da Vacare.
            </p>
            <Link
              href="/"
              className="inline-block mt-6 bg-[#E35336] hover:bg-[#c84126] text-white px-5 py-2.5 rounded-lg font-bold text-sm transition"
            >
              Voltar à home
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const abas = [
    ['organizadores', 'Organizadores', pendentes],
    ['excursoes', 'Excursões', excursoes.length],
    ['mensagens', 'Mensagens de contato', mensagens.length],
  ];

  return (
    <div className="min-h-screen bg-[#F8F8F8] text-[#324855] font-sans">
      <Navbar />
      <main className="max-w-6xl mx-auto px-4 py-10">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-extrabold text-[#324855]">
              Painel Administrativo
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              Gestão de organizadores, excursões e contatos.
            </p>
          </div>
          <span className="self-start sm:self-auto bg-[#FFD0C7] text-[#E35336] px-4 py-2 rounded-full text-xs font-extrabold uppercase tracking-wider">
            Admin Vacare
          </span>
        </div>

        {erro && (
          <div className="mb-6 bg-red-50 border border-red-100 text-red-700 px-4 py-3 rounded-xl text-sm">
            {erro}
          </div>
        )}

        <div className="grid sm:grid-cols-3 gap-4 mb-8">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
              Organizadores pendentes
            </p>
            <p className="text-3xl font-extrabold text-[#E35336] mt-2">{pendentes}</p>
            <p className="text-xs text-gray-500 mt-1">Aguardando análise</p>
          </div>
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
              Excursões cadastradas
            </p>
            <p className="text-3xl font-extrabold text-[#324855] mt-2">
              {excursoes.length}
            </p>
            <p className="text-xs text-gray-500 mt-1">{verificadas} verificadas</p>
          </div>
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
              Mensagens de contato
            </p>
            <p className="text-3xl font-extrabold text-[#324855] mt-2">
              {mensagens.length}
            </p>
            <p className="text-xs text-gray-500 mt-1">Recebidas pelo site</p>
          </div>
        </div>

        <div className="flex gap-2 overflow-x-auto border-b border-gray-200 mb-6">
          {abas.map(([valor, nome, contador]) => (
            <button
              key={valor}
              onClick={() => setAba(valor)}
              className={`px-4 py-3 text-sm font-bold border-b-2 whitespace-nowrap transition ${
                aba === valor
                  ? 'border-[#E35336] text-[#E35336]'
                  : 'border-transparent text-gray-500 hover:text-[#324855]'
              }`}
            >
              {nome}
              <span className="ml-2 bg-gray-100 px-2 py-0.5 rounded-full text-xs">
                {contador}
              </span>
            </button>
          ))}
        </div>

        {aba === 'organizadores' && (
          <section>
            <div className="flex flex-wrap gap-2 mb-5">
              {[
                ['pendentes', 'Pendentes'],
                ['aprovados', 'Aprovados'],
                ['rejeitados', 'Rejeitados'],
                ['todos', 'Todos'],
              ].map(([valor, nome]) => (
                <button
                  key={valor}
                  onClick={() => setFiltroOrganizadores(valor)}
                  className={`px-3 py-2 rounded-lg text-xs font-bold transition ${
                    filtroOrganizadores === valor
                      ? 'bg-[#E35336] text-white'
                      : 'bg-white border border-gray-200 text-gray-600 hover:border-[#E35336]'
                  }`}
                >
                  {nome}
                </button>
              ))}
            </div>
            <div className="space-y-4">
              {organizadoresFiltrados.map((item) => (
                <article
                  key={item.id}
                  className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5"
                >
                  <div className="flex flex-col md:flex-row md:justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-extrabold text-lg">{item.nome || 'Sem nome'}</h2>
                        <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${badgeStatus(item.status)}`}>
                          {item.status === 'ajustes_solicitados'
                            ? 'Ajustes solicitados'
                            : item.status === 'rejeitada'
                            ? 'Rejeitada definitivamente'
                            : item.status || 'sem status'}
                        </span>
                      </div>
                      <p className="text-sm text-gray-600 mt-1">{item.email}</p>
                      <div className="grid sm:grid-cols-2 gap-x-6 gap-y-1 text-sm text-gray-500 mt-3">
                        <p><strong className="text-[#324855]">Cidade:</strong> {item.cidade || '-'}</p>
                        <p><strong className="text-[#324855]">Telefone/WhatsApp:</strong> {item.whatsapp || '-'}</p>
                        <p><strong className="text-[#324855]">Enviado em:</strong> {formatarDataHora(item.created_at)}</p>
                        <p><strong className="text-[#324855]">Experiência:</strong> {item.experiencia || '-'}</p>
                      </div>
                      {!item.user_id && (
                        <p className="text-xs text-amber-700 bg-amber-50 inline-block px-2 py-1 rounded mt-3">
                          Cadastro legado sem vínculo de usuário
                        </p>
                      )}
                    </div>
                    <div className="flex md:flex-col gap-2 shrink-0">
                      <button
                        disabled={acaoEmCurso !== null || item.status === 'aprovado'}
                        onClick={() => alterarStatus(item.id, 'aprovado')}
                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold transition"
                      >
                        Aprovar
                      </button>
                      <button
                        disabled={acaoEmCurso !== null || item.status === 'rejeitado'}
                        onClick={() => alterarStatus(item.id, 'rejeitado')}
                        className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-xs font-bold transition"
                      >
                        Rejeitar
                      </button>
                    </div>
                  </div>
                </article>
              ))}
              {organizadoresFiltrados.length === 0 && (
                <p className="text-sm text-gray-500 bg-white rounded-2xl p-6 text-center">
                  Nenhum organizador encontrado neste filtro.
                </p>
              )}
            </div>
          </section>
        )}

        {aba === 'excursoes' && (
          <section className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setFiltroExcursao('pendentes')}
                className={`px-4 py-2 rounded-xl text-xs font-bold ${
                  filtroExcursao === 'pendentes'
                    ? 'bg-amber-500 text-white'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                Pendentes de análise ({pendentesAnalise})
              </button>
              <button
                type="button"
                onClick={() => setFiltroExcursao('todas')}
                className={`px-4 py-2 rounded-xl text-xs font-bold ${
                  filtroExcursao === 'todas'
                    ? 'bg-[#324855] text-white'
                    : 'bg-white text-gray-600 border border-gray-200'
                }`}
              >
                Todas ({excursoes.length})
              </button>
            </div>
            {excursoesOrdenadas.map((item) => (
              <article key={item.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                <div className="flex flex-col lg:flex-row lg:justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-extrabold text-lg">{item.titulo || 'Sem título'}</h2>
                      {item.verificada && (
                        <span className="bg-[#FFD0C7] text-[#E35336] px-2.5 py-1 rounded-full text-xs font-bold">
                          Verificada
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-600 mt-1">
                      Organizador: {item.organizador_nome || '-'}
                    </p>
                    <p className="text-sm font-bold text-[#324855] mt-3">
                      {item.origem || '-'} → {item.destino || '-'}
                    </p>
                    <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-500 mt-2">
                      <p><strong className="text-[#324855]">Datas:</strong> {formatarData(item.data_ida)} — {formatarData(item.data_volta)}</p>
                      <p><strong className="text-[#324855]">Preço:</strong> {formatarMoeda(item.preco)}</p>
                      <p><strong className="text-[#324855]">Criada em:</strong> {formatarDataHora(item.created_at)}</p>
                    </div>
                    <div className="flex flex-wrap gap-2 mt-3">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${badgeStatus(item.status)}`}>
                        {item.status || 'sem status'}
                      </span>
                      <span className="bg-gray-100 text-gray-600 px-2.5 py-1 rounded-full text-xs font-bold">
                        {item.visibilidade === 'link'
                          ? 'Só por link (não requer análise)'
                          : 'Vitrine Pública'}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2 self-start lg:self-auto">
                    {item.visibilidade === 'publica' &&
                      ['em_analise', 'ajustes_solicitados', 'publicada'].includes(item.status) && (
                        <>
                          {!item.verificada && (
                            <button
                              disabled={acaoEmCurso !== null}
                              onClick={() => aprovarExcursao(item.id)}
                              className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold disabled:opacity-40"
                            >
                              Aprovar e publicar
                            </button>
                          )}
                          <button
                            disabled={acaoEmCurso !== null}
                            onClick={() => {
                              setRejeitandoId(item.id);
                              setMotivoRejeicao('');
                              setChipsSelecionados([]);
                              setModoFeedback('ajustes');
                            }}
                            className="px-4 py-2 rounded-lg bg-amber-500 text-white text-xs font-bold disabled:opacity-40"
                          >
                            Pedir ajustes
                          </button>
                          <button
                            disabled={acaoEmCurso !== null}
                            onClick={() => {
                              setRejeitandoId(item.id);
                              setMotivoRejeicao('');
                              setChipsSelecionados([]);
                              setModoFeedback('rejeitar');
                            }}
                            className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-bold disabled:opacity-40"
                          >
                            Rejeitar definitivamente
                          </button>
                        </>
                      )}
                    {rejeitandoId === item.id && (
                      <div className={`rounded-lg p-3 border ${
                        modoFeedback === 'ajustes'
                          ? 'bg-amber-50 border-amber-200'
                          : 'bg-red-50 border-red-200'
                      }`}>
                        <p className="text-xs font-bold text-[#324855] mb-2">
                          {modoFeedback === 'ajustes'
                            ? 'Pedir ajustes permite correção e reenvio.'
                            : 'Rejeitar definitivamente bloqueia o reenvio.'}
                        </p>
                        <div className="flex flex-wrap gap-2 mb-3">
                          {[
                            'Hospedagem / hotel não localizado ou sem comprovação',
                            'Informações incompletas (roteiro, datas ou embarque)',
                            'Transporte / empresa de ônibus não identificada',
                            'Preço, sinal ou política de cancelamento inconsistente',
                            'Título, rota ou descrição fora do padrão da vitrine',
                            'Suspeita de fraude ou violação das regras da Vacare',
                            'Outro motivo',
                          ].map((chip) => (
                            <button
                              key={chip}
                              type="button"
                              onClick={() =>
                                setChipsSelecionados((lista) =>
                                  lista.includes(chip)
                                    ? lista.filter((x) => x !== chip)
                                    : [...lista, chip]
                                )
                              }
                              className={`text-[10px] font-bold px-2 py-1 rounded-full border ${
                                chipsSelecionados.includes(chip)
                                  ? 'bg-[#324855] text-white border-[#324855]'
                                  : 'bg-white text-gray-600 border-gray-300'
                              }`}
                            >
                              {chip}
                            </button>
                          ))}
                        </div>
                        <textarea
                          rows={3}
                          value={motivoRejeicao}
                          onChange={(e) => setMotivoRejeicao(e.target.value)}
                          placeholder="Campo complementar obrigatório se escolher “Outro motivo”"
                          className="w-full border border-red-200 rounded-lg px-3 py-2 text-xs"
                        />
                        <button
                          disabled={acaoEmCurso !== null}
                          onClick={() => confirmarFeedback(item.id)}
                          className={`mt-2 px-3 py-2 rounded-lg text-white text-xs font-bold disabled:opacity-40 ${
                            modoFeedback === 'ajustes' ? 'bg-amber-600' : 'bg-red-700'
                          }`}
                        >
                          {modoFeedback === 'ajustes'
                            ? 'Confirmar pedido de ajustes'
                            : 'Confirmar rejeição definitiva'}
                        </button>
                      </div>
                    )}
                    <Link
                      href={`/excursoes/${item.id}`}
                      target="_blank"
                      className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 text-xs font-bold text-center"
                    >
                      Ver página
                    </Link>
                    <Link
                      href={`/organizador/excursoes/${item.id}`}
                      className="px-4 py-2 rounded-lg bg-[#324855] text-white text-xs font-bold text-center"
                    >
                      Editar / Gerenciar
                    </Link>
                    <button
                      disabled={acaoEmCurso !== null}
                      onClick={() =>
                        item.status === 'encerrada'
                          ? reativarExcursao(item.id)
                          : encerrarExcursao(item.id)
                      }
                      className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 text-xs font-bold disabled:opacity-40"
                    >
                      {item.status === 'encerrada' ? 'Reativar' : 'Encerrar'}
                    </button>
                  </div>
                </div>
              </article>
            ))}
            {excursoesOrdenadas.length === 0 && (
              <p className="text-sm text-gray-500 bg-white rounded-2xl p-6 text-center">
                Nenhuma excursão cadastrada.
              </p>
            )}
          </section>
        )}

        {aba === 'mensagens' && (
          <section className="space-y-4">
            {mensagens.map((item) => (
              <article key={item.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                <div className="flex flex-col md:flex-row md:justify-between gap-4">
                  <div className="min-w-0">
                    <h2 className="font-extrabold text-lg">{item.nome || 'Sem nome'}</h2>
                    <p className="text-sm text-gray-600">{item.email}</p>
                    <p className="text-sm font-bold text-[#E35336] mt-3">
                      {assuntoDaMensagem(item.mensagem, item.assunto)}
                    </p>
                    <p className="text-sm text-gray-600 mt-2 whitespace-pre-wrap">
                      {mensagemSemAssunto(item.mensagem)}
                    </p>
                    <p className="text-xs text-gray-400 mt-3">
                      Recebida em {formatarDataHora(item.created_at)}
                    </p>
                  </div>
                  <a
                    href={`mailto:${item.email}?subject=${encodeURIComponent(
                      assuntoDaMensagem(item.mensagem, item.assunto),
                    )}`}
                    className="self-start px-4 py-2 rounded-lg bg-[#E35336] hover:bg-[#c84126] text-white text-xs font-bold transition whitespace-nowrap"
                  >
                    Responder por e-mail
                  </a>
                </div>
              </article>
            ))}
            {mensagens.length === 0 && (
              <p className="text-sm text-gray-500 bg-white rounded-2xl p-6 text-center">
                Nenhuma mensagem recebida.
              </p>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
