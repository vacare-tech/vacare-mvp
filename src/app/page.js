"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Navbar from "@/components/Navbar";
import { supabase } from "@/lib/supabase";
import { normalizarTextoBusca, correspondeBusca } from "@/lib/normalizarBusca";

// Altere este número para mudar o limite de cards por página.
const ITENS_POR_PAGINA = 5;

export default function Home() {
  const router = useRouter();
  const [busca, setBusca] = useState("");
  const [pacoteSelecionado, setPacoteSelecionado] = useState(null);
  const [pacotes, setPacotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [buscando, setBuscando] = useState(false);
  const [total, setTotal] = useState(0);
  const [temMais, setTemMais] = useState(false);
  const [erroBusca, setErroBusca] = useState("");
  const [contaEncerrada, setContaEncerrada] = useState(false);
  const [origemBusca, setOrigemBusca] = useState("");
  const [destinoBusca, setDestinoBusca] = useState("");
  const [adultos, setAdultos] = useState(1);
  const [criancas, setCriancas] = useState(0);
  const [paginaAtual, setPaginaAtual] = useState(1);
  const [heroImagemUrl, setHeroImagemUrl] = useState("");
  const [heroErro, setHeroErro] = useState(false);
  const controllerRef = useRef(null);
  const ignorarDebounceRef = useRef(false);

  function normalizarPacote(item) {
    const detalhes = item.detalhes_vitrine || {};
    let diariasTexto = detalhes.diarias || item.diarias;
    if (!diariasTexto && item.data_ida && item.data_volta) {
      const ida = new Date(`${item.data_ida}T00:00:00`);
      const volta = new Date(`${item.data_volta}T00:00:00`);
      const diff = Math.round((volta - ida) / (1000 * 60 * 60 * 24));
      diariasTexto =
        diff <= 0
          ? "Bate-volta"
          : `${diff} ${diff === 1 ? "diária" : "diárias"}`;
    }
    const precoNum = Number(item.preco);
    const precoFormatado = Number.isFinite(precoNum)
      ? precoNum.toLocaleString("pt-BR", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : item.preco;
    return {
      ...item,
      embarque: detalhes.embarques || item.embarque || item.origem || "A definir",
      imagem:
        item.imagem ||
        item.imagem_url ||
        "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=600&q=80",
      organizadora:
        item.organizador_nome || item.organizadora || "Organizador Vacare",
      diarias: diariasTexto || "Várias diárias",
      categoria: detalhes.tag_categoria || item.categoria || "Excursão Vacare",
      hotel: detalhes.hospedagem || item.hotel || null,
      passeio_grupo:
        detalhes.passeio_em_grupo || item.passeio_grupo || null,
      seguro_valor:
        detalhes.seguro_viagem || item.seguro_valor || null,
      atividades:
        detalhes.o_que_faremos ||
        item.atividades ||
        item.descricao ||
        null,
      reputacao_pct:
        detalhes.avaliacoes_positivas || item.reputacao_pct || null,
      reputacao_estrelas:
        detalhes.estrelas || item.reputacao_estrelas || null,
      selo_verificacao_texto:
        detalhes.selo_verificacao_texto || null,
      preco: precoFormatado,
    };
  }

  async function carregarExcursoes(termo, offset = 0, append = false, signal = null) {
    setBuscando(true);
    setErroBusca("");
    try {
      const params = new URLSearchParams({ offset:String(offset), limit:'500' });
      if (termo.trim()) params.set('q', termo.trim());
      const { data:{session} } = await supabase.auth.getSession();
      const response = await fetch(`/api/vitrine/excursoes?${params.toString()}`, {
        signal,
        headers:session?.access_token ? { Authorization:`Bearer ${session.access_token}` } : {},
      });
      const json = await response.json();
      if (!response.ok || !json.ok) throw new Error(json.erro || 'Não foi possível carregar.');
      const normalizadas = (json.excursoes || []).map(normalizarPacote);
      setPacotes((prev) => append ? [...prev, ...normalizadas] : normalizadas);
      setTotal(json.total || 0);
      setTemMais(Boolean(json.temMais));
    } catch (error) {
      if (error.name !== 'AbortError') {
        console.error("Erro ao buscar excursoes do Supabase:", error);
        setErroBusca(error.message || 'Não foi possível carregar.');
      }
    } finally {
      setBuscando(false);
      if (!append) setLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
    carregarExcursoes("", 0, false, controller.signal);
    fetch('/api/configuracoes/home', { cache:'no-store' })
      .then((r)=>r.json())
      .then((data)=>setHeroImagemUrl(data?.hero_imagem_url || ""))
      .catch(()=>setHeroImagemUrl(""));
    return () => controller.abort();
  }, []);

  useEffect(() => {
    setContaEncerrada(new URLSearchParams(window.location.search).get('conta_encerrada') === '1');
  }, []);

  function buscarAgora() {
    ignorarDebounceRef.current = true;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    carregarExcursoes(busca, 0, false, controller.signal);
  }

  function limparBusca() {
    setBusca("");
    setPacoteSelecionado(null);
  }

  useEffect(() => {
    setPaginaAtual(1);
  }, [origemBusca, destinoBusca, adultos, criancas, busca]);

  const origemNormalizada = normalizarTextoBusca(origemBusca);
  const destinoNormalizado = normalizarTextoBusca(destinoBusca);
  const totalViajantes = Number(adultos) + Number(criancas);
  const pacotesFiltrados = pacotes.filter((p) => {
    const detalhes = p.detalhes_vitrine || {};
    const origemTexto = [
      p.origem,
      p.embarque,
      p.pontos_embarque,
      p.embarques,
      detalhes.embarques,
    ].filter(Boolean).join(' ');
    const destinoTexto = [
      p.destino,
      p.cidade_destino,
      p.titulo,
    ].filter(Boolean).join(' ');
    const origemOk = !origemNormalizada || correspondeBusca(origemTexto, origemNormalizada);
    const destinoOk = !destinoNormalizado || correspondeBusca(destinoTexto, destinoNormalizado);
    const vagasRaw = p.vagas_disponiveis;
    const vagas = vagasRaw === null || vagasRaw === undefined ? NaN : Number(vagasRaw);
    const vagasDisponiveis = Number.isFinite(vagas)
      ? vagas
      : Number(p.vagas_totais || 0);
    return origemOk && destinoOk && vagasDisponiveis >= totalViajantes;
  });
  const totalPaginas = Math.ceil(pacotesFiltrados.length / ITENS_POR_PAGINA);
  const paginaPacotes = pacotesFiltrados.slice(
    (paginaAtual - 1) * ITENS_POR_PAGINA,
    paginaAtual * ITENS_POR_PAGINA
  );

  function buscarAgoraHero() {
    document.getElementById('experiencias-disponiveis')?.scrollIntoView({
      behavior:'smooth',
      block:'start',
    });
  }

  function limparFiltrosHero() {
    setOrigemBusca("");
    setDestinoBusca("");
    setAdultos(1);
    setCriancas(0);
    setBusca("");
    setPaginaAtual(1);
  }

  function trocarPagina(novaPagina) {
    setPaginaAtual(novaPagina);
    document.getElementById('experiencias-disponiveis')?.scrollIntoView({
      behavior:'smooth',
      block:'start',
    });
  }

  async function reservarMinhaVaga() {
    if (!pacoteSelecionado?.id) return;
    const destino = `/excursoes/${pacoteSelecionado.id}?adultos=${adultos}&criancas=${criancas}`;
    const { data:{session} } = await supabase.auth.getSession();
    if (session?.user) {
      router.push(destino);
    } else {
      router.push(`/login?next=${encodeURIComponent(destino)}`);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F8F8] text-[#324855]">
      <Navbar />

      {contaEncerrada && (
        <div className="bg-emerald-50 border-b border-emerald-200 text-emerald-800 text-sm text-center py-3">
          Sua conta foi encerrada com sucesso.
        </div>
      )}

      <section className="lg:min-h-[calc(100vh-99px)] flex flex-col justify-between py-8 sm:py-10 lg:py-0">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 flex-1 flex items-center py-4 lg:py-6">
          <div className="relative w-full lg:min-h-[480px]">
            <div className={`hidden lg:block relative lg:w-[80%] lg:ml-auto lg:h-[calc(100vh-210px)] lg:min-h-[480px] lg:max-h-[680px] rounded-3xl overflow-hidden ${heroImagemUrl && !heroErro ? '' : 'bg-gradient-to-br from-[#324855] via-[#E35336] to-[#FFD0C7]'}`}>
              {heroImagemUrl && !heroErro ? (
                <img
                  src={heroImagemUrl}
                  alt="Capa da Vacare"
                  onError={()=>setHeroErro(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full" />
              )}
            </div>
            <div className="relative z-10 lg:absolute lg:left-0 lg:top-1/2 lg:-translate-y-1/2 lg:w-[390px] xl:w-[420px]">
              <div className="bg-white rounded-2xl shadow-2xl border border-gray-100 p-5 xl:p-6">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#324855]">
                  Encontre sua próxima jornada coletiva
                </h1>
                <p className="text-sm text-gray-500 mt-2">
                  Escolha de onde sai, para onde vai e quantas pessoas vão.
                </p>
                <div className="space-y-3 mt-5">
                  <div>
                    <label htmlFor="origem-home" className="block text-xs font-bold text-[#324855] mb-1.5">Saindo de</label>
                    <input id="origem-home" value={origemBusca} onChange={(e)=>setOrigemBusca(e.target.value)} placeholder="De onde você quer sair?" className="w-full border border-gray-300 rounded-xl px-3.5 py-3 text-sm focus:border-[#E35336] focus:ring-2 focus:ring-[#FFD0C7] outline-none"/>
                  </div>
                  <div>
                    <label htmlFor="destino-home" className="block text-xs font-bold text-[#324855] mb-1.5">Destino</label>
                    <input id="destino-home" value={destinoBusca} onChange={(e)=>setDestinoBusca(e.target.value)} placeholder="Para onde você quer ir?" className="w-full border border-gray-300 rounded-xl px-3.5 py-3 text-sm focus:border-[#E35336] focus:ring-2 focus:ring-[#FFD0C7] outline-none"/>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-gray-200 bg-[#F8F8F8]/60 p-3">
                      <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#324855]/80">Adultos</span>
                      <div className="flex items-center justify-between mt-2">
                        <button type="button" aria-label="Diminuir adultos" disabled={adultos<=1} onClick={()=>setAdultos((v)=>Math.max(1,v-1))} className="w-8 h-8 rounded-full border border-[#324855]/20 bg-white text-[#324855] flex items-center justify-center transition hover:border-[#E35336] hover:bg-[#FFD0C7]/35 hover:text-[#E35336] active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed">-</button>
                        <span className="text-base font-bold text-[#324855] min-w-[24px] text-center tabular-nums">{adultos}</span>
                        <button type="button" aria-label="Aumentar adultos" disabled={adultos>=20} onClick={()=>setAdultos((v)=>Math.min(20,v+1))} className="w-8 h-8 rounded-full border border-[#324855]/20 bg-white text-[#324855] flex items-center justify-center transition hover:border-[#E35336] hover:bg-[#FFD0C7]/35 hover:text-[#E35336] active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed">+</button>
                      </div>
                    </div>
                    <div className="rounded-xl border border-gray-200 bg-[#F8F8F8]/60 p-3">
                      <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#324855]/80">Crianças</span>
                      <div className="flex items-center justify-between mt-2">
                        <button type="button" aria-label="Diminuir crianças" disabled={criancas<=0} onClick={()=>setCriancas((v)=>Math.max(0,v-1))} className="w-8 h-8 rounded-full border border-[#324855]/20 bg-white text-[#324855] flex items-center justify-center transition hover:border-[#E35336] hover:bg-[#FFD0C7]/35 hover:text-[#E35336] active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed">-</button>
                        <span className="text-base font-bold text-[#324855] min-w-[24px] text-center tabular-nums">{criancas}</span>
                        <button type="button" aria-label="Aumentar crianças" disabled={criancas>=15} onClick={()=>setCriancas((v)=>Math.min(15,v+1))} className="w-8 h-8 rounded-full border border-[#324855]/20 bg-white text-[#324855] flex items-center justify-center transition hover:border-[#E35336] hover:bg-[#FFD0C7]/35 hover:text-[#E35336] active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed">+</button>
                      </div>
                    </div>
                  </div>
                  {criancas > 0 && (
                    <div className="rounded-xl bg-[#F8F8F8] border border-[#FFD0C7] px-3 py-2 text-[11px] leading-relaxed text-[#324855]/85">
                      <span className="mr-1 text-[#E35336]">i</span>
                      Crianças: consideram-se todos os menores de 16 anos. Algumas viagens podem não estar disponíveis para reservas com crianças, conforme preferência prévia do organizador.
                    </div>
                  )}
                  <button type="button" onClick={buscarAgoraHero} className="w-full bg-[#E35336] hover:bg-[#c94429] text-white font-bold py-3.5 rounded-xl">
                    Buscar
                  </button>
                  {(origemBusca || destinoBusca || adultos !== 1 || criancas !== 0) && (
                    <button type="button" onClick={limparFiltrosHero} className="w-full text-xs font-bold text-[#324855] hover:text-[#E35336]">
                      Limpar filtros
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
          <div className={`lg:hidden mt-5 rounded-3xl overflow-hidden min-h-[280px] ${heroImagemUrl && !heroErro ? '' : 'bg-gradient-to-br from-[#324855] via-[#E35336] to-[#FFD0C7]'}`}>
            {heroImagemUrl && !heroErro && <img src={heroImagemUrl} alt="Capa da Vacare" onError={()=>setHeroErro(true)} className="w-full h-[280px] object-cover"/>}
          </div>
        </div>
        <div className="pb-4 pt-2 text-center">
          <button
            type="button"
            onClick={buscarAgoraHero}
            className="group inline-flex items-center gap-2.5 px-6 py-3 rounded-full bg-white border border-[#FFD0C7] shadow-md hover:shadow-lg hover:border-[#E35336] hover:text-[#E35336] text-base sm:text-lg font-semibold text-[#324855] transition"
          >
            Conheça seu próximo destino
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="w-5 h-5 sm:w-6 sm:h-6 text-[#E35336] animate-bounce group-hover:translate-y-1 transition-transform"
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
        </div>
      </section>

      {/* Grelha de Pacotes */}
      <main id="experiencias-disponiveis" className="max-w-6xl mx-auto px-4 py-12 flex-1 w-full scroll-mt-6">
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-2xl font-bold text-[#324855]">
            Experiências Disponíveis
            <span className="text-sm font-medium text-gray-500 ml-2">
              {total === 1 ? '1 experiência encontrada' : `${total} experiências encontradas`}
            </span>
          </h3>
          {(loading || buscando) && (
            <span className="text-xs text-gray-400">
              {buscando ? "Buscando..." : "Carregando do Supabase..."}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {paginaPacotes.map((pacote, index) => (
            <div
              key={pacote.id || index}
              onClick={() => setPacoteSelecionado(pacote)}
              className="bg-white rounded-xl overflow-hidden border border-gray-200 shadow-sm hover:-translate-y-1 hover:shadow-xl transition cursor-pointer flex flex-col"
            >
              <div className="relative h-56">
                <img
                  src={
                    pacote.imagem ||
                    "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=600&q=80"
                  }
                  alt={pacote.titulo || pacote.destino}
                  className="w-full h-full object-cover"
                />
                {pacote.minhas_reservas_ativas > 0 && (
                  <span className="absolute top-3.5 right-3.5 bg-emerald-600 text-white px-3 py-1.5 rounded-full text-[11px] font-bold shadow-sm">
                    ✓ {pacote.minhas_reservas_ativas === 1
                      ? 'Reserva feita'
                      : `${pacote.minhas_reservas_ativas} reservas feitas`}
                  </span>
                )}
                <span className="absolute top-3.5 left-3.5 bg-[#324855]/90 text-white px-3 py-1.5 rounded-full text-[11px] font-semibold uppercase tracking-wide">
                  {pacote.categoria || "Excursão Vacare"}
                </span>
                <span className="absolute bottom-3.5 right-3.5 bg-[#FF7E70] text-white px-3 py-1 rounded-md text-xs font-bold">
                  {pacote.diarias || "Várias diárias"}
                </span>
              </div>
              <div className="p-5 flex-1 flex flex-col">
                <h4 className="text-xl font-bold text-[#E35336] mb-1.5">
                  {pacote.titulo || pacote.destino}
                </h4>
                <p className="text-xs text-gray-500 mb-3">
                  Embarques:{" "}
                  <strong className="text-[#324855]">{pacote.embarque}</strong>
                </p>
                <p className="text-sm text-gray-600 leading-relaxed mb-5 flex-1">
                  {pacote.descricao}
                </p>

                <div className="border-t border-gray-100 pt-4 flex items-center justify-between">
                  <div>
                    <span className="block text-[11px] font-bold text-gray-400">
                      PACOTE COMPLETO
                    </span>
                    <span className="text-2xl font-extrabold text-[#E35336]">
                      R$ {pacote.preco}
                    </span>
                  </div>
                  {erroBusca && (
                    <p className="text-sm text-red-700 text-center mt-6">{erroBusca}</p>
                  )}
                  <span className="border border-gray-300 text-[#324855] px-4 py-2 rounded-full text-xs font-bold hover:bg-gray-50">
                    Ver Detalhes
                  </span>
                </div>
                {!loading && !buscando && pacotesFiltrados.length === 0 && (
                  <div className="bg-white border border-dashed border-gray-300 rounded-2xl p-8 text-center mt-6">
                    <p className="text-sm text-gray-600">
                      Nenhuma excursão combina esses filtros. Tente alterar origem, destino ou quantidade de viajantes.
                    </p>
                  </div>
                )}
                {totalPaginas > 1 && (
                  <div className="flex flex-wrap justify-center gap-2 mt-8">
                    <button type="button" disabled={paginaAtual===1} onClick={()=>trocarPagina(paginaAtual-1)} className="px-4 py-2 rounded-lg border border-gray-200 text-[#324855] text-xs font-bold disabled:opacity-40">
                      Anterior
                    </button>
                    {Array.from({length:totalPaginas},(_,i)=>i+1).map((n)=>(
                      <button key={n} type="button" onClick={()=>trocarPagina(n)} className={`w-9 h-9 rounded-lg text-xs font-bold ${paginaAtual===n?'bg-[#E35336] text-white':'bg-white border border-gray-200 text-[#324855]'}`}>
                        {n}
                      </button>
                    ))}
                    <button type="button" disabled={paginaAtual===totalPaginas} onClick={()=>trocarPagina(paginaAtual+1)} className="px-4 py-2 rounded-lg border border-gray-200 text-[#324855] text-xs font-bold disabled:opacity-40">
                      Próxima
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </main>

      {/* Modal de Detalhes */}
      {pacoteSelecionado && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setPacoteSelecionado(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#E35336] text-white p-5 flex justify-between items-center">
              <h5 className="font-bold text-xl">
                Roteiro Detalhado:{" "}
                {pacoteSelecionado.titulo || pacoteSelecionado.destino}
              </h5>
              <button
                onClick={() => setPacoteSelecionado(null)}
                className="text-white/80 hover:text-white text-2xl leading-none cursor-pointer"
              >
                &times;
              </button>
            </div>
            {pacoteSelecionado.minhas_reservas_ativas > 0 && (
              <div className="mx-6 mt-5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-3 text-xs font-medium">
                Você já tem reserva nesta viagem. Se quiser, ainda pode reservar para outra pessoa informando os dados dela.
              </div>
            )}

            <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h6 className="font-bold text-[#324855] text-sm mb-3 uppercase">
                  Sobre a Viagem
                </h6>
                <ul className="space-y-2 text-sm text-gray-600">
                  <li>
                    <strong>Destino:</strong> {pacoteSelecionado.destino}
                  </li>
                  <li>
                    <strong>Duração:</strong> {pacoteSelecionado.diarias}
                  </li>
                  {pacoteSelecionado.hotel && (
                    <li><strong>Hospedagem:</strong> {pacoteSelecionado.hotel}</li>
                  )}
                  {pacoteSelecionado.passeio_grupo && (
                    <li><strong>Passeio em Grupo:</strong> {pacoteSelecionado.passeio_grupo}</li>
                  )}
                  {pacoteSelecionado.seguro_valor && (
                    <li>
                      <strong>Seguro Viagem Incluso:</strong>{" "}
                      <span className="font-bold text-[#324855]">
                        Cobertura até R$ {pacoteSelecionado.seguro_valor}
                      </span>
                    </li>
                  )}
                </ul>
                <hr className="my-4 border-gray-200" />
                {pacoteSelecionado.atividades && (
                  <>
                    <h6 className="font-bold text-[#324855] text-sm mb-2 uppercase">
                      O que faremos no local
                    </h6>
                    <p className="text-sm text-gray-500">
                      {pacoteSelecionado.atividades}
                    </p>
                  </>
                )}
              </div>

              <div className="md:border-l md:border-gray-200 md:pl-6 flex flex-col justify-between">
                <div>
                  <h6 className="font-bold text-[#324855] text-sm mb-3 uppercase">
                    Anfitriã / Organizadora
                  </h6>
                  {pacoteSelecionado.organizador_id ? (
                    <Link href={`/organizadores/${pacoteSelecionado.organizador_id}`} className="font-bold text-[#324855] hover:text-[#E35336] mb-2 inline-block">
                      {pacoteSelecionado.organizadora} • Ver perfil do organizador
                    </Link>
                  ) : (
                    <p className="font-bold text-[#324855] mb-2">{pacoteSelecionado.organizadora}</p>
                  )}

                  {pacoteSelecionado.reputacao_pct && (
                    <>
                      <div className="w-full bg-gray-200 h-2 rounded-full overflow-hidden mb-2">
                        <div
                          className="bg-[#FF7E70] h-full rounded-full"
                          style={{ width: pacoteSelecionado.reputacao_pct }}
                        />
                      </div>
                      <div className="flex justify-between items-center text-xs text-gray-500 mb-4">
                        <span>Avaliações Positivas: <strong>{pacoteSelecionado.reputacao_pct}</strong></span>
                        {pacoteSelecionado.reputacao_estrelas && (
                          <span className="text-amber-500">
                            {"★".repeat(Number(pacoteSelecionado.reputacao_estrelas))}
                          </span>
                        )}
                      </div>
                    </>
                  )}

                  {pacoteSelecionado.selo_verificacao_texto && (
                    <div className="p-3 rounded-lg bg-[#F8F8F8] border border-gray-200 text-xs text-gray-600">
                      {pacoteSelecionado.selo_verificacao_texto}
                    </div>
                  )}
                </div>

                <button
                  onClick={reservarMinhaVaga}
                  className="w-full mt-6 bg-[#FF7E70] hover:bg-[#e5695c] text-white font-bold py-3 rounded-lg transition shadow cursor-pointer"
                >
                  Reservar minha Vaga
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Rodapé */}
      <footer className="bg-white border-t border-gray-200 pt-10 pb-6 mt-12">
        <div className="max-w-6xl mx-auto px-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-8">
            <div>
              <h5 className="font-bold text-[#E35336] mb-3">Institucional</h5>
              <ul className="space-y-2 text-sm text-gray-600">
                <li>
                  <Link href="/termos" className="hover:text-[#E35336]">
                    Termos de Serviço
                  </Link>
                </li>
                <li>
                  <Link href="/faq" className="hover:text-[#E35336]">
                    Dúvidas Frequentes
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h5 className="font-bold text-[#E35336] mb-3">Parcerias</h5>
              <ul className="space-y-2 text-sm mb-4">
                <li>
                  <Link
                    href="/organizador"
                    className="font-bold text-[#324855] hover:text-[#E35336]"
                  >
                    + Seja um Organizador
                  </Link>
                </li>
              </ul>
              <Link
                href="/organizador/login"
                className="inline-block bg-[#324855] hover:bg-[#E35336] text-white px-4 py-2 rounded-lg text-xs font-bold transition shadow-sm"
              >
                Área de Organizadores
              </Link>
            </div>
            <div>
              <h5 className="font-bold text-[#E35336] mb-3">Atendimento</h5>
              <ul className="space-y-2 text-sm text-gray-600">
                <li>
                  <Link href="/contato" className="hover:text-[#E35336]">
                    Contato
                  </Link>
                </li>
              </ul>
            </div>
            <div className="md:text-right">
              <span className="text-2xl font-extrabold text-[#E35336]">
                Vacare
              </span>
              <p className="text-xs text-gray-500 mt-2">
                Tecnologia para aproximar pessoas e destinos com total
                segurança.
              </p>
            </div>
          </div>
          <hr className="border-gray-100 mb-4" />
          <p className="text-center text-xs text-gray-400">
            © 2026 Vacare Tech. Todos os direitos reservados.
          </p>
        </div>
      </footer>
    </div>
  );
}