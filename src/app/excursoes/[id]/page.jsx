'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import { supabase } from '@/lib/supabase';

// Função auxiliar para formatar valores em Reais (BRL)
function formatarMoeda(valor) {
  return Number(valor || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

// Função auxiliar para formatar datas no padrão brasileiro DD/MM/AAAA
function formatarData(dataStr) {
  if (!dataStr) return '-';
  const partes = String(dataStr).split('T')[0].split('-');
  if (partes.length !== 3) return dataStr;
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

export default function PublicaExcursaoDetalhes() {
  const params = useParams();
  const router = useRouter();
  const excursaoId = Array.isArray(params?.id) ? params.id[0] : params?.id;

  const [loading, setLoading] = useState(true);
  const [sessao, setSessao] = useState(null);
  const [excursao, setExcursao] = useState(null);
  const [naoEncontrada, setNaoEncontrada] = useState(false);
  const [indisponivelStatus, setIndisponivelStatus] = useState(false);

  // Estados do formulário de reserva
  const [nomeCompleto, setNomeCompleto] = useState('');
  const [documento, setDocumento] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [pontoEmbarque, setPontoEmbarque] = useState('');
  const [emergenciaNome, setEmergenciaNome] = useState('');
  const [emergenciaTelefone, setEmergenciaTelefone] = useState('');
  const [reservando, setReservando] = useState(false);
  const [erroReserva, setErroReserva] = useState('');
  const [sucessoReserva, setSucessoReserva] = useState(false);

  // Estados do formulário de lista de espera
  const [modoEspera, setModoEspera] = useState(false);
  const [esperaNome, setEsperaNome] = useState('');
  const [esperaWhatsapp, setEsperaWhatsapp] = useState('');
  const [esperaDocumento, setEsperaDocumento] = useState('');
  const [esperaObservacoes, setEsperaObservacoes] = useState('');
  const [salvandoEspera, setSalvandoEspera] = useState(false);
  const [sucessoEspera, setSucessoEspera] = useState(false);
  const [erroEspera, setErroEspera] = useState('');

  useEffect(() => {
    if (!excursaoId) return;

    async function carregarDadosPublicos() {
      try {
        // Verificar sessão do usuário atual
        const {
          data: { session },
        } = await supabase.auth.getSession();
        setSessao(session);

        // Buscar dados da excursão
        const { data: excData, error: excError } = await supabase
          .from('excursoes')
          .select('*')
          .eq('id', excursaoId)
          .maybeSingle();

        if (
          excError ||
          !excData ||
          !['publica', 'link'].includes(excData.visibilidade)
        ) {
          setNaoEncontrada(true);
          return;
        }

        if (excData.status !== 'publicada') {
          setIndisponivelStatus(true);
          setExcursao(excData);
          setLoading(false);
          return;
        }

        setExcursao(excData);

        // Se o usuário estiver logado, preencher nome automaticamente se possível
        if (session?.user) {
          setNomeCompleto(session.user.user_metadata?.nome || session.user.email || '');
          setEsperaNome(session.user.user_metadata?.nome || session.user.email || '');
        }
      } catch (err) {
        console.error('Erro ao carregar excursão pública:', err);
        setNaoEncontrada(true);
      } finally {
        setLoading(false);
      }
    }

    carregarDadosPublicos();
  }, [excursaoId]);

  // Função para executar a reserva atômica via RPC do Supabase
  async function handleReservar(e) {
    e.preventDefault();
    setErroReserva('');

    if (!sessao?.user) {
      router.push('/login');
      return;
    }

    if (!nomeCompleto.trim() || !whatsapp.trim()) {
      setErroReserva('Preencha seu nome completo e WhatsApp.');
      return;
    }

    setReservando(true);
    try {
      const { data, error } = await supabase.rpc('reservar_vaga_excursao', {
        p_excursao_id: excursao.id,
        p_nome_completo: nomeCompleto.trim(),
        p_documento: documento.trim() || null,
        p_whatsapp: whatsapp.trim() || null,
        p_ponto_embarque: pontoEmbarque.trim() || null,
        p_emergencia_nome: emergenciaNome.trim() || null,
        p_emergencia_telefone: emergenciaTelefone.trim() || null,
      });

      if (error) throw error;

      if (data && data.ok) {
        setSucessoReserva(true);
      } else if (data && data.motivo === 'lotada') {
        // Se esgotou no momento da reserva, muda automaticamente para lista de espera
        setModoEspera(true);
        setErroReserva('As vagas esgotaram segundos atrás! Você foi direcionado para a lista de espera.');
      } else {
        setErroReserva(`Não foi possível realizar a reserva: ${data?.motivo || 'erro desconhecido'}`);
      }
    } catch (err) {
      console.error('Erro na RPC de reserva:', err);
      setErroReserva('Ocorreu um erro ao reservar a vaga. Tente novamente.');
    } finally {
      setReservando(false);
    }
  }

  // Função para entrar na lista de espera
  async function handleEntrarEspera(e) {
    e.preventDefault();
    setErroEspera('');

    if (!sessao?.user) {
      router.push('/login');
      return;
    }

    if (!esperaNome.trim() || !esperaWhatsapp.trim()) {
      setErroEspera('Preencha seu nome e WhatsApp para entrar na lista de espera.');
      return;
    }

    setSalvandoEspera(true);
    try {
      const { error } = await supabase.from('excursao_lista_espera').insert([
        {
          excursao_id: excursao.id,
          user_id: sessao.user.id,
          nome_completo: esperaNome.trim(),
          whatsapp: esperaWhatsapp.trim(),
          documento: esperaDocumento.trim() || null,
          observacoes: esperaObservacoes.trim() || null,
          status: 'aguardando',
        },
      ]);

      if (error) throw error;
      setSucessoEspera(true);
    } catch (err) {
      console.error('Erro ao entrar na lista de espera:', err);
      setErroEspera('Não foi possível entrar na lista de espera. Tente novamente.');
    } finally {
      setSalvandoEspera(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8F8F8] font-sans text-[#324855]">
        <Navbar />
        <div className="flex justify-center items-center py-32">
          <p className="text-sm font-semibold text-gray-500">Carregando detalhes da viagem...</p>
        </div>
      </div>
    );
  }

  if (naoEncontrada || !excursao) {
    return (
      <div className="min-h-screen bg-[#F8F8F8] font-sans text-[#324855]">
        <Navbar />
        <main className="max-w-xl mx-auto px-4 py-20 text-center">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8">
            <h1 className="text-2xl font-extrabold text-[#324855] mb-2">
              Excursão indisponível
            </h1>
            <p className="text-sm text-gray-500 mb-6">
              Esta excursão não está disponível para reservas no momento. Pode estar em análise,
              salva como rascunho, rejeitada, encerrada ou o link pode estar incorreto.
            </p>
            <Link
              href="/"
              className="inline-block bg-[#E35336] hover:bg-[#c84126] text-white text-sm font-bold px-6 py-3 rounded-xl transition"
            >
              Voltar para o início
            </Link>
          </div>
        </main>
      </div>
    );
  }

  if (indisponivelStatus) {
    return (
      <div className="min-h-screen bg-[#F8F8F8] font-sans text-[#324855]">
        <Navbar />
        <main className="max-w-xl mx-auto px-4 py-20 text-center">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8">
            <h1 className="text-2xl font-extrabold text-[#324855] mb-2">
              Excursão não disponível
            </h1>
            <p className="text-sm text-gray-500 mb-6">
              Esta excursão ainda não está publicada para reservas. Ela pode estar em análise,
              salva como rascunho ou ter sido rejeitada.
            </p>
            <Link
              href="/"
              className="inline-block bg-[#E35336] hover:bg-[#c84126] text-white text-sm font-bold px-6 py-3 rounded-xl transition"
            >
              Voltar para o início
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const vagasLivres = Number(excursao.vagas_disponiveis ?? excursao.vagas_totais ?? 40);
  const estaCancelada = excursao.decisao_corte === 'cancelada';
  const estaConfirmada = excursao.decisao_corte === 'confirmada';
  const temDataCorte = Boolean(excursao.data_corte);
  const temSinal = Boolean(excursao.valor_sinal);

  return (
    <div className="min-h-screen bg-[#F8F8F8] font-sans text-[#324855]">
      <Navbar />

      <main className="max-w-4xl mx-auto px-4 py-10">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-500 hover:text-[#E35336] transition mb-6"
        >
          ← Voltar para a vitrine
        </Link>

        {/* Imagem de capa (se houver) */}
        {excursao.imagem_url && (
          <div className="w-full h-64 md:h-80 rounded-2xl overflow-hidden shadow-sm mb-6 border border-gray-100">
            <img
              src={excursao.imagem_url}
              alt={excursao.titulo}
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Coluna Esquerda: Informações da Excursão */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 md:p-8">
              <div className="flex flex-wrap items-center gap-2 mb-3">
                {excursao.verificada && excursao.visibilidade === 'publica' && (
                  <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold px-3 py-1 rounded-full">
                    ✓ Excursão Verificada
                  </span>
                )}
                <span className="bg-[#FFD0C7]/40 text-[#E35336] text-xs font-bold px-3 py-1 rounded-full">
                  {vagasLivres > 0 ? `${vagasLivres} vagas livres` : 'Esgotada'}
                </span>
              </div>

              <h1 className="text-2xl md:text-3xl font-extrabold text-[#324855] mb-2">
                {excursao.titulo}
              </h1>

              <p className="text-sm font-semibold text-gray-500 mb-6">
                Organizado por <strong className="text-[#324855]">{excursao.organizador_nome || 'Organizador Vacare'}</strong>
              </p>

              <div className="grid grid-cols-2 gap-4 py-4 border-y border-gray-100 mb-6 text-sm">
                <div>
                  <span className="block text-xs font-bold uppercase tracking-wider text-gray-400">Origem</span>
                  <strong className="text-[#324855]">{excursao.origem}</strong>
                </div>
                <div>
                  <span className="block text-xs font-bold uppercase tracking-wider text-gray-400">Destino</span>
                  <strong className="text-[#324855]">{excursao.destino}</strong>
                </div>
                <div>
                  <span className="block text-xs font-bold uppercase tracking-wider text-gray-400">Ida</span>
                  <strong className="text-[#324855]">{formatarData(excursao.data_ida)}</strong>
                </div>
                <div>
                  <span className="block text-xs font-bold uppercase tracking-wider text-gray-400">Volta</span>
                  <strong className="text-[#324855]">{formatarData(excursao.data_volta)}</strong>
                </div>
              </div>

              {/* Quadro de Data de Corte e Sinal */}
              {(temDataCorte || temSinal) && (
                <div className="bg-[#FFD0C7]/20 border border-[#E35336]/30 rounded-2xl p-5 mb-6">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#E35336] mb-1.5">
                    Regra de Sinal e Data de Corte
                  </h3>
                  <p className="text-xs text-[#324855] leading-relaxed">
                    {temDataCorte && (
                      <>
                        Prazo limite de confirmação: <strong className="font-bold">{formatarData(excursao.data_corte)}</strong>.{' '}
                      </>
                    )}
                    {temSinal && (
                      <>
                        Valor do sinal: <strong className="font-bold">{formatarMoeda(excursao.valor_sinal)}</strong>.{' '}
                      </>
                    )}
                    O sinal pago <strong>deixa de ser reembolsável</strong> após a data de corte caso ocorra desistência por parte do viajante.
                  </p>
                </div>
              )}

              {/* Descrição */}
              {excursao.descricao && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#324855] mb-2">
                    Sobre a viagem
                  </h3>
                  <p className="text-sm text-gray-600 whitespace-pre-line leading-relaxed">
                    {excursao.descricao}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Coluna Direita: Box de Preço e Ação (Reserva ou Lista de Espera) */}
          <div className="lg:col-span-5">
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 sticky top-6">
              <div className="flex items-baseline justify-between mb-6">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-400">Valor por pessoa</span>
                  <p className="text-3xl font-extrabold text-[#E35336]">
                    {formatarMoeda(excursao.preco)}
                  </p>
                </div>
                <span
                  className={`text-xs font-bold px-3 py-1 rounded-full ${
                    estaCancelada
                      ? 'bg-red-50 text-red-700 border border-red-200'
                      : vagasLivres > 0
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}
                >
                  {estaCancelada ? 'Cancelada' : vagasLivres > 0 ? `${vagasLivres} vagas` : 'Lista de espera'}
                </span>
              </div>

              {/* Caso 1: Excursão cancelada pelo organizador */}
              {estaCancelada && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-center">
                  <p className="text-sm font-extrabold text-red-700">Excursão Cancelada</p>
                  <p className="text-xs text-red-600 mt-1">
                    Esta viagem foi cancelada pelo organizador. Não é possível realizar reservas.
                  </p>
                </div>
              )}

              {/* Caso 2: Sucesso na Reserva */}
              {!estaCancelada && sucessoReserva && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 text-center space-y-3">
                  <p className="text-base font-extrabold text-emerald-800">Reserva realizada com sucesso!</p>
                  <p className="text-xs text-emerald-700">
                    Sua vaga está garantida como pendente de pagamento. Você pode acompanhar seus dados no seu painel de viagens.
                  </p>
                  <Link
                    href="/minha-conta/viagens"
                    className="inline-block bg-[#324855] text-white text-xs font-bold px-5 py-2.5 rounded-xl transition"
                  >
                    Ver minhas viagens
                  </Link>

                  {excursao.status === 'publicada' &&
                    (excursao.visibilidade === 'link' || !excursao.verificada) && (
                      <div className="bg-amber-50 border border-amber-300 rounded-2xl p-5 mb-6">
                        <h2 className="text-base font-extrabold text-amber-900">
                          Viagem privada (não verificada pela Vacare)
                        </h2>
                        <p className="text-sm text-amber-800 mt-2 leading-relaxed">
                          Esta excursão foi criada no modo só por link e é gerenciada diretamente pelo
                          organizador, sem verificação prévia da equipe Vacare. Reserve e faça pagamentos
                          apenas se você conhecer e confiar em quem está organizando.
                        </p>
                      </div>
                    )}
                </div>
              )}

              {/* Caso 3: Visitante não logado */}
              {!estaCancelada && !estaConfirmada && !sucessoReserva && !sessao?.user && (
                <div className="space-y-4 text-center">
                  <p className="text-xs text-gray-500">
                    Faça login na sua conta Vacare para garantir sua vaga nesta excursão de forma rápida e segura.
                  </p>
                  <Link
                    href="/login"
                    className="block w-full bg-[#E35336] hover:bg-[#c84126] text-white font-bold text-sm py-3.5 rounded-xl shadow-sm transition"
                  >
                    Entrar para reservar vaga
                  </Link>
                </div>
              )}

              {/* Caso 4: Logado, com vagas e sem estar cancelada */}
              {!estaCancelada && !estaConfirmada && !sucessoReserva && sessao?.user && vagasLivres > 0 && !modoEspera && (
                <div>
                  <h3 className="text-sm font-extrabold text-[#324855] mb-3">
                    Garantir minha vaga
                  </h3>

                  {erroReserva && (
                    <div className="mb-4 bg-red-50 border border-red-200 text-red-700 text-xs font-medium rounded-xl p-3">
                      {erroReserva}
                    </div>
                  )}

                  <form onSubmit={handleReservar} className="space-y-3.5">
                    <div>
                      <label className="block text-[11px] font-bold text-[#324855] uppercase tracking-wider mb-1">
                        Nome completo *
                      </label>
                      <input
                        type="text"
                        required
                        value={nomeCompleto}
                        onChange={(e) => setNomeCompleto(e.target.value)}
                        placeholder="Nome conforme documento"
                        className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-[#E35336]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#324855] uppercase tracking-wider mb-1">
                        Documento (RG ou CPF)
                      </label>
                      <input
                        type="text"
                        value={documento}
                        onChange={(e) => setDocumento(e.target.value)}
                        placeholder="Ex: MG-12.345.678"
                        className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-[#E35336]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#324855] uppercase tracking-wider mb-1">
                        WhatsApp (com DDD) *
                      </label>
                      <input
                        type="tel"
                        required
                        value={whatsapp}
                        onChange={(e) => setWhatsapp(e.target.value)}
                        placeholder="Ex: 31999998888"
                        className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-[#E35336]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#324855] uppercase tracking-wider mb-1">
                        Ponto de embarque
                      </label>
                      <input
                        type="text"
                        value={pontoEmbarque}
                        onChange={(e) => setPontoEmbarque(e.target.value)}
                        placeholder="Ex: Terminal JK - BH"
                        className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-[#E35336]"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-[#324855] uppercase tracking-wider mb-1">
                          Emergência (Nome)
                        </label>
                        <input
                          type="text"
                          value={emergenciaNome}
                          onChange={(e) => setEmergenciaNome(e.target.value)}
                          placeholder="Ex: Maria"
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-[#E35336]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-[#324855] uppercase tracking-wider mb-1">
                          Emergência (Fone)
                        </label>
                        <input
                          type="tel"
                          value={emergenciaTelefone}
                          onChange={(e) => setEmergenciaTelefone(e.target.value)}
                          placeholder="Ex: 3198888"
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-[#E35336]"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={reservando}
                      className="w-full bg-[#E35336] hover:bg-[#c84126] disabled:opacity-60 text-white font-bold text-sm py-3.5 rounded-xl shadow-sm transition cursor-pointer mt-2"
                    >
                      {reservando ? 'Reservando vaga...' : 'Reservar vaga agora'}
                    </button>
                  </form>
                </div>
              )}

              {/* Caso 5: Vagas esgotadas ou modo lista de espera */}
              {!estaCancelada && !estaConfirmada && (vagasLivres === 0 || modoEspera) && (
                <div>
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-4 text-center">
                    <p className="text-xs font-extrabold text-amber-800">Vagas esgotadas!</p>
                    <p className="text-[11px] text-amber-700 mt-0.5">
                      Entre na lista de espera. Se houver cancelamento, o organizador chamará por ordem de chegada.
                    </p>
                  </div>

                  {sucessoEspera ? (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-center space-y-2">
                      <p className="text-xs font-extrabold text-emerald-800">Você está na lista de espera!</p>
                      <p className="text-[11px] text-emerald-700">
                        Entraremos em contato via WhatsApp caso uma vaga seja liberada.
                      </p>
                    </div>
                  ) : (
                    <form onSubmit={handleEntrarEspera} className="space-y-3">
                      {erroEspera && (
                        <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl p-3">
                          {erroEspera}
                        </div>
                      )}

                      {estaConfirmada && (
                        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-center">
                          <p className="text-sm font-extrabold text-emerald-800">Saída confirmada</p>
                          <p className="text-xs text-emerald-700 mt-1">
                            O organizador confirmou esta viagem. Novas reservas não estão abertas.
                          </p>
                        </div>
                      )}

                      <div>
                        <label className="block text-[11px] font-bold text-[#324855] uppercase tracking-wider mb-1">
                          Nome completo *
                        </label>
                        <input
                          type="text"
                          required
                          value={esperaNome}
                          onChange={(e) => setEsperaNome(e.target.value)}
                          className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-[#E35336]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-[#324855] uppercase tracking-wider mb-1">
                          WhatsApp (com DDD) *
                        </label>
                        <input
                          type="tel"
                          required
                          value={esperaWhatsapp}
                          onChange={(e) => setEsperaWhatsapp(e.target.value)}
                          placeholder="Ex: 31999998888"
                          className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-[#E35336]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-[#324855] uppercase tracking-wider mb-1">
                          Observações (opcional)
                        </label>
                        <input
                          type="text"
                          value={esperaObservacoes}
                          onChange={(e) => setEsperaObservacoes(e.target.value)}
                          placeholder="Ex: Quero 2 vagas se possível"
                          className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-[#E35336]"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={salvandoEspera}
                        className="w-full bg-[#324855] hover:bg-[#E35336] disabled:opacity-60 text-white font-bold text-sm py-3.5 rounded-xl transition cursor-pointer"
                      >
                        {salvandoEspera ? 'Entrando na fila...' : 'Entrar na lista de espera'}
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
