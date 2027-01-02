'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import SeletorCidade from '@/components/SeletorCidade';
import { supabase } from '@/lib/supabase';
import { buscarEstadoCpf } from '@/lib/cpfUsuario';
import { validarImagemBanner } from '@/lib/validacaoImagem';

function dataLocalIso(data = new Date()) {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

function somarAnos(dataIso, anos) {
  const data = new Date(`${dataIso}T12:00:00`);
  data.setFullYear(data.getFullYear() + anos);
  return dataLocalIso(data);
}

function somarDias(dataIso, dias) {
  const data = new Date(`${dataIso}T12:00:00`);
  data.setDate(data.getDate() + dias);
  return dataLocalIso(data);
}

function diasEntre(inicio, fim) {
  return Math.round(
    (new Date(`${fim}T12:00:00`) - new Date(`${inicio}T12:00:00`)) / 86400000
  );
}

function tituloValido(titulo) {
  const texto = titulo.trim();
  const letras = texto.match(/[A-Za-zÀ-ÖØ-öø-ÿ]/g) || [];
  const permitido =
    /^[A-Za-zÀ-ÖØ-öø-ÿ0-9\s\-,.:\/()&+'!?]+$/u.test(texto);
  return (
    texto.length >= 5 &&
    texto.length <= 100 &&
    letras.length >= 3 &&
    permitido &&
    !/@@@|;|\[|\]|=/.test(texto)
  );
}

export default function NovaExcursao() {
  const router = useRouter();
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [org, setOrg] = useState(null);
  const [temCpf, setTemCpf] = useState(true);

  const [titulo, setTitulo] = useState('');
  const [origem, setOrigem] = useState('');
  const [destino, setDestino] = useState('');
  const [dataIda, setDataIda] = useState('');
  const [dataVolta, setDataVolta] = useState('');
  const [preco, setPreco] = useState('');
  const [vagasTotais, setVagasTotais] = useState('40');
  const [visibilidade, setVisibilidade] = useState('publica');
  const [aprovacao, setAprovacao] = useState('automatica');
  const [status, setStatus] = useState('em_analise');
  const [imagemUrl, setImagemUrl] = useState('');
  const [bannerFile, setBannerFile] = useState(null);
  const [bannerPreview, setBannerPreview] = useState('');
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [erroBanner, setErroBanner] = useState('');
  const [descricao, setDescricao] = useState('');
  const [dataCorte, setDataCorte] = useState('');
  const [valorSinal, setValorSinal] = useState('');
  const hoje = dataLocalIso();
  const maxDataIda = somarAnos(hoje, 2);
  const maxDataVolta = dataIda ? somarDias(dataIda, 90) : '';

  async function enviarBanner(file) {
    setUploadingBanner(true);
    setErroBanner('');
    try {
      const { data:{session} } = await supabase.auth.getSession();
      const form = new FormData();
      form.append('imagem', file);
      const response = await fetch('/api/upload/banner-excursao', {
        method:'POST',
        headers:{ Authorization:`Bearer ${session?.access_token || ''}` },
        body:form,
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.erro || 'Não foi possível enviar o banner.');
      setImagemUrl(data.url);
      setBannerFile(null);
    } catch (error) {
      setErroBanner(error.message || 'Não foi possível enviar o banner.');
    } finally {
      setUploadingBanner(false);
    }
  }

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
        const { data: isAdmin } = await supabase.rpc('is_admin');
        const estadoCpf = await buscarEstadoCpf(
          supabase,
          session.user.id,
          session.user.user_metadata?.cpf
        );
        setTemCpf(estadoCpf.temCpf);
        if (!isAdmin && !estadoCpf.temCpf) {
          router.push('/minha-conta#cpf');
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
    if (salvando) return;
    setErro('');

    const precoNum = Number(preco);
    const vagasNum = parseInt(vagasTotais, 10);
    const valorSinalNum = valorSinal.trim() === '' ? null : Number(valorSinal);

    if (!titulo.trim() || !origem.trim() || !destino.trim()) {
      setErro('Preencha título, origem e destino da excursão.');
      return;
    }
    if (!tituloValido(titulo)) {
      setErro(
        'O título deve ter 5 a 100 caracteres, ao menos 3 letras e apenas letras, números, espaços e pontuação comum.'
      );
      return;
    }
    if (!origem.includes(' - ') || !destino.includes(' - ')) {
      setErro('Escolha origem e destino usando UF e município.');
      return;
    }
    if (!dataIda || !dataVolta) {
      setErro('Informe as datas de ida e volta.');
      return;
    }
    if (dataIda < hoje) {
      setErro('A data de ida não pode ser anterior a hoje.');
      return;
    }
    if (dataIda > maxDataIda) {
      setErro('A data de ida pode ser no máximo 2 anos à frente.');
      return;
    }
    if (dataVolta < dataIda) {
      setErro('A data de volta precisa ser igual ou posterior à data de ida.');
      return;
    }
    if (diasEntre(dataIda, dataVolta) > 90) {
      setErro('A data de volta pode ser no máximo 90 dias após a ida.');
      return;
    }
    if (dataCorte) {
      if (dataCorte < hoje) {
        setErro('A data de corte não pode ser anterior a hoje.');
        return;
      }
      if (dataCorte > dataIda || dataCorte > maxDataIda) {
        setErro('A data de corte deve ser até a ida e no máximo 2 anos à frente.');
        return;
      }
    }
    if (dataCorte && dataCorte > '2100-12-31') {
      setErro('A data de corte não pode ser depois de 2100.');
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
      let urlFinal = imagemUrl.trim() || null;
      if (bannerFile) {
        setUploadingBanner(true);
        const { data:{session} } = await supabase.auth.getSession();
        const form = new FormData();
        form.append('imagem', bannerFile);
        const uploadResponse = await fetch('/api/upload/banner-excursao', {
          method:'POST',
          headers:{ Authorization:`Bearer ${session?.access_token || ''}` },
          body:form,
        });
        const uploadData = await uploadResponse.json();
        if (!uploadResponse.ok || !uploadData.ok) {
          throw new Error(uploadData.erro || 'Não foi possível enviar o banner.');
        }
        urlFinal = uploadData.url;
      }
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
          aprovacao_passageiros: aprovacao,
          status:
            visibilidade === 'publica'
              ? status === 'rascunho'
                ? 'rascunho'
                : 'em_analise'
              : status === 'rascunho'
              ? 'rascunho'
              : 'publicada',
          imagem_url: urlFinal,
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
      setUploadingBanner(false);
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
        {!temCpf && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-5 text-sm text-amber-900">
            Complete seu cadastro informando o CPF para criar excursões.
            <Link href="/minha-conta#cpf" className="font-bold underline ml-2">Completar cadastro</Link>
          </div>
        )}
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
              <SeletorCidade
                label="Origem"
                value={origem}
                onChange={setOrigem}
                required
              />
              <SeletorCidade
                label="Destino"
                value={destino}
                onChange={setDestino}
                required
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                  Data de corte (opcional)
                </label>
                <input
                  type="date"
                  min={hoje}
                  max={dataIda && dataIda < maxDataIda ? dataIda : maxDataIda}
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

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                  Data de ida *
                </label>
                <input
                  type="date"
                  required
                  min={hoje}
                  max={maxDataIda}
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
                  max={maxDataVolta || undefined}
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
                  onClick={() => {
                    setVisibilidade('publica');
                    setStatus('em_analise');
                  }}
                  className={`text-left p-4 rounded-xl border-2 transition cursor-pointer ${
                    visibilidade === 'publica'
                      ? 'border-[#E35336] bg-[#FFD0C7]/20'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <p className="font-bold text-sm text-[#324855]">
                    Vitrine pública (Verificada)
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    Vai para análise da equipe Vacare antes de aparecer na vitrine.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setVisibilidade('link');
                    setStatus('publicada');
                  }}
                  className={`text-left p-4 rounded-xl border-2 transition cursor-pointer ${
                    visibilidade === 'link'
                      ? 'border-[#E35336] bg-[#FFD0C7]/20'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <p className="font-bold text-sm text-[#324855]">
                    Só por link (Privada)
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    Publicada na hora com link imediato, sem verificação da Vacare.
                  </p>
                </button>
              </div>
            </div>

            {/* Automática ocupa a vaga na hora; manual espera o organizador aceitar. */}
            <div>
              <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-2">
                Aprovação de passageiros
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setAprovacao('automatica')}
                  className={`text-left p-4 rounded-xl border-2 transition cursor-pointer ${
                    aprovacao === 'automatica'
                      ? 'border-[#E35336] bg-[#FFD0C7]/20'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <p className="font-bold text-sm text-[#324855]">
                    Automática (vaga garantida na hora)
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    O passageiro entra aprovado e ocupa a vaga imediatamente.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setAprovacao('manual')}
                  className={`text-left p-4 rounded-xl border-2 transition cursor-pointer ${
                    aprovacao === 'manual'
                      ? 'border-[#E35336] bg-[#FFD0C7]/20'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <p className="font-bold text-sm text-[#324855]">
                    Manual (estilo BlaBlaCar)
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    Ideal para viagens privadas ou curadas: se o link vazar, só entra quem você aceitar.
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
                  onClick={() =>
                    setStatus(visibilidade === 'publica' ? 'em_analise' : 'publicada')
                  }
                  className={`px-4 py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    status === 'publicada'
                      ? 'bg-[#324855] text-white border-[#324855]'
                      : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
                  }`}
                >
                  {visibilidade === 'publica'
                    ? 'Enviar para análise'
                    : 'Publicar agora (Só por link)'}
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
                Banner da excursão (opcional)
              </label>
              <p className="text-xs text-gray-500 mb-2">
                Mínimo 600×400 px • JPG, PNG ou WebP até 4 MB
              </p>
              {bannerPreview && (
                <img src={bannerPreview} alt="Prévia do banner" className="w-full h-56 object-cover rounded-xl border border-gray-200 mb-3" />
              )}
              <label
                htmlFor="banner-excursao-nova"
                className="inline-flex items-center justify-center bg-[#E35336] hover:bg-[#c94429] text-white font-bold text-sm px-5 py-2.5 rounded-xl cursor-pointer"
              >
                {uploadingBanner ? 'Enviando imagem...' : bannerPreview ? 'Trocar imagem' : 'Fazer upload da imagem'}
              </label>
              <input
                id="banner-excursao-nova"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const resultado = await validarImagemBanner(file);
                  if (!resultado.ok) {
                    setErroBanner(resultado.erro);
                    return;
                  }
                  setErroBanner('');
                  setBannerFile(file);
                  setBannerPreview(URL.createObjectURL(file));
                  await enviarBanner(file);
                }}
                className="sr-only"
              />
              {bannerPreview && (
                <button
                  type="button"
                  onClick={() => {
                    setBannerFile(null);
                    setBannerPreview('');
                    setImagemUrl('');
                  }}
                  className="text-xs font-bold text-red-600 mt-2"
                >
                  Remover imagem
                </button>
              )}
              {erroBanner && <p className="text-xs text-red-700 font-bold mt-2">{erroBanner}</p>}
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
                  : visibilidade === 'publica'
                  ? 'Enviar para análise'
                  : 'Publicar agora (Só por link)'}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}