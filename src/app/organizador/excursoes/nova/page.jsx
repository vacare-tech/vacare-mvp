'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import { supabase } from '@/lib/supabase';

export default function NovaExcursao() {
  const router = useRouter();
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [org, setOrg] = useState(null);

  const [titulo, setTitulo] = useState('');
  const [origem, setOrigem] = useState('');
  const [destino, setDestino] = useState('');
  const [dataIda, setDataIda] = useState('');
  const [dataVolta, setDataVolta] = useState('');
  const [preco, setPreco] = useState('');
  const [vagasTotais, setVagasTotais] = useState('40');
  const [visibilidade, setVisibilidade] = useState('publica');
  const [status, setStatus] = useState('publicada');
  const [imagemUrl, setImagemUrl] = useState('');
  const [descricao, setDescricao] = useState('');
  const [dataCorte, setDataCorte] = useState('');
  const [valorSinal, setValorSinal] = useState('');

  useEffect(() => {
    async function verificarPermissao() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session?.user) {
          router.push('/login');
          return;
        }

        const { data: orgData, error: orgError } = await supabase
          .from('organizadores')
          .select('id, nome, status')
          .eq('user_id', session.user.id)
          .maybeSingle();

        if (orgError || !orgData || orgData.status !== 'aprovado') {
          router.push('/organizador/painel');
          return;
        }

        setOrg(orgData);
      } catch (err) {
        console.error('Erro ao validar organizador:', err);
        router.push('/organizador/painel');
      } finally {
        setLoadingAuth(false);
      }
    }

    verificarPermissao();
  }, [router]);

  async function handleSubmit(e) {
    e.preventDefault();
    setErro('');

    const precoNum = Number(preco);
    const vagasNum = parseInt(vagasTotais, 10);
    const valorSinalNum = valorSinal.trim() === '' ? null : Number(valorSinal);

    if (!titulo.trim() || !origem.trim() || !destino.trim()) {
      setErro('Preencha título, origem e destino da excursão.');
      return;
    }
    if (!dataIda || !dataVolta) {
      setErro('Informe as datas de ida e volta.');
      return;
    }
    if (dataVolta < dataIda) {
      setErro('A data de volta precisa ser igual ou posterior à data de ida.');
      return;
    }
    if (!Number.isFinite(precoNum) || precoNum <= 0) {
      setErro('Informe um preço válido maior que zero.');
      return;
    }
    if (!Number.isInteger(vagasNum) || vagasNum <= 0) {
      setErro('Informe um total de vagas válido maior que zero.');
      return;
    }
    if (
      valorSinalNum !== null &&
      (!Number.isFinite(valorSinalNum) || valorSinalNum < 0)
    ) {
      setErro('Informe um valor de sinal válido maior ou igual a zero.');
      return;
    }

    setSalvando(true);
    try {
      const { error: insertError } = await supabase.from('excursoes').insert([
        {
          organizador_id: org.id,
          organizador_nome: org.nome,
          titulo: titulo.trim(),
          origem: origem.trim(),
          destino: destino.trim(),
          data_ida: dataIda,
          data_volta: dataVolta,
          preco: precoNum,
          vagas_totais: vagasNum,
          vagas_disponiveis: vagasNum,
          visibilidade,
          status,
          imagem_url: imagemUrl.trim() || null,
          descricao: descricao.trim() || null,
          data_corte: dataCorte || null,
          valor_sinal: valorSinalNum,
        },
      ]);

      if (insertError) throw insertError;

      router.push('/organizador/painel');
    } catch (err) {
      console.error('Erro ao criar excursão:', err);
      setErro('Não foi possível salvar a excursão. Verifique os dados e tente novamente.');
    } finally {
      setSalvando(false);
    }
  }

  if (loadingAuth) {
    return (
      <div className="min-h-screen bg-[#F8F8F8] font-sans text-[#324855]">
        <Navbar />
        <div className="flex justify-center items-center py-24">
          <p className="text-sm font-semibold text-gray-500">Carregando...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F8F8] font-sans text-[#324855]">
      <Navbar />

      <main className="max-w-2xl mx-auto px-4 py-10">
        <Link
          href="/organizador/painel"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-500 hover:text-[#E35336] transition mb-6"
        >
          ← Voltar para o painel
        </Link>

        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 md:p-8">
          <h1 className="text-2xl font-extrabold text-[#324855]">Nova excursão</h1>
          <p className="text-sm text-gray-500 mt-1 mb-6">
            Cadastre os dados principais da viagem. Depois você poderá adicionar custos,
            calcular o Magic Number e gerenciar passageiros.
          </p>

          {erro && (
            <div className="mb-6 bg-red-50 border border-red-200 text-red-700 text-sm font-medium rounded-xl p-4">
              {erro}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                Título da excursão *
              </label>
              <input
                type="text"
                required
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ex: Bate-volta Arraial do Cabo - Feriado"
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#E35336]"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                  Origem *
                </label>
                <input
                  type="text"
                  required
                  value={origem}
                  onChange={(e) => setOrigem(e.target.value)}
                  placeholder="Ex: Belo Horizonte - MG"
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#E35336]"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                    Data de corte (opcional)
                  </label>
                  <input
                    type="date"
                    value={dataCorte}
                    onChange={(e) => setDataCorte(e.target.value)}
                    className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#E35336]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                    Valor do sinal (R$) (opcional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={valorSinal}
                    onChange={(e) => setValorSinal(e.target.value)}
                    placeholder="Ex: 50.00"
                    className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#E35336]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                  Destino *
                </label>
                <input
                  type="text"
                  required
                  value={destino}
                  onChange={(e) => setDestino(e.target.value)}
                  placeholder="Ex: Arraial do Cabo - RJ"
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#E35336]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                  Data de ida *
                </label>
                <input
                  type="date"
                  required
                  value={dataIda}
                  onChange={(e) => setDataIda(e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#E35336]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                  Data de volta *
                </label>
                <input
                  type="date"
                  required
                  min={dataIda || undefined}
                  value={dataVolta}
                  onChange={(e) => setDataVolta(e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#E35336]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                  Preço por passageiro (R$) *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  value={preco}
                  onChange={(e) => setPreco(e.target.value)}
                  placeholder="Ex: 350.00"
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#E35336]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                  Total de vagas *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="1"
                  value={vagasTotais}
                  onChange={(e) => setVagasTotais(e.target.value)}
                  placeholder="40"
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#E35336]"
                />
              </div>
            </div>

            {/* Visibilidade */}
            <div>
              <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-2">
                Visibilidade
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setVisibilidade('publica')}
                  className={`text-left p-4 rounded-xl border-2 transition cursor-pointer ${
                    visibilidade === 'publica'
                      ? 'border-[#E35336] bg-[#FFD0C7]/20'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <p className="font-bold text-sm text-[#324855]">Pública na vitrine</p>
                  <p className="text-xs text-gray-500 mt-1">
                    Aparece na busca da Vacare para novos viajantes descobrirem sua viagem.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setVisibilidade('link')}
                  className={`text-left p-4 rounded-xl border-2 transition cursor-pointer ${
                    visibilidade === 'link'
                      ? 'border-[#E35336] bg-[#FFD0C7]/20'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <p className="font-bold text-sm text-[#324855]">Só por link</p>
                  <p className="text-xs text-gray-500 mt-1">
                    Não aparece na vitrine pública. Ideal para usar a Vacare com seu público do WhatsApp/Instagram.
                  </p>
                </button>
              </div>
            </div>

            {/* Status inicial */}
            <div>
              <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-2">
                Status inicial
              </label>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setStatus('publicada')}
                  className={`px-4 py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    status === 'publicada'
                      ? 'bg-[#324855] text-white border-[#324855]'
                      : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
                  }`}
                >
                  Publicar agora
                </button>
                <button
                  type="button"
                  onClick={() => setStatus('rascunho')}
                  className={`px-4 py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    status === 'rascunho'
                      ? 'bg-[#324855] text-white border-[#324855]'
                      : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
                  }`}
                >
                  Salvar como rascunho
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                URL da imagem de capa (opcional)
              </label>
              <input
                type="url"
                value={imagemUrl}
                onChange={(e) => setImagemUrl(e.target.value)}
                placeholder="https://..."
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#E35336]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                Descrição / roteiro (opcional)
              </label>
              <textarea
                rows={4}
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder="Conte o que está incluso, pontos de embarque, passeios e informações importantes..."
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#E35336]"
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <Link
                href="/organizador/painel"
                className="px-5 py-3 rounded-xl text-sm font-bold text-gray-500 hover:text-[#324855] transition"
              >
                Cancelar
              </Link>
              <button
                type="submit"
                disabled={salvando}
                className="bg-[#E35336] hover:bg-[#c84126] disabled:opacity-60 text-white font-bold text-sm px-6 py-3 rounded-xl shadow-sm transition cursor-pointer"
              >
                {salvando
                  ? 'Salvando...'
                  : status === 'rascunho'
                  ? 'Salvar rascunho'
                  : 'Publicar excursão'}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}