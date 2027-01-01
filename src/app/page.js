"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import { supabase } from "@/lib/supabase";

const PACOTES_FALLBACK = [
  {
    id: 1,
    destino: "Ouro Preto, MG",
    categoria: "Excursão Feminina • Histórica",
    diarias: "2 diárias",
    embarque: "Belo Horizonte, Contagem",
    descricao:
      "Descubra o charme das ladeiras históricas, igrejas barrocas e a rica gastronomia mineira em uma viagem inesquecível.",
    hotel: "Pousada das Artes (Centro Histórico)",
    seguro_valor: "15.000,00",
    organizadora: "Luana Lage",
    reputacao_estrelas: 5,
    reputacao_pct: "98%",
    atividades:
      "Tour guiado pelas igrejas históricas, visita a antigas minas de ouro, jantar temático tradicional e feira de pedra sabão.",
    passeio_grupo:
      "Sim (Acompanhamento de Guia de Turismo credenciado pelo Ministério do Turismo)",
    preco: "240,00",
    imagem:
      "https://images.unsplash.com/photo-1626082929543-5bab0f090c42?w=600&q=80",
  },
  {
    id: 2,
    destino: "São Thomé das Letras, MG",
    categoria: "Ecoturismo • Misticismo",
    diarias: "3 diárias",
    embarque: "Belo Horizonte, Betim",
    descricao:
      "Jornada energética pelas cachoeiras de quartzito, grutas e o pôr do sol inesquecível na Casa da Pirâmide. Ambiente seguro.",
    hotel: "Eco-Pousada do Gnomo (Verificado)",
    seguro_valor: "10.000,00",
    organizadora: "Mariana Trips",
    reputacao_estrelas: 4,
    reputacao_pct: "95%",
    atividades:
      "Complexo da Cachoeira da Eubiose, Pôr do sol na Casa da Pirâmide, Luau feminino integrado na fogueira.",
    passeio_grupo:
      "Sim (Lotação máxima de 25 pessoas para manter o clima intimista e seguro)",
    preco: "280,00",
    imagem:
      "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=600&q=80",
  },
  {
    id: 3,
    destino: "Arraial do Cabo, RJ",
    categoria: "Praia • Lazer Feminino",
    diarias: "4 diárias",
    embarque: "Belo Horizonte, Juiz de Fora",
    descricao:
      "O Caribe brasileiro aguarda nosso bando! Passeio de escuna exclusivo, praias de águas cristalinas e momentos únicos.",
    hotel: "Hotel Mar dos Anjos (Frente Mar)",
    seguro_valor: "20.000,00",
    organizadora: "Clara Viagens",
    reputacao_estrelas: 5,
    reputacao_pct: "100%",
    atividades:
      "Passeio de Escuna privativo, Mergulho de batismo guiado, Trilhas leves pelas praias preservadas.",
    passeio_grupo:
      "Sim (Transporte em van privativa exclusiva do bando do início ao fim)",
    preco: "450,00",
    imagem:
      "https://images.unsplash.com/photo-1519046904884-53103b34b206?w=600&q=80",
  },
];

export default function Home() {
  const [origem, setOrigem] = useState("");
  const [destino, setDestino] = useState("");
  const [pacoteSelecionado, setPacoteSelecionado] = useState(null);
  const [pacotes, setPacotes] = useState(PACOTES_FALLBACK);
  const [loading, setLoading] = useState(true);
  const [contaEncerrada, setContaEncerrada] = useState(false);

  useEffect(() => {
    async function fetchExcursoes() {
      try {
        const { data, error } = await supabase
          .from("excursoes")
          .select("*")
          .eq("status", "publicada")
          .eq("visibilidade", "publica")
          .eq("verificada", true)
          .not("organizador_id", "is", null)
          .eq("reservas_pausadas", false)
          .order("data_ida", { ascending: true });

        if (!error && data && data.length > 0) {
          const normalizadas = data.map((item) => {
            let diariasTexto = item.diarias;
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
              embarque: item.embarque || item.origem || "A definir",
              imagem:
                item.imagem ||
                item.imagem_url ||
                "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=600&q=80",
              organizadora:
                item.organizadora || item.organizador_nome || "Organizador Vacare",
              diarias: diariasTexto || "Várias diárias",
              hotel: item.hotel || "A confirmar com a organizadora",
              passeio_grupo:
                item.passeio_grupo || "Sim (Grupo acompanhado pela organizadora)",
              seguro_valor: item.seguro_valor || "A consultar",
              atividades:
                item.atividades ||
                item.descricao ||
                "Consulte o roteiro completo com a organizadora.",
              preco: precoFormatado,
            };
          });

          setPacotes(normalizadas);
        }
      } catch (err) {
        console.error(
          "Erro ao buscar excursoes do Supabase, usando fallback:",
          err
        );
      } finally {
        setLoading(false);
      }
    }
    fetchExcursoes();
  }, []);

  useEffect(() => {
    setContaEncerrada(new URLSearchParams(window.location.search).get('conta_encerrada') === '1');
  }, []);

  const pacotesFiltrados = pacotes.filter((p) => {
    const matchOrigem = origem
      ? (p.embarque || "").toLowerCase().includes(origem.toLowerCase())
      : true;
    const matchDestino = destino
      ? (p.destino || "").toLowerCase().includes(destino.toLowerCase()) ||
        (p.titulo || "").toLowerCase().includes(destino.toLowerCase())
      : true;
    return matchOrigem && matchDestino;
  });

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
              <div className="md:col-span-4">
                <label className="block text-xs font-bold text-gray-500 mb-1.5">
                  Cidade de Embarque
                </label>
                <select
                  value={origem}
                  onChange={(e) => setOrigem(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3.5 py-3 text-sm focus:outline-none focus:border-[#E35336]"
                >
                  <option value="">Todas as cidades</option>
                  <option value="Belo Horizonte">Belo Horizonte, MG</option>
                  <option value="Contagem">Contagem, MG</option>
                  <option value="Betim">Betim, MG</option>
                  <option value="Juiz de Fora">Juiz de Fora, MG</option>
                </select>
              </div>

              <div className="md:col-span-5">
                <label className="block text-xs font-bold text-gray-500 mb-1.5">
                  Para onde você quer ir?
                </label>
                <input
                  type="text"
                  value={destino}
                  onChange={(e) => setDestino(e.target.value)}
                  placeholder="Ex: Ouro Preto, São Thomé, Praias..."
                  className="w-full border border-gray-300 rounded-lg px-3.5 py-3 text-sm focus:outline-none focus:border-[#E35336]"
                />
              </div>

              <div className="md:col-span-3">
                <button
                  type="button"
                  onClick={() => {
                    setOrigem("");
                    setDestino("");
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
            Experiências Disponíveis ({pacotesFiltrados.length})
          </h3>
          {loading && (
            <span className="text-xs text-gray-400">
              Carregando do Supabase...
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
                  <li>
                    <strong>Hospedagem:</strong> {pacoteSelecionado.hotel}
                  </li>
                  <li>
                    <strong>Passeio em Grupo:</strong>{" "}
                    {pacoteSelecionado.passeio_grupo}
                  </li>
                  <li>
                    <strong>Seguro Viagem Incluso:</strong>{" "}
                    <span className="font-bold text-[#324855]">
                      {pacoteSelecionado.seguro_valor === "A consultar"
                        ? "A consultar"
                        : `Cobertura até R$ ${pacoteSelecionado.seguro_valor}`}
                    </span>
                  </li>
                </ul>
                <hr className="my-4 border-gray-200" />
                <h6 className="font-bold text-[#324855] text-sm mb-2 uppercase">
                  O que faremos no local
                </h6>
                <p className="text-sm text-gray-500">
                  {pacoteSelecionado.atividades}
                </p>
              </div>

              <div className="md:border-l md:border-gray-200 md:pl-6 flex flex-col justify-between">
                <div>
                  <h6 className="font-bold text-[#324855] text-sm mb-3 uppercase">
                    Anfitriã / Organizadora
                  </h6>
                  <p className="font-bold text-[#324855] mb-2">
                    {pacoteSelecionado.organizadora}
                  </p>

                  <div className="w-full bg-gray-200 h-2 rounded-full overflow-hidden mb-2">
                    <div
                      className="bg-[#FF7E70] h-full rounded-full"
                      style={{
                        width: pacoteSelecionado.reputacao_pct || "100%",
                      }}
                    />
                  </div>
                  <div className="flex justify-between items-center text-xs text-gray-500 mb-4">
                    <span>
                      Avaliações Positivas:{" "}
                      <strong>
                        {pacoteSelecionado.reputacao_pct || "100%"}
                      </strong>
                    </span>
                    <span className="text-amber-500">
                      {"★".repeat(pacoteSelecionado.reputacao_estrelas || 5)}
                    </span>
                  </div>

                  <div className="p-3 rounded-lg bg-[#F8F8F8] border border-gray-200 text-xs text-gray-600">
                    Organizadora com identidade e histórico validados pelo
                    ecossistema Vacare Tech.
                  </div>
                </div>

                <button
                  onClick={() =>
                    alert(
                      "Inscrição simulada com sucesso! Vaga pré-reservada no bando."
                    )
                  }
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