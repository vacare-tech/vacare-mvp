'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import { supabase } from '@/lib/supabase';
import { buscarEstadoCpf } from '@/lib/cpfUsuario';
import { obterStatusReserva } from '@/lib/statusReserva';
import {
  extrairNomeRealUsuario,
  formatarTelefoneBR,
  limparDigitos,
  nomeCompletoValido,
  normalizarDocumento,
  telefoneValido,
  validarCPF,
} from '@/lib/validacoesViajante';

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

function hojeIso() {
  const hoje = new Date();
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(
    hoje.getDate()
  ).padStart(2, '0')}`;
}

function passageiroVazio() {
  return {
    nome_completo: '',
    documento: '',
    whatsapp: '',
    ponto_embarque: '',
    contato_emergencia_nome: '',
    contato_emergencia_telefone: '',
    salvar: false,
    origem_selecao: '',
    nacionalidade: '',
    tipo_documento: '',
  };
}

export default function PublicaExcursaoDetalhes() {
  const params = useParams();
  const router = useRouter();
  const excursaoId = Array.isArray(params?.id) ? params.id[0] : params?.id;

  const [loading, setLoading] = useState(true);
  const [sessao, setSessao] = useState(null);
  const [nomeConta, setNomeConta] = useState('');
  const [excursao, setExcursao] = useState(null);
  const [organizadorNome, setOrganizadorNome] = useState('');
  const [reservasAtivas, setReservasAtivas] = useState([]);
  const [salvos, setSalvos] = useState([]);
  const [esperaEntrada, setEsperaEntrada] = useState(null);
  const [naoEncontrada, setNaoEncontrada] = useState(false);
  const [indisponivelStatus, setIndisponivelStatus] = useState(false);

  const [quantidade, setQuantidade] = useState(1);
  const [passageiros, setPassageiros] = useState([passageiroVazio()]);
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [reservando, setReservando] = useState(false);
  const [erroReserva, setErroReserva] = useState('');
  const [sucessoReserva, setSucessoReserva] = useState(false);
  const [temCpf, setTemCpf] = useState(true);

  const [esperaNome, setEsperaNome] = useState('');
  const [esperaWhatsapp, setEsperaWhatsapp] = useState('');
  const [esperaDocumento, setEsperaDocumento] = useState('');
  const [esperaObservacoes, setEsperaObservacoes] = useState('');
  const [salvandoEspera, setSalvandoEspera] = useState(false);
  const [erroEspera, setErroEspera] = useState('');
  const [sucessoEspera, setSucessoEspera] = useState(false);

  async function carregarReservasAtivas(userId) {
    const { data, error } = await supabase
      .from('excursao_passageiros')
      .select('*')
      .eq('excursao_id', excursaoId)
      .eq('user_id', userId)
      .order('created_at', { ascending: true });
    if (error) throw error;
    setReservasAtivas(data || []);
  }

  useEffect(() => {
    if (!excursaoId) return;

    async function carregar() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        setSessao(session);

        const { data: exc, error: excError } = await supabase
          .from('excursoes')
          .select('*')
          .eq('id', excursaoId)
          .maybeSingle();
        if (excError || !exc || !['publica', 'link'].includes(exc.visibilidade)) {
          setNaoEncontrada(true);
          return;
        }
        if (exc.status !== 'publicada') {
          setExcursao(exc);
          if (exc.organizador_id) {
            const { data: org } = await supabase
              .from('organizadores')
              .select('nome')
              .eq('id', exc.organizador_id)
              .maybeSingle();
            setOrganizadorNome(org?.nome || 'Organizador Vacare');
          }
          setIndisponivelStatus(true);
          return;
        }
        setExcursao(exc);

        if (session?.user) {
          const estadoCpf = await buscarEstadoCpf(
            supabase,
            session.user.id,
            session.user.user_metadata?.cpf
          );
          setTemCpf(estadoCpf.temCpf);
          let nome = extrairNomeRealUsuario(session.user);
          const { data: perfil } = await supabase
            .from('perfis')
            .select('nome')
            .eq('id', session.user.id)
            .maybeSingle();
          if (perfil?.nome) nome = perfil.nome;
          setNomeConta(nome);
          setEsperaNome(nome);

          const [salvosRes, esperaRes] = await Promise.all([
            supabase
              .from('viajante_passageiros_salvos')
              .select('*')
              .eq('user_id', session.user.id)
              .order('created_at', { ascending: true }),
            supabase
              .from('excursao_lista_espera')
              .select('*')
              .eq('excursao_id', excursaoId)
              .eq('user_id', session.user.id)
              .neq('status', 'desistiu')
              .maybeSingle(),
          ]);
          if (salvosRes.error) throw salvosRes.error;
          if (esperaRes.error) throw esperaRes.error;
          setSalvos(salvosRes.data || []);
          setEsperaEntrada(esperaRes.data || null);
          await carregarReservasAtivas(session.user.id);
        }
      } catch (err) {
        console.error('Erro ao carregar excursão:', err);
        setNaoEncontrada(true);
      } finally {
        setLoading(false);
      }
    }
    carregar();
  }, [excursaoId]);

  function atualizarQuantidade(novaQuantidade) {
    const qtd = Number(novaQuantidade);
    setQuantidade(qtd);
    setPassageiros((prev) => {
      const lista = Array.from({ length: qtd }, (_, i) => prev[i] || passageiroVazio());
      return lista;
    });
  }

  function atualizarPassageiro(index, campo, valor) {
    setPassageiros((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [campo]: valor } : item))
    );
  }

  function selecionarRapido(index, valor) {
    if (!valor) {
      setPassageiros((prev) =>
        prev.map((item, i) =>
          i === index ? { ...passageiroVazio(), origem_selecao: '' } : item
        )
      );
      return;
    }
    if (valor === 'eu') {
      setPassageiros((prev) =>
        prev.map((item, i) =>
          i === index
            ? {
                ...passageiroVazio(),
                nome_completo: nomeConta,
                origem_selecao: 'eu',
              }
            : item
        )
      );
      return;
    }
    const salvo = salvos.find((item) => item.id === valor);
    if (!salvo) return;
    setPassageiros((prev) =>
      prev.map((item, i) =>
        i === index
          ? {
              ...passageiroVazio(),
              nome_completo: salvo.nome_completo,
              documento: salvo.documento,
              whatsapp: formatarTelefoneBR(salvo.whatsapp),
              contato_emergencia_nome: salvo.contato_emergencia_nome,
              contato_emergencia_telefone: formatarTelefoneBR(
                salvo.contato_emergencia_telefone
              ),
              origem_selecao: valor,
              nacionalidade: salvo.nacionalidade || 'brasileiro',
              tipo_documento: salvo.tipo_documento || 'cpf',
            }
          : item
      )
    );
  }

  async function handleReservar(e) {
    e.preventDefault();
    setErroReserva('');
    setSucessoReserva(false);

    if (!sessao?.user) {
      router.push('/login');
      return;
    }

    for (const p of passageiros) {
      if (!nomeCompletoValido(p.nome_completo)) {
        setErroReserva('Cada passageiro precisa de nome completo com pelo menos duas palavras.');
        return;
      }
      if (!p.documento.trim()) {
        setErroReserva('Documento é obrigatório para todos os passageiros.');
        return;
      }
      if (!telefoneValido(p.whatsapp)) {
        setErroReserva('WhatsApp deve ter 10 ou 11 dígitos.');
        return;
      }
      if (!p.ponto_embarque.trim()) {
        setErroReserva('Ponto de embarque é obrigatório para todos os passageiros.');
        return;
      }
      if (!p.contato_emergencia_nome.trim()) {
        setErroReserva('Contato de emergência é obrigatório para todos os passageiros.');
        return;
      }
      if (!telefoneValido(p.contato_emergencia_telefone)) {
        setErroReserva('Telefone de emergência deve ter 10 ou 11 dígitos.');
        return;
      }
    }

    setReservando(true);
    try {
      const payload = passageiros.map((p) => ({
        nome_completo: p.nome_completo.trim(),
        documento: p.documento.trim(),
        whatsapp: limparDigitos(p.whatsapp),
        ponto_embarque: p.ponto_embarque.trim(),
        contato_emergencia_nome: p.contato_emergencia_nome.trim(),
        contato_emergencia_telefone: limparDigitos(p.contato_emergencia_telefone),
      }));
      const response = await fetch('/api/reservas/criar', {
        method:'POST',
        headers:{
          'Content-Type':'application/json',
          Authorization:`Bearer ${sessao.access_token}`,
        },
        body:JSON.stringify({
          p_excursao_id:excursao.id,
          p_passageiros:payload,
        }),
      });
      const json = await response.json();
      if (!response.ok) {
        if (response.status === 409) {
          setErroReserva('Já existe uma reserva ativa para este documento nesta excursão.');
          return;
        }
        const motivo = json?.motivo;
        setErroReserva(
          motivo === 'vagas_insuficientes'
            ? 'Não há vagas suficientes para esta reserva.'
            : motivo === 'cpf_pendente'
            ? 'Complete seu cadastro informando o CPF antes de reservar.'
            : motivo === 'documento_duplicado'
            ? 'Já existe uma reserva ativa para este documento nesta excursão.'
            : 'Não foi possível reservar. Revise os dados.'
        );
        return;
      }
      const data = json.data;
      if (!data?.ok) throw new Error('Resposta inválida da reserva.');

      const novosSalvos = passageiros.filter((p) => p.salvar);
      if (novosSalvos.length > 0) {
        await supabase.from('viajante_passageiros_salvos').insert(
          novosSalvos.map((p) => {
            const cpfNormalizado = normalizarDocumento(p.documento, 'cpf');
            const tipoDocumento =
              p.tipo_documento ||
              (cpfNormalizado.length === 11 && validarCPF(cpfNormalizado)
                ? 'cpf'
                : 'passaporte');
            return {
              user_id: sessao.user.id,
              nome_completo: p.nome_completo.trim(),
              documento: p.documento.trim(),
              whatsapp: limparDigitos(p.whatsapp),
              contato_emergencia_nome: p.contato_emergencia_nome.trim(),
              contato_emergencia_telefone: limparDigitos(p.contato_emergencia_telefone),
              eh_titular: false,
              nacionalidade: tipoDocumento === 'cpf' ? 'brasileiro' : 'estrangeiro',
              tipo_documento: tipoDocumento,
            };
          })
        );
      }

      setSucessoReserva(true);
      setMostrarFormulario(false);
      await carregarReservasAtivas(sessao.user.id);
      const { data: excAtualizada } = await supabase
        .from('excursoes')
        .select('*')
        .eq('id', excursao.id)
        .single();
      if (excAtualizada) setExcursao(excAtualizada);
    } catch (err) {
      console.error('Erro ao reservar vagas:', err);
      setErroReserva('Ocorreu um erro ao reservar. Tente novamente.');
    } finally {
      setReservando(false);
    }
  }

  async function handleCancelarReserva(passageiroId) {
    const passouCorte =
      excursao.data_corte && excursao.data_corte < hojeIso();
    const mensagem = passouCorte
      ? 'Cancelar esta vaga? A data de corte já passou e o sinal pode não ser reembolsável.'
      : 'Cancelar esta vaga? Ela será liberada para outra pessoa.';
    if (!window.confirm(mensagem)) return;
    const { data, error } = await supabase.rpc('cancelar_minha_reserva', {
      p_passageiro_id: passageiroId,
    });
    if (error || !data?.ok) {
      console.error('Erro ao cancelar reserva:', error || data);
      return;
    }
    await carregarReservasAtivas(sessao.user.id);
    setExcursao((prev) =>
      prev ? { ...prev, vagas_disponiveis: data.vagas_disponiveis } : prev
    );
  }

  async function handleContatoOrganizador() {
    const { data, error } = await supabase.rpc(
      'obter_contato_organizador_reserva',
      { p_excursao_id: excursao.id }
    );
    if (!error && data?.ok && data.whatsapp) {
      const fone = limparDigitos(data.whatsapp);
      window.open(
        `https://wa.me/${fone.startsWith('55') ? fone : `55${fone}`}?text=${encodeURIComponent(
          `Oi ${data.nome || 'organizador'}! Tenho uma reserva na excursão "${excursao.titulo}".`
        )}`,
        '_blank',
        'noopener,noreferrer'
      );
    } else {
      router.push('/contato');
    }
  }

  async function handleEntrarEspera(e) {
    e.preventDefault();
    setErroEspera('');
    if (!sessao?.user) {
      router.push('/login');
      return;
    }
    if (!nomeCompletoValido(esperaNome) || !telefoneValido(esperaWhatsapp)) {
      setErroEspera('Nome completo e WhatsApp válido são obrigatórios.');
      return;
    }
    setSalvandoEspera(true);
    try {
      const { data, error } = await supabase
        .from('excursao_lista_espera')
        .insert([
          {
            excursao_id: excursao.id,
            user_id: sessao.user.id,
            nome_completo: esperaNome.trim(),
            whatsapp: limparDigitos(esperaWhatsapp),
            documento: esperaDocumento.trim() || null,
            observacoes: esperaObservacoes.trim() || null,
            status: 'aguardando',
          },
        ])
        .select('*')
        .single();
      if (error) throw error;
      setSucessoEspera(true);
      setEsperaEntrada(data);
    } catch (err) {
      console.error('Erro ao entrar na fila:', err);
      setErroEspera('Não foi possível entrar na lista de espera.');
    } finally {
      setSalvandoEspera(false);
    }
  }

  async function handleSairFila() {
    if (!window.confirm('Sair da lista de espera?')) return;
    const { error } = await supabase
      .from('excursao_lista_espera')
      .update({ status: 'desistiu' })
      .eq('id', esperaEntrada.id)
      .eq('user_id', sessao.user.id);
    if (error) {
      console.error('Erro ao sair da fila:', error);
      return;
    }
    setEsperaEntrada(null);
    setSucessoEspera(false);
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8F8F8]">
        <Navbar />
        <p className="text-center py-24 text-sm text-gray-500">Carregando viagem...</p>
      </div>
    );
  }

  if (naoEncontrada || !excursao) {
    return (
      <div className="min-h-screen bg-[#F8F8F8]">
        <Navbar />
        <main className="max-w-xl mx-auto px-4 py-20 text-center">
          <h1 className="text-2xl font-extrabold">Excursão indisponível</h1>
          <p className="text-sm text-gray-500 mt-2">O link está incorreto ou a viagem não existe.</p>
        </main>
      </div>
    );
  }

  if (indisponivelStatus) {
    return (
      <div className="min-h-screen bg-[#F8F8F8]">
        <Navbar />
        <main className="max-w-xl mx-auto px-4 py-20 text-center">
          <h1 className="text-2xl font-extrabold">Excursão não disponível</h1>
          <p className="text-sm text-gray-500 mt-2">
            Esta excursão está em análise, rascunho ou rejeitada e não aceita reservas agora.
          </p>
        </main>
      </div>
    );
  }

  const vagasLivres = Number(excursao.vagas_disponiveis ?? excursao.vagas_totais ?? 40);
  const maxQuantidade = Math.min(10, Math.max(1, vagasLivres));
  const estaCancelada = excursao.decisao_corte === 'cancelada';
  const estaConfirmada = excursao.decisao_corte === 'confirmada';
  // Separa pendentes, aprovadas e recusadas para mostrar ações diferentes.
  const reservasNaoCanceladas = reservasAtivas.filter(
    (p) => p.status_pagamento !== 'cancelado'
  );
  const reservasPendentes = reservasNaoCanceladas.filter(
    (p) => p.status_aprovacao === 'pendente'
  );
  const reservasAprovadas = reservasNaoCanceladas.filter(
    (p) => p.status_aprovacao === 'aprovado'
  );
  const reservasRecusadas = reservasAtivas.filter(
    (p) => p.status_aprovacao === 'recusado'
  );
  const temReservaAtiva = reservasNaoCanceladas.length > 0;
  const temReservaAtivaReal = reservasNaoCanceladas.some(
    (p) => p.status_aprovacao !== 'recusado'
  );
  const podeReservarMais =
    !estaCancelada &&
    !estaConfirmada &&
    Boolean(sessao?.user) &&
    vagasLivres > 0 &&
    (!temReservaAtiva || mostrarFormulario);
  const reservasPausadas =
    !excursao.organizador_id || excursao.reservas_pausadas;
  const privadoNaoVerificado =
    excursao.visibilidade === 'link' || !excursao.verificada;

  return (
    <div className="min-h-screen bg-[#F8F8F8] text-[#324855]">
      <Navbar />
      <main className="max-w-5xl mx-auto px-4 py-10">
        <Link href="/" className="text-xs font-bold text-gray-500">← Voltar para a vitrine</Link>

        {temReservaAtivaReal && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl p-4 mt-5 text-sm">
            Você já tem reserva nesta viagem. Se quiser, ainda pode reservar para outra pessoa informando os dados dela.
            <button
              type="button"
              onClick={() => {
                setPassageiros((prev) =>
                  prev.map((item, index) =>
                    index === 0
                      ? { ...passageiroVazio(), origem_selecao:'', nome_completo:'', documento:'' }
                      : item
                  )
                );
                setMostrarFormulario(true);
              }}
              className="block text-xs font-bold text-[#E35336] mt-2"
            >
              Reservar para outra pessoa
            </button>
          </div>
        )}

        {reservasPausadas && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mt-5 text-sm text-amber-900">
            As reservas para esta excursão estão temporariamente pausadas pela equipe Vacare.
          </div>
        )}

        {privadoNaoVerificado && (
          <div className="bg-amber-50 border border-amber-300 rounded-2xl p-5 mt-6">
            <h2 className="text-base font-extrabold text-amber-900">
              Viagem privada (não verificada pela Vacare)
            </h2>
            <p className="text-sm text-amber-800 mt-2">
              Esta excursão foi criada no modo só por link e é gerenciada diretamente pelo
              organizador, sem verificação prévia da equipe Vacare. Reserve e faça pagamentos
              apenas se você conhecer e confiar em quem está organizando.
            </p>
          </div>
        )}

        {excursao.imagem_url && (
          <img
            src={excursao.imagem_url}
            alt={excursao.titulo}
            className="w-full h-72 object-cover rounded-2xl mt-6"
          />
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mt-6">
          <div className="lg:col-span-7 space-y-6">
            <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
              <div className="flex flex-wrap gap-2 mb-3">
                {excursao.verificada && excursao.visibilidade === 'publica' && (
                  <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold px-3 py-1 rounded-full">
                    ✓ Viagem Verificada
                  </span>
                )}
                <span className="bg-[#FFD0C7]/40 text-[#E35336] text-xs font-bold px-3 py-1 rounded-full">
                  {temReservaAtiva
                    ? `${reservasNaoCanceladas.length} reserva(s) ativa(s)`
                    : vagasLivres > 0
                    ? `${vagasLivres} vagas livres`
                    : 'Esgotada'}
                </span>
              </div>
              <h1 className="text-3xl font-extrabold">{excursao.titulo}</h1>
              {excursao.organizador_id && (
                <Link
                  href={`/organizadores/${excursao.organizador_id}`}
                  className="inline-block text-xs font-bold text-[#324855] hover:text-[#E35336] mt-2"
                >
                  Organizador: {organizadorNome || 'Ver perfil do organizador'} • Ver perfil do organizador
                </Link>
              )}
              <p className="text-sm text-gray-500 mt-2">
                {excursao.origem} → <strong>{excursao.destino}</strong>
              </p>
              <p className="text-sm text-gray-500 mt-1">
                {formatarData(excursao.data_ida)} até {formatarData(excursao.data_volta)}
              </p>
              {excursao.descricao && (
                <p className="text-sm text-gray-600 whitespace-pre-line mt-5">
                  {excursao.descricao}
                </p>
              )}
            </section>
          </div>

          <div className="lg:col-span-5">
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 sticky top-6">
              <p className="text-3xl font-extrabold text-[#E35336]">
                {formatarMoeda(excursao.preco)}
              </p>
              <p className="text-xs text-gray-500">por passageiro</p>

              {estaCancelada && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4 mt-5">
                  <p className="text-sm font-extrabold text-red-700">Excursão cancelada</p>
                  <p className="text-xs text-red-600 mt-1">Não é possível reservar.</p>
                </div>
              )}

              {temReservaAtiva && (
                <section className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 mt-5">
                  <h2 className="text-sm font-extrabold text-emerald-900">
                    Sua reserva nesta excursão
                  </h2>
                  <div className="space-y-3 mt-3">
                    {reservasAprovadas.map((p) => {
                      const statusReserva = obterStatusReserva(p);
                      return (
                      <div key={p.id} className="bg-white rounded-xl p-3 border border-emerald-100">
                        <p className="text-sm font-bold">{p.nome_completo}</p>
                        <p className="text-xs text-gray-500">
                          Doc: {p.documento} • Embarque: {p.ponto_embarque}
                        </p>
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {statusReserva.badges.map((badge) => (
                            <span key={badge.label} className={`text-[10px] font-bold px-2 py-1 rounded-full border ${badge.classe}`}>
                              {badge.label}
                            </span>
                          ))}
                        </div>
                        <p className="text-xs text-gray-500 mt-1">
                          Pago {formatarMoeda(p.valor_pago)} de{' '}
                          {formatarMoeda(p.valor_total)}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleCancelarReserva(p.id)}
                          className="text-xs font-bold text-red-600 mt-2"
                        >
                          Cancelar vaga
                        </button>
                      </div>
                      );
                    })}
                  </div>
                  {reservasPendentes.map((p) => (
                    <div key={p.id} className="bg-amber-50 rounded-xl p-3 border border-amber-200">
                      <span className="text-[10px] font-bold px-2 py-1 rounded-full bg-amber-200 text-amber-900">
                        Aguardando aprovação do organizador
                      </span>
                      <p className="text-sm font-bold mt-2">{p.nome_completo}</p>
                      <button
                        type="button"
                        onClick={() => handleCancelarReserva(p.id)}
                        className="text-xs font-bold text-red-600 mt-2"
                      >
                        Cancelar solicitação
                      </button>
                    </div>
                  ))}
                  {reservasRecusadas.map((p) => (
                    <div key={p.id} className="bg-gray-50 rounded-xl p-3 border border-gray-200">
                      <p className="text-xs font-bold text-gray-600">
                        Solicitação recusada: {p.nome_completo}
                      </p>
                    </div>
                  ))}
                  {excursao.data_corte && (
                    <p className="text-xs text-gray-600 mt-3">
                      Corte: {formatarData(excursao.data_corte)}. O sinal pode não ser
                      reembolsável após o corte.
                    </p>
                  )}
                  {reservasAprovadas.length > 0 && (
                    <button
                      type="button"
                      onClick={handleContatoOrganizador}
                      className="w-full bg-[#25D366] text-white text-xs font-bold py-2.5 rounded-xl mt-3"
                    >
                      Falar com o organizador
                    </button>
                  )}
                </section>
              )}

              {temReservaAtiva && vagasLivres > 0 && !mostrarFormulario && !reservasPausadas && (
                <button
                  type="button"
                  onClick={() => setMostrarFormulario(true)}
                  className="w-full border border-[#E35336] text-[#E35336] text-xs font-bold py-2.5 rounded-xl mt-4"
                >
                  + Reservar vaga para acompanhante
                </button>
              )}

              {podeReservarMais && !reservasPausadas && (!temReservaAtiva || mostrarFormulario) && (
                !temCpf ? (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mt-5">
                    <p className="text-sm font-bold text-amber-900">Complete seu cadastro informando o CPF para reservar.</p>
                    <Link href="/minha-conta#cpf" className="text-xs font-bold text-[#E35336] mt-2 inline-block">
                      Completar cadastro para reservar
                    </Link>
                  </div>
                ) :
                <form onSubmit={handleReservar} className="mt-5 space-y-4">
                  <h2 className="text-sm font-extrabold">
                    {excursao.aprovacao_passageiros === 'manual'
                      ? 'Solicitar vagas'
                      : 'Reservar vagas'}
                  </h2>
                  {excursao.aprovacao_passageiros === 'manual' && (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
                      Esta excursão usa aprovação manual: sua vaga só é confirmada depois que o organizador aceitar.
                    </div>
                  )}
                  <div>
                    <label className="text-xs font-bold">Quantidade de vagas</label>
                    <select
                      value={quantidade}
                      onChange={(e) => atualizarQuantidade(e.target.value)}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm mt-1"
                    >
                      {Array.from({ length: maxQuantidade }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>{n} vaga(s)</option>
                      ))}
                    </select>
                  </div>
                  <p className="text-sm font-extrabold text-[#E35336]">
                    Total: {formatarMoeda(Number(excursao.preco || 0) * quantidade)}
                  </p>

                  {erroReserva && (
                    <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl p-3">
                      {erroReserva}
                    </div>
                  )}

                  {passageiros.map((p, index) => (
                    <div key={index} className="border border-gray-200 rounded-xl p-4 space-y-3">
                      <p className="text-xs font-extrabold uppercase tracking-wider">
                        Passageiro {index + 1}
                      </p>
                      <select
                        value={p.origem_selecao || ''}
                        onChange={(e) => selecionarRapido(index, e.target.value)}
                        className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs"
                      >
                        <option value="">Preencher novo passageiro</option>
                        <option value="eu">Eu mesmo ({nomeConta || 'nome da conta'})</option>
                        {salvos.map((salvo) => (
                          <option key={salvo.id} value={salvo.id}>
                            {salvo.nome_completo}
                          </option>
                        ))}
                      </select>
                      <input
                        required
                        readOnly={p.origem_selecao === 'eu' && Boolean(nomeConta)}
                        value={p.nome_completo}
                        onChange={(e) => atualizarPassageiro(index, 'nome_completo', e.target.value)}
                        placeholder="Nome completo"
                        className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs"
                      />
                      {p.origem_selecao === 'eu' && nomeConta && (
                        <Link href="/minha-conta/dados" className="text-[11px] text-[#E35336]">
                          Ajustar nome da conta
                        </Link>
                      )}
                      <input
                        required
                        value={p.documento}
                        onChange={(e) => atualizarPassageiro(index, 'documento', e.target.value)}
                        placeholder="Documento (CPF ou passaporte)"
                        className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs"
                      />
                      <input
                        required
                        value={p.whatsapp}
                        onChange={(e) =>
                          atualizarPassageiro(index, 'whatsapp', formatarTelefoneBR(e.target.value))
                        }
                        placeholder="WhatsApp com DDD"
                        className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs"
                      />
                      <input
                        required
                        value={p.ponto_embarque}
                        onChange={(e) =>
                          atualizarPassageiro(index, 'ponto_embarque', e.target.value)
                        }
                        placeholder="Ponto de embarque"
                        className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs"
                      />
                      <input
                        required
                        value={p.contato_emergencia_nome}
                        onChange={(e) =>
                          atualizarPassageiro(index, 'contato_emergencia_nome', e.target.value)
                        }
                        placeholder="Contato de emergência - nome"
                        className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs"
                      />
                      <input
                        required
                        value={p.contato_emergencia_telefone}
                        onChange={(e) =>
                          atualizarPassageiro(
                            index,
                            'contato_emergencia_telefone',
                            formatarTelefoneBR(e.target.value)
                          )
                        }
                        placeholder="Contato de emergência - telefone"
                        className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs"
                      />
                      <label className="flex items-center gap-2 text-[11px] text-gray-600">
                        <input
                          type="checkbox"
                          checked={p.salvar}
                          onChange={(e) =>
                            atualizarPassageiro(index, 'salvar', e.target.checked)
                          }
                        />
                        Salvar este passageiro na minha conta
                      </label>
                    </div>
                  ))}

                  <button
                    type="submit"
                    disabled={reservando}
                    className="w-full bg-[#E35336] disabled:opacity-50 text-white font-bold text-sm py-3 rounded-xl"
                  >
                    {reservando
                      ? 'Enviando...'
                      : excursao.aprovacao_passageiros === 'manual'
                      ? 'Solicitar vaga(s)'
                      : 'Reservar vagas'}
                  </button>
                </form>
              )}

              {!sessao?.user && (
                <Link
                  href="/login"
                  className="block text-center bg-[#E35336] text-white font-bold text-sm py-3 rounded-xl mt-5"
                >
                  Entrar para reservar
                </Link>
              )}

              {!temReservaAtiva && vagasLivres === 0 && !estaCancelada && !reservasPausadas && (
                <div className="mt-5">
                  {esperaEntrada ? (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                      <p className="text-sm font-extrabold text-amber-900">
                        Você está na lista de espera
                      </p>
                      <button
                        type="button"
                        onClick={handleSairFila}
                        className="text-xs font-bold text-red-700 mt-3"
                      >
                        Sair da fila
                      </button>
                    </div>
                  ) : !temCpf ? (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                      <p className="text-sm font-bold text-amber-900">Complete seu cadastro informando o CPF para entrar na lista de espera.</p>
                      <Link href="/minha-conta#cpf" className="text-xs font-bold text-[#E35336] mt-2 inline-block">
                        Completar cadastro
                      </Link>
                    </div>
                  ) : (
                    <form onSubmit={handleEntrarEspera} className="space-y-3">
                      <p className="text-sm font-extrabold">Lista de espera</p>
                      {erroEspera && <p className="text-xs text-red-600">{erroEspera}</p>}
                      <input
                        required
                        value={esperaNome}
                        onChange={(e) => setEsperaNome(e.target.value)}
                        placeholder="Nome completo"
                        className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs"
                      />
                      <input
                        required
                        value={esperaWhatsapp}
                        onChange={(e) =>
                          setEsperaWhatsapp(formatarTelefoneBR(e.target.value))
                        }
                        placeholder="WhatsApp com DDD"
                        className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs"
                      />
                      <input
                        value={esperaDocumento}
                        onChange={(e) => setEsperaDocumento(e.target.value)}
                        placeholder="Documento (opcional)"
                        className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs"
                      />
                      <input
                        value={esperaObservacoes}
                        onChange={(e) => setEsperaObservacoes(e.target.value)}
                        placeholder="Observações"
                        className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={salvandoEspera}
                        className="w-full bg-[#324855] disabled:opacity-50 text-white text-xs font-bold py-3 rounded-xl"
                      >
                        {salvandoEspera ? 'Entrando...' : 'Entrar na lista de espera'}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {sucessoReserva && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 mt-5">
                  <p className="text-sm font-extrabold text-emerald-800">
                    {excursao.aprovacao_passageiros === 'manual'
                      ? 'Solicitação enviada! Aguarde a aprovação do organizador.'
                      : 'Reserva realizada com sucesso!'}
                  </p>
                  <Link href="/minha-conta/viagens" className="text-xs font-bold text-[#324855]">
                    Ver minhas viagens
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
