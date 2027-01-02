"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Navbar from "@/components/Navbar";
import { supabase } from "@/lib/supabase";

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
      const params = new URLSearchParams({ offset:String(offset), limit:'12' });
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
    const delay = busca.trim() ? 300 : 0;
    const timer = setTimeout(() => {
      if (ignorarDebounceRef.current) {
        ignorarDebounceRef.current = false;
        return;
      }
      carregarExcursoes(busca, 0, false, controller.signal);
    }, delay);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [busca]);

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

  const pacotesFiltrados = pacotes;

  async function reservarMinhaVaga() {
    if (!pacoteSelecionado?.id) return;
    const destino = `/excursoes/${pacoteSelecionado.id}`;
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

      {/* Hero / Caixa de Busca */}
      <section className="bg-gradient-to-br from-[#fdfbf7] to-[#f9f1e6] py-10 border-b-4 border-[#E35336]">
        <div className="max-w-5xl mx-auto px-4">
          <div className="bg-white rounded-2xl shadow-lg p-6 md:p-8 border border-[#FFD0C7]/40">
            <h2 className="text-[#E35336] font-bold text-xl md:text-2xl mb-5">
              Encontre sua próxima jornada coletiva
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              <div className="md:col-span-9">
                <label className="block text-xs font-bold text-gray-500 mb-1.5">
                  Para onde você quer ir?
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={busca}
                    onChange={(e) => {
                      ignorarDebounceRef.current = false;
                      setBusca(e.target.value);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') buscarAgora();
                    }}
                    placeholder="Pesquisar por destino, título, organizador..."
                    className="w-full border border-gray-300 rounded-lg px-3.5 py-3 pr-10 text-sm focus:outline-none focus:border-[#E35336]"
                  />
                  {busca && (
                    <button
                      type="button"
                      onClick={limparBusca}
                      aria-label="Limpar busca"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#E35336] text-xl leading-none"
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>

              <div className="md:col-span-3">
                <button
                  type="button"
                  onClick={() => {
                    limparBusca();
                  }}
                  className="w-full bg-[#E35336] hover:bg-[#c84126] text-white font-bold py-3 px-6 rounded-lg transition shadow-sm cursor-pointer"
                >
                  Limpar Filtros
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Grelha de Pacotes */}
      <main className="max-w-6xl mx-auto px-4 py-12 flex-1 w-full">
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
          {pacotesFiltrados.map((pacote, index) => (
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
                  {!loading && !buscando && pacotesFiltrados.length === 0 && (
                    <div className="bg-white border border-dashed border-gray-300 rounded-2xl p-8 text-center mt-6">
                      <p className="text-sm text-gray-600">
                        {busca.trim()
                          ? `Nenhuma excursão encontrada para "${busca.trim()}".`
                          : 'Nenhuma excursão disponível na vitrine.'}
                      </p>
                      {busca.trim() && (
                        <button type="button" onClick={limparBusca} className="text-xs font-bold text-[#E35336] mt-3">
                          Limpar busca
                        </button>
                      )}
                    </div>
                  )}
                  {erroBusca && (
                    <p className="text-sm text-red-700 text-center mt-6">{erroBusca}</p>
                  )}
                  {temMais && (
                    <div className="text-center mt-8">
                      <button
                        type="button"
                        onClick={() => {
                          const controller = new AbortController();
                          carregarExcursoes(busca, pacotes.length, true, controller.signal);
                        }}
                        disabled={buscando}
                        className="bg-[#324855] hover:bg-[#263842] disabled:opacity-50 text-white font-bold text-sm px-6 py-3 rounded-xl"
                      >
                        Carregar mais experiências
                      </button>
                    </div>
                  )}
                  <span className="border border-gray-300 text-[#324855] px-4 py-2 rounded-full text-xs font-bold hover:bg-gray-50">
                    Ver Detalhes
                  </span>
                </div>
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