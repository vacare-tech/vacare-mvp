'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import AbaPassageiros from '@/components/AbaPassageiros';
import SeletorCidade from '@/components/SeletorCidade';
import { supabase } from '@/lib/supabase';
import { buscarEstadoCpf } from '@/lib/cpfUsuario';
import { validarImagemBanner } from '@/lib/validacaoImagem';
import {
  calcularCustoTotal,
  calcularResumoFinanceiro,
  simularCenario,
} from '@/lib/magicNumber';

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

const CATEGORIAS_CUSTO = [
  { value: 'transporte', label: 'Transporte' },
  { value: 'hospedagem', label: 'Hospedagem' },
  { value: 'ingresso', label: 'Ingresso / Passeio' },
  { value: 'guia', label: 'Guia / Equipe' },
  { value: 'alimentacao', label: 'Alimentação' },
  { value: 'outros', label: 'Outros' },
];

const LABEL_CATEGORIA = Object.fromEntries(
  CATEGORIAS_CUSTO.map((c) => [c.value, c.label])
);

const BADGE_STATUS = {
  publicada: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  rascunho: 'bg-amber-50 text-amber-700 border-amber-200',
  em_analise: 'bg-amber-50 text-amber-800 border-amber-200',
  rejeitada: 'bg-red-50 text-red-700 border-red-200',
  encerrada: 'bg-gray-100 text-gray-600 border-gray-200',
};

const LABEL_STATUS = {
  publicada: 'Publicada',
  rascunho: 'Rascunho',
  em_analise: 'Em análise',
  rejeitada: 'Rejeitada',
  encerrada: 'Encerrada',
};

export default function CockpitExcursao() {
  const params = useParams();
  const router = useRouter();
  const excursaoId = Array.isArray(params?.id) ? params.id[0] : params?.id;

  const [loading, setLoading] = useState(true);
  const [modoAdmin, setModoAdmin] = useState(false);
  const [temCpf, setTemCpf] = useState(true);
  const [erroGeral, setErroGeral] = useState('');
  const [naoEncontrada, setNaoEncontrada] = useState(false);

  const [excursao, setExcursao] = useState(null);
  const [custos, setCustos] = useState([]);
  const [passageiros, setPassageiros] = useState([]);

  const [abaAtiva, setAbaAtiva] = useState('financeiro');
  const [copiado, setCopiado] = useState(false);

  // Simulador de preço (não altera o banco)
  const [precoSimuladoStr, setPrecoSimuladoStr] = useState('');

  // Formulário de novo custo
  const [custoDescricao, setCustoDescricao] = useState('');
  const [custoTipo, setCustoTipo] = useState('fixo');
  const [custoTamanhoLote, setCustoTamanhoLote] = useState('2');
  const [custoCategoria, setCustoCategoria] = useState('transporte');
  const [custoValor, setCustoValor] = useState('');
  const [salvandoCusto, setSalvandoCusto] = useState(false);
  const [erroCusto, setErroCusto] = useState('');
  const [sucessoCusto, setSucessoCusto] = useState('');
  const [removendoCustoId, setRemovendoCustoId] = useState(null);

  // Metas de precificação do organizador
  const [metaMargem, setMetaMargem] = useState(30);
  const [metaLotacao, setMetaLotacao] = useState(60);

  // Simulador de cancelamento e Plano B
  const [pagantesSimulados, setPagantesSimulados] = useState(0);
  const [simuladorInicializado, setSimuladorInicializado] = useState(false);
  const [planoBAtivo, setPlanoBAtivo] = useState(false);
  const [planoBFixoStr, setPlanoBFixoStr] = useState('');
  const [planoBVagasStr, setPlanoBVagasStr] = useState('');

  // Bloco explicativo expansível
  const [comoFuncionaAberto, setComoFuncionaAberto] = useState(false);

  // Formulário de edição da excursão
  const [editTitulo, setEditTitulo] = useState('');
  const [editOrigem, setEditOrigem] = useState('');
  const [editDestino, setEditDestino] = useState('');
  const [editDataIda, setEditDataIda] = useState('');
  const [editDataVolta, setEditDataVolta] = useState('');
  const [editPreco, setEditPreco] = useState('');
  const [editVagasTotais, setEditVagasTotais] = useState('40');
  const [editVisibilidade, setEditVisibilidade] = useState('publica');
  const [editStatus, setEditStatus] = useState('publicada');
  const [editImagemUrl, setEditImagemUrl] = useState('');
  const [bannerFile, setBannerFile] = useState(null);
  const [bannerPreview, setBannerPreview] = useState('');
  const [erroBanner, setErroBanner] = useState('');
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [editDescricao, setEditDescricao] = useState('');
  const [editDataCorte, setEditDataCorte] = useState('');
  const [editValorSinal, setEditValorSinal] = useState('');
  const [editAprovacao, setEditAprovacao] = useState('automatica');
  const [salvandoEdicao, setSalvandoEdicao] = useState(false);
  const [erroEdicao, setErroEdicao] = useState('');
  const [sucessoEdicao, setSucessoEdicao] = useState('');
  const [feedbackCorte, setFeedbackCorte] = useState(null);
  const [feedbackReenvio, setFeedbackReenvio] = useState(null);
  const [toastFeedback, setToastFeedback] = useState(null);
  const [salvandoDecisao, setSalvandoDecisao] = useState(false);
  const hoje = dataLocalIso();
  const maxDataIda = somarAnos(hoje, 2);
  const maxDataVoltaEdicao = editDataIda ? somarDias(editDataIda, 90) : '';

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
      setEditImagemUrl(data.url);
      setBannerFile(null);
    } catch (error) {
      setErroBanner(error.message || 'Não foi possível enviar o banner.');
    } finally {
      setUploadingBanner(false);
    }
  }

  useEffect(() => {
    if (!toastFeedback) return;
    const timer = setTimeout(() => setToastFeedback(null), 5000);
    return () => clearTimeout(timer);
  }, [toastFeedback]);

  function preencherFormularioEdicao(exc) {
    setEditTitulo(exc.titulo || '');
    setEditOrigem(exc.origem || '');
    setEditDestino(exc.destino || '');
    setEditDataIda(exc.data_ida ? String(exc.data_ida).split('T')[0] : '');
    setEditDataVolta(exc.data_volta ? String(exc.data_volta).split('T')[0] : '');
    setEditPreco(exc.preco !== null && exc.preco !== undefined ? String(exc.preco) : '');
    setEditVagasTotais(String(exc.vagas_totais || exc.vagas_disponiveis || 40));
    setEditVisibilidade(exc.visibilidade || 'publica');
    setEditStatus(exc.status || 'publicada');
    setEditImagemUrl(exc.imagem_url || '');
    setBannerPreview(exc.imagem_url || '');
    setEditDescricao(exc.descricao || '');
    setEditDataCorte(exc.data_corte ? String(exc.data_corte).split('T')[0] : '');
    setEditValorSinal(
      exc.valor_sinal !== null && exc.valor_sinal !== undefined
        ? String(exc.valor_sinal)
        : ''
    );
    setEditAprovacao(exc.aprovacao_passageiros || 'automatica');
  }

  useEffect(() => {
    if (!excursaoId) return;

    async function carregarCockpit() {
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
          .select('id, user_id, nome, status')
          .eq('user_id', session.user.id)
          .maybeSingle();

        // Admin usa o mesmo RPC do painel Admin para abrir qualquer excursão.
        const { data: isAdmin, error: adminError } = await supabase.rpc('is_admin');
        if (adminError) throw adminError;
        if (!isAdmin) {
          const estadoCpf = await buscarEstadoCpf(
            supabase,
            session.user.id,
            session.user.user_metadata?.cpf
          );
          setTemCpf(estadoCpf.temCpf);
          if (!estadoCpf.temCpf) {
            setErroGeral('Complete seu cadastro informando o CPF antes de gerenciar excursões.');
            setLoading(false);
            return;
          }
        }

        if (!isAdmin && (orgError || !orgData || orgData.status !== 'aprovado')) {
          router.push('/organizador/painel');
          return;
        }

        let consultaExcursao = supabase
          .from('excursoes')
          .select('*')
          .eq('id', excursaoId);
        if (!isAdmin) {
          consultaExcursao = consultaExcursao.eq('organizador_id', orgData.id);
        }
        const { data: excData, error: excError } = await consultaExcursao.maybeSingle();

        if (excError) throw excError;

        if (!excData) {
          setNaoEncontrada(true);
          return;
        }

        setExcursao(excData);
        setModoAdmin(Boolean(isAdmin && (!orgData || excData.organizador_id !== orgData.id)));
        setPrecoSimuladoStr(String(excData.preco ?? 0));
        preencherFormularioEdicao(excData);

        const [custosRes, passageirosRes] = await Promise.all([
          supabase
            .from('excursao_custos')
            .select('id, excursao_id, descricao, tipo, categoria, valor, created_at')
            .eq('excursao_id', excData.id)
            .order('created_at', { ascending: true }),
          supabase
            .from('excursao_passageiros')
            .select('*')
            .eq('excursao_id', excData.id)
            .order('created_at', { ascending: false }),
        ]);

        if (custosRes.error) throw custosRes.error;
        if (passageirosRes.error) throw passageirosRes.error;

        setCustos(custosRes.data || []);
        setPassageiros(passageirosRes.data || []);
      } catch (err) {
        console.error('Erro ao carregar cockpit da excursão:', err);
        setErroGeral('Não foi possível carregar os dados da excursão. Tente recarregar a página.');
      } finally {
        setLoading(false);
      }
    }

    carregarCockpit();
  }, [excursaoId, router]);

  async function copiarLink() {
    if (!excursao?.id) return;
    try {
      const url = `${window.location.origin}/excursoes/${excursao.id}`;
      await navigator.clipboard.writeText(url);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch (err) {
      console.error('Erro ao copiar link:', err);
    }
  }

  async function handleAdicionarCusto(e) {
    e.preventDefault();
    setErroCusto('');
    setSucessoCusto('');

    const valorNum = Number(custoValor);
    if (!custoDescricao.trim()) {
      setErroCusto('Informe a descrição do custo.');
      return;
    }
    if (!Number.isFinite(valorNum) || valorNum < 0) {
      setErroCusto('Informe um valor válido.');
      return;
    }

    setSalvandoCusto(true);
    try {
      const { data, error } = await supabase
        .from('excursao_custos')
        .insert([
          {
            excursao_id: excursao.id,
            descricao: custoDescricao.trim(),
            tipo: custoTipo,
            categoria: custoCategoria,
            valor: valorNum,
          },
        ])
        .select('id, excursao_id, descricao, tipo, categoria, valor, created_at')
        .single();

      if (error) throw error;

      setCustos((prev) => [...prev, data]);
      setCustoDescricao('');
      setCustoValor('');
      setSucessoCusto('Custo adicionado com sucesso!');
      setToastFeedback({ tipo:'sucesso', texto:'Custo adicionado com sucesso!' });
    } catch (err) {
      console.error('Erro ao adicionar custo:', err);
      setErroCusto('Não foi possível adicionar o custo. Tente novamente.');
      setToastFeedback({ tipo:'erro', texto:'Não foi possível adicionar o custo.' });
    } finally {
      setSalvandoCusto(false);
    }
  }

  async function handleRemoverCusto(custoId) {
    setRemovendoCustoId(custoId);
    setErroCusto('');
    try {
      const { error } = await supabase
        .from('excursao_custos')
        .delete()
        .eq('id', custoId);

      if (error) throw error;

      setCustos((prev) => prev.filter((c) => c.id !== custoId));
      setSucessoCusto('Custo removido com sucesso!');
      setToastFeedback({ tipo:'sucesso', texto:'Custo removido com sucesso!' });
    } catch (err) {
      console.error('Erro ao remover custo:', err);
      setErroCusto('Não foi possível remover o custo. Tente novamente.');
      setToastFeedback({ tipo:'erro', texto:'Não foi possível remover o custo.' });
    } finally {
      setRemovendoCustoId(null);
    }

  }

  async function handleReenviarAnalise() {
    setFeedbackReenvio(null);
    setErroGeral('');
    setSalvandoEdicao(true);
    try {
      let urlFinal = editImagemUrl.trim() || null;
      if (bannerFile) {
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
      const { data, error } = await supabase
        .from('excursoes')
        .update({
          status: 'em_analise',
          motivo_rejeicao: null,
          verificada: false,
          imagem_url:urlFinal,
        })
        .eq('id', excursao.id)
        .select('*')
        .single();
      if (error) throw error;
      setExcursao(data);
      setEditStatus('em_analise');
      setSucessoEdicao('Excursão reenviada para análise da equipe Vacare.');
      setFeedbackReenvio({ tipo:'sucesso', texto:'Excursão reenviada para análise.' });
      setToastFeedback({ tipo:'sucesso', texto:'Excursão reenviada para análise.' });
    } catch (err) {
      console.error('Erro ao reenviar para análise:', err);
      setErroGeral('Não foi possível reenviar para análise.');
      setFeedbackReenvio({ tipo:'erro', texto:'Não foi possível reenviar para análise.' });
      setToastFeedback({ tipo:'erro', texto:'Não foi possível reenviar para análise.' });
    } finally {
      setSalvandoEdicao(false);
    }
  }

  async function handleSalvarEdicao(e) {
    e.preventDefault();
    if (salvandoEdicao) return;
    if (excursao.status === 'rejeitada' && !modoAdmin) {
      setErroEdicao('Excursão rejeitada definitivamente não pode ser editada ou reenviada.');
      return;
    }
    setErroEdicao('');
    setSucessoEdicao('');

    const precoNum = Number(editPreco);
    const vagasNum = parseInt(editVagasTotais, 10);
    const valorSinalNum =
      editValorSinal.trim() === '' ? null : Number(editValorSinal);

    if (!editTitulo.trim() || !editOrigem.trim() || !editDestino.trim()) {
      setErroEdicao('Preencha título, origem e destino da excursão.');
      return;
    }
    if (!tituloValido(editTitulo)) {
      setErroEdicao(
        'O título deve ter 5 a 100 caracteres, ao menos 3 letras e apenas letras, números, espaços e pontuação comum.'
      );
      return;
    }
    if (!editOrigem.includes(' - ') || !editDestino.includes(' - ')) {
      setErroEdicao('Escolha origem e destino usando UF e município.');
      return;
    }
    if (!editDataIda || !editDataVolta) {
      setErroEdicao('Informe as datas de ida e volta.');
      return;
    }
    if (editDataIda > maxDataIda) {
      setErroEdicao('A data de ida pode ser no máximo 2 anos à frente.');
      return;
    }
    if (editDataVolta < editDataIda) {
      setErroEdicao('A data de volta precisa ser igual ou posterior à data de ida.');
      return;
    }
    if (diasEntre(editDataIda, editDataVolta) > 90) {
      setErroEdicao('A data de volta pode ser no máximo 90 dias após a ida.');
      return;
    }
    if (editDataCorte) {
      if (editDataCorte > editDataIda || editDataCorte > maxDataIda) {
        setErroEdicao('A data de corte deve ser até a ida e no máximo 2 anos à frente.');
        return;
      }
    }
    if (!Number.isFinite(precoNum) || precoNum <= 0) {
      setErroEdicao('Informe um preço válido maior que zero.');
      return;
    }
    if (!Number.isInteger(vagasNum) || vagasNum <= 0) {
      setErroEdicao('Informe um total de vagas válido maior que zero.');
      return;
    }
    if (
      valorSinalNum !== null &&
      (!Number.isFinite(valorSinalNum) || valorSinalNum < 0)
    ) {
      setErroEdicao('Informe um valor de sinal válido maior ou igual a zero.');
      return;
    }

    const ativosCount = passageiros.filter(
      (p) =>
        p.status_pagamento !== 'cancelado' &&
        p.status_aprovacao === 'aprovado'
    ).length;

    setSalvandoEdicao(true);
    try {
      let urlFinal = editImagemUrl.trim() || null;
      if (bannerFile) {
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
      const { data, error } = await supabase
        .from('excursoes')
        .update({
          titulo: editTitulo.trim(),
          origem: editOrigem.trim(),
          destino: editDestino.trim(),
          data_ida: editDataIda,
          data_volta: editDataVolta,
          preco: precoNum,
          vagas_totais: vagasNum,
          vagas_disponiveis: Math.max(0, vagasNum - ativosCount),
          visibilidade: editVisibilidade,
          status: editStatus,
          imagem_url: urlFinal,
          descricao: editDescricao.trim() || null,
          data_corte: editDataCorte || null,
          valor_sinal: valorSinalNum,
          aprovacao_passageiros: editAprovacao,
        })
        .eq('id', excursao.id)
        .select('*')
        .single();

      if (error) throw error;

      setExcursao(data);
      setPrecoSimuladoStr(String(data.preco));
      preencherFormularioEdicao(data);
      setSucessoEdicao('Alterações salvas com sucesso! O Magic Number foi atualizado.');
      setToastFeedback({ tipo:'sucesso', texto:'Alterações salvas com sucesso!' });
      window.scrollTo({ top:0, behavior:'smooth' });
    } catch (err) {
      console.error('Erro ao atualizar excursão:', err);
      setErroEdicao('Não foi possível salvar as alterações. Tente novamente.');
      setToastFeedback({ tipo:'erro', texto:'Não foi possível salvar as alterações.' });
    } finally {
      setSalvandoEdicao(false);
    }

  }

  async function handleDecisaoCorte(decisao) {
    if (
      decisao === 'cancelada' &&
      !window.confirm('Cancelar esta viagem? Esta ação altera a decisão de corte.')
    ) {
      return;
    }

    setErroGeral('');
    setFeedbackCorte(null);
    setSalvandoDecisao(true);
    try {
      const { data, error } = await supabase
        .from('excursoes')
        .update({ decisao_corte: decisao })
        .eq('id', excursao.id)
        .select('*')
        .single();

      if (error) throw error;
      setExcursao(data);
      setFeedbackCorte({
        tipo:'sucesso',
        texto: decisao === 'confirmada' ? 'Saída confirmada!' : 'Viagem cancelada.',
      });
      setToastFeedback({
        tipo:'sucesso',
        texto: decisao === 'confirmada' ? 'Saída confirmada!' : 'Viagem cancelada.',
      });
    } catch (err) {
      console.error('Erro ao atualizar decisão de corte:', err);
      setErroGeral('Não foi possível atualizar a decisão de corte.');
      setFeedbackCorte({ tipo:'erro', texto:'Não foi possível atualizar a decisão de corte.' });
      setToastFeedback({ tipo:'erro', texto:'Não foi possível atualizar a decisão de corte.' });
    } finally {
      setSalvandoDecisao(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8F8F8] font-sans text-[#324855]">
        <Navbar />
        <div className="flex justify-center items-center py-24">
          <p className="text-sm font-semibold text-gray-500">Carregando excursão...</p>
        </div>
      </div>
    );
  }

  if (naoEncontrada || !excursao) {
    return (
      <div className="min-h-screen bg-[#F8F8F8] font-sans text-[#324855]">
        <Navbar />
        <main className="max-w-lg mx-auto px-4 py-16">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 text-center">
            <h1 className="text-2xl font-extrabold text-[#324855] mb-3">
              Excursão não encontrada
            </h1>
            <p className="text-sm text-gray-500 mb-6">
              {erroGeral || 'Essa excursão não existe ou não pertence à sua conta de organizador.'}
            </p>
            <Link
              href="/organizador/painel"
              className="inline-block bg-[#E35336] hover:bg-[#c84126] text-white text-sm font-bold px-6 py-3 rounded-xl transition"
            >
              Voltar para o painel
            </Link>
          </div>
        </main>
      </div>
    );
  }

  // Cálculos em tempo real
  // Só passageiro aprovado e não cancelado ocupa vaga ou entra no Magic Number.
  const ativos = passageiros.filter(
    (p) =>
      p.status_pagamento !== 'cancelado' &&
      p.status_aprovacao === 'aprovado'
  );
  const solicitacoesPendentes = passageiros.filter(
    (p) =>
      p.status_pagamento !== 'cancelado' &&
      p.status_aprovacao === 'pendente'
  );
  const pagantesConfirmados = ativos.filter(
    (p) =>
      p.status_pagamento === 'sinal' ||
      p.status_pagamento === 'quitado' ||
      Number(p.valor_pago || 0) > 0
  ).length;
  const receitaRecebida = ativos.reduce((acc, p) => acc + Number(p.valor_pago || 0), 0);

  const custosFixos = custos.filter((c) => c.tipo === 'fixo');
  const custosVariaveis = custos.filter((c) => c.tipo === 'variavel');
  const custoFixo = custosFixos.reduce((acc, c) => acc + Number(c.valor || 0), 0);
  const custoVar = custosVariaveis.reduce((acc, c) => acc + Number(c.valor || 0), 0);

  const precoReal = Number(excursao.preco || 0);
  const precoSimuladoParsed = Number(precoSimuladoStr);
  const precoSimulado =
    precoSimuladoStr !== '' && Number.isFinite(precoSimuladoParsed) && precoSimuladoParsed >= 0
      ? precoSimuladoParsed
      : precoReal;
  const simulacaoAtiva = precoSimulado !== precoReal;

  const vagasTotais = Number(excursao.vagas_totais || excursao.vagas_disponiveis || 40);
  const margem = precoSimulado - custoVar;
  const temCustos = custos.length > 0;
  const magicNumber =
    temCustos && margem > 0
      ? custoFixo === 0
        ? 0
        : Math.ceil(custoFixo / margem)
      : null;

  const custoAtual = custoFixo + custoVar * ativos.length;
  const saldoAtual = receitaRecebida - custoAtual;
  const viagemPaga =
    magicNumber !== null && pagantesConfirmados >= magicNumber;
  const diasParaCorte = excursao.data_corte
    ? Math.ceil(
        (new Date(`${String(excursao.data_corte).split('T')[0]}T23:59:59`) -
          new Date()) /
          86400000
      )
    : null;
  const labelDecisaoCorte =
    excursao.decisao_corte === 'confirmada'
      ? 'Confirmada'
      : excursao.decisao_corte === 'cancelada'
      ? 'Cancelada'
      : 'Aberta';

  const cenarios = [0.7, 0.85, 1].map((pct) => {
    const pagantes = Math.round(vagasTotais * pct);
    const receitaBruta = pagantes * precoSimulado;
    const custoTotal = custoFixo + custoVar * pagantes;
    const lucroLiquido = receitaBruta - custoTotal;
    return {
      pct: Math.round(pct * 100),
      pagantes,
      receitaBruta,
      custoTotal,
      lucroLiquido,
    };
  });

  return (
    <div className="min-h-screen bg-[#F8F8F8] font-sans text-[#324855]">
      <Navbar />

      <main className="max-w-6xl mx-auto px-4 py-10">
        <Link
          href={modoAdmin ? '/admin' : '/organizador/painel'}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-500 hover:text-[#E35336] transition mb-5"
        >
          ← {modoAdmin ? 'Voltar para o painel Admin' : 'Voltar para o painel'}
        </Link>

        {modoAdmin && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mb-5 text-xs font-bold text-amber-900">
            Modo Admin Vacare — você está gerenciando uma excursão de outro organizador
          </div>
        )}

        {!modoAdmin && !temCpf && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mb-5 text-sm text-amber-900">
            Complete seu cadastro informando o CPF para gerenciar excursões.
            <Link href="/minha-conta#cpf" className="font-bold underline ml-2">Completar cadastro</Link>
          </div>
        )}

        {erroGeral && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-700 text-sm font-medium rounded-xl p-4">
            {erroGeral}
          </div>
        )}

        {/* Cabeçalho do Cockpit */}
        <header className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mb-6">
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2.5">
                <span
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                    BADGE_STATUS[excursao.status] || BADGE_STATUS.publicada
                  }`}
                >
                  {LABEL_STATUS[excursao.status] || excursao.status}
                </span>
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#F8F8F8] text-[#324855] border border-gray-200">
                  {excursao.visibilidade === 'link' ? 'Só por link' : 'Pública'}
                </span>
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#FFD0C7]/50 text-[#E35336]">
                  {ativos.length} reservas aprovadas • {pagantesConfirmados} pagantes confirmados
                </span>
                {solicitacoesPendentes.length > 0 && (
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                    {solicitacoesPendentes.length} solicitação(ões) pendente(s)
                  </span>
                )}
              </div>

              <h1 className="text-2xl md:text-3xl font-extrabold text-[#324855]">
                {excursao.titulo}
              </h1>
              <p className="text-sm text-gray-600 mt-1">
                {excursao.origem} <span className="text-[#E35336] font-bold">→</span>{' '}
                <strong className="text-[#324855]">{excursao.destino}</strong>
                <span className="mx-2 text-gray-300">•</span>
                {formatarData(excursao.data_ida)} até {formatarData(excursao.data_volta)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 md:flex-col md:items-end">
              <div className="text-left md:text-right">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-gray-400">
                  Preço atual
                </span>
                <span className="text-2xl font-extrabold text-[#E35336]">
                  {formatarMoeda(precoReal)}
                </span>
              </div>

              <button
                type="button"
                onClick={copiarLink}
                className="border border-gray-200 hover:border-[#324855] text-[#324855] text-xs font-bold py-2.5 px-4 rounded-xl transition cursor-pointer"
              >
                {copiado ? 'Copiado!' : 'Copiar link'}
              </button>
            </div>
          </div>
        </header>

        {excursao.status === 'em_analise' && (
          <section className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-6">
            <p className="text-sm font-extrabold text-amber-900">
              Em análise pela equipe Vacare.
            </p>
            <p className="text-xs text-amber-800 mt-1">
              Assim que aprovada, ela entra na vitrine com o selo Verificada.
            </p>
          </section>
        )}

        {excursao.status === 'ajustes_solicitados' && (
          <section className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-6">
            <p className="text-sm font-extrabold text-amber-900">
              Ajustes solicitados pela Vacare
            </p>
            <p className="text-xs text-amber-800 mt-1">
              Motivo: {excursao.motivo_rejeicao || 'Não informado.'}
            </p>
            <button
              type="button"
              disabled={salvandoEdicao}
              onClick={handleReenviarAnalise}
              className="mt-3 bg-amber-600 disabled:opacity-50 text-white text-xs font-bold px-4 py-2.5 rounded-xl"
            >
              {salvandoEdicao ? 'Reenviando...' : 'Corrigir e reenviar para análise'}
            </button>
            {feedbackReenvio && (
              <p className={`text-xs font-bold mt-2 ${feedbackReenvio.tipo==='sucesso'?'text-emerald-700':'text-red-700'}`}>
                {feedbackReenvio.texto}
              </p>
            )}
          </section>
        )}

        {excursao.status === 'rejeitada' && (
          <section className="bg-red-50 border border-red-200 rounded-2xl p-4 mb-6">
            <p className="text-sm font-extrabold text-red-800">
              Excursão rejeitada definitivamente
            </p>
            <p className="text-xs text-red-700 mt-1">
              Motivo: {excursao.motivo_rejeicao || 'Não informado.'}
            </p>
            <p className="text-xs text-red-700 mt-2">
              {modoAdmin
                ? 'Modo Admin: o acesso normal ao cockpit permanece disponível.'
                : 'Esta excursão não pode ser reenviada pelo organizador.'}
            </p>
          </section>
        )}

        {excursao.data_corte && (
          <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 mb-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
                Data de corte
              </p>
              <p className="text-sm font-extrabold text-[#324855] mt-1">
                {formatarData(excursao.data_corte)}
                <span className="text-xs font-semibold text-gray-500 ml-2">
                  {diasParaCorte !== null && diasParaCorte >= 0
                    ? `${diasParaCorte} ${diasParaCorte === 1 ? 'dia restante' : 'dias restantes'}`
                    : 'Prazo vencido'}
                </span>
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Sinal não reembolsável após o corte. Status atual:{' '}
                <strong className="text-[#324855]">{labelDecisaoCorte}</strong>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={salvandoDecisao || excursao.decisao_corte === 'confirmada'}
                onClick={() => handleDecisaoCorte('confirmada')}
                className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold px-4 py-2.5 rounded-xl cursor-pointer"
              >
                Confirmar saída
              </button>
              <button
                type="button"
                disabled={salvandoDecisao || excursao.decisao_corte === 'cancelada'}
                onClick={() => handleDecisaoCorte('cancelada')}
                className="border border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-50 text-xs font-bold px-4 py-2.5 rounded-xl cursor-pointer"
              >
                Cancelar viagem
              </button>
            </div>
            {feedbackCorte && (
              <p className={`text-xs font-bold mt-3 ${feedbackCorte.tipo==='sucesso'?'text-emerald-700':'text-red-700'}`}>
                {feedbackCorte.texto}
              </p>
            )}
          </section>
        )}

        {/* Navegação em 3 abas */}
        <div className="flex flex-wrap gap-2 mb-6">
          <button
            type="button"
            onClick={() => setAbaAtiva('financeiro')}
            className={`px-5 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              abaAtiva === 'financeiro'
                ? 'bg-[#324855] text-white shadow-sm'
                : 'bg-white text-gray-600 border border-gray-200 hover:border-[#324855]/40'
            }`}
          >
            Financeiro & Magic Number
          </button>

          <button
            type="button"
            onClick={() => setAbaAtiva('passageiros')}
            className={`px-5 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              abaAtiva === 'passageiros'
                ? 'bg-[#324855] text-white shadow-sm'
                : 'bg-white text-gray-600 border border-gray-200 hover:border-[#324855]/40'
            }`}
          >
            Passageiros & Cobrança ({ativos.length})
          </button>

          <button
            type="button"
            onClick={() => setAbaAtiva('dados')}
            className={`px-5 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              abaAtiva === 'dados'
                ? 'bg-[#324855] text-white shadow-sm'
                : 'bg-white text-gray-600 border border-gray-200 hover:border-[#324855]/40'
            }`}
          >
            Dados & Divulgação
          </button>
        </div>

        {/* ABA 1: FINANCEIRO & MAGIC NUMBER */}
        {abaAtiva === 'financeiro' && (
          <div className="space-y-6">
            {/* Simulador de preço discreto */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#324855] uppercase tracking-wider">
                  Simulador de precificação
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  Teste outro valor por passageiro para ver o impacto no Magic Number e no lucro sem alterar o preço publicado.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs font-bold text-gray-500 whitespace-nowrap">
                  Simular preço (R$):
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={precoSimuladoStr}
                  onChange={(e) => setPrecoSimuladoStr(e.target.value)}
                  className="w-28 border border-gray-200 rounded-xl px-3 py-2 text-sm font-bold text-[#324855] focus:outline-none focus:border-[#E35336]"
                />
                {simulacaoAtiva && (
                  <button
                    type="button"
                    onClick={() => setPrecoSimuladoStr(String(precoReal))}
                    className="text-xs font-bold text-[#E35336] hover:underline px-2 py-1 cursor-pointer"
                  >
                    Resetar
                  </button>
                )}
              </div>
            </div>

            {/* 4 Cards de KPI */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* KPI 1: Magic Number */}
              <div
                className={`rounded-2xl border shadow-sm p-5 ${
                  !temCustos
                    ? 'bg-white border-gray-100'
                    : margem <= 0 || (magicNumber !== null && magicNumber > vagasTotais)
                    ? 'bg-red-50 border-red-200'
                    : viagemPaga
                    ? 'bg-emerald-50 border-emerald-200'
                    : 'bg-[#FFD0C7]/35 border-[#E35336]/30'
                }`}
              >
                <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
                  Magic Number
                </p>
                <p className="text-3xl font-extrabold text-[#324855] mt-2">
                  {!temCustos
                    ? '—'
                    : margem <= 0
                    ? 'Inviável'
                    : `${magicNumber} ${magicNumber === 1 ? 'pagante' : 'pagantes'}`}
                </p>
                <p className="text-xs font-semibold mt-2">
                  {!temCustos ? (
                    <span className="text-gray-500">
                      Adicione custos abaixo para calcular.
                    </span>
                  ) : margem <= 0 ? (
                    <span className="text-red-700">
                      Preço menor ou igual ao custo variável.
                    </span>
                  ) : magicNumber > vagasTotais ? (
                    <span className="text-red-700">
                      Acima das {vagasTotais} vagas! Aumente o preço ou reduza custos.
                    </span>
                  ) : viagemPaga ? (
                    <span className="text-emerald-700">
                      Viagem paga! Já entrou no lucro.
                    </span>
                  ) : (
                    <span className="text-[#E35336]">
                      Faltam {Math.max(0, magicNumber - pagantesConfirmados)} pagantes confirmados para empatar.
                      {' '}Reservas atuais: {ativos.length}.
                    </span>
                  )}
                </p>
              </div>

              {/* KPI 2: Custo Fixo Total */}
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
                  Custo fixo total
                </p>
                <p className="text-3xl font-extrabold text-[#324855] mt-2">
                  {formatarMoeda(custoFixo)}
                </p>
                <p className="text-xs text-gray-500 mt-2">
                  {custosFixos.length}{' '}
                  {custosFixos.length === 1 ? 'item fixo cadastrado' : 'itens fixos cadastrados'}
                </p>
              </div>

              {/* KPI 3: Custo Variável e Margem */}
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
                  Custo variável / pessoa
                </p>
                <p className="text-3xl font-extrabold text-[#324855] mt-2">
                  {formatarMoeda(custoVar)}
                </p>
                <p
                  className={`text-xs font-semibold mt-2 ${
                    margem > 0 ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  Margem por vaga: {formatarMoeda(margem)}
                </p>
              </div>

              {/* KPI 4: Balanço Atual */}
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
                  Balanço atual
                </p>
                <p
                  className={`text-3xl font-extrabold mt-2 ${
                    saldoAtual >= 0 ? 'text-emerald-700' : 'text-[#E35336]'
                  }`}
                >
                  {formatarMoeda(saldoAtual)}
                </p>
                <p className="text-xs text-gray-500 mt-2">
                  Recebido {formatarMoeda(receitaRecebida)} vs Custo {formatarMoeda(custoAtual)}
                </p>
              </div>
            </section>

            {/* Cenários de Lotação */}
            <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-lg font-extrabold text-[#324855]">
                    Cenários de lotação
                  </h2>
                  <p className="text-xs text-gray-500">
                    Projeção considerando {vagasTotais} vagas totais e preço de{' '}
                    <strong className="text-[#324855]">{formatarMoeda(precoSimulado)}</strong>
                    {simulacaoAtiva ? ' (simulado)' : ''}.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {cenarios.map((c) => (
                  <div
                    key={c.pct}
                    className="rounded-xl border border-gray-100 bg-[#F8F8F8] p-4"
                  >
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-[#324855]">
                        {c.pct}% de lotação
                      </span>
                      <span className="text-xs font-bold bg-white border border-gray-200 px-2.5 py-0.5 rounded-full text-gray-600">
                        {c.pagantes} pagantes
                      </span>
                    </div>
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-gray-500">Receita bruta</span>
                        <span className="font-bold text-[#324855]">
                          {formatarMoeda(c.receitaBruta)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Custo total</span>
                        <span className="font-bold text-gray-600">
                          {formatarMoeda(c.custoTotal)}
                        </span>
                      </div>
                      <div className="border-t border-gray-200 pt-2 mt-2 flex justify-between text-sm">
                        <span className="font-bold text-[#324855]">Lucro líquido</span>
                        <span
                          className={`font-extrabold ${
                            c.lucroLiquido >= 0 ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {formatarMoeda(c.lucroLiquido)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Formulário + Lista de Custos */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Formulário de Novo Custo */}
              <div className="lg:col-span-5 bg-white rounded-2xl border border-gray-100 shadow-sm p-6 h-fit">
                <h2 className="text-lg font-extrabold text-[#324855] mb-1">
                  Adicionar custo
                </h2>
                <p className="text-xs text-gray-500 mb-5">
                  Lance custos fixos (ex.: fretamento do ônibus) ou variáveis por passageiro (ex.: diária de hotel, ingresso).
                </p>

                {erroCusto && (
                  <div className="mb-4 bg-red-50 border border-red-200 text-red-700 text-xs font-medium rounded-xl p-3">
                    {erroCusto}
                  </div>
                )}
                {sucessoCusto && (
                  <div className="mb-4 bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium rounded-xl p-3">
                    {sucessoCusto}
                  </div>
                )}

                <form onSubmit={handleAdicionarCusto} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                      Descrição *
                    </label>
                    <input
                      type="text"
                      required
                      value={custoDescricao}
                      onChange={(e) => setCustoDescricao(e.target.value)}
                      placeholder="Ex: Ônibus executivo 46 lugares"
                      className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#E35336]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                        Tipo *
                      </label>
                      <select
                        value={custoTipo}
                        onChange={(e) => setCustoTipo(e.target.value)}
                        className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#E35336]"
                      >
                        <option value="fixo">Fixo (total)</option>
                        <option value="variavel">Variável (por pessoa)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                        Categoria
                      </label>
                      <select
                        value={custoCategoria}
                        onChange={(e) => setCustoCategoria(e.target.value)}
                        className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#E35336]"
                      >
                        {CATEGORIAS_CUSTO.map((cat) => (
                          <option key={cat.value} value={cat.value}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                      Valor (R$) *
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      step="0.01"
                      value={custoValor}
                      onChange={(e) => setCustoValor(e.target.value)}
                      placeholder={custoTipo === 'fixo' ? 'Ex: 4500.00' : 'Ex: 120.00'}
                      className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#E35336]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={salvandoCusto}
                    className="w-full bg-[#E35336] hover:bg-[#c84126] disabled:opacity-60 text-white font-bold text-sm py-3 rounded-xl shadow-sm transition cursor-pointer"
                  >
                    {salvandoCusto ? 'Adicionando...' : '+ Adicionar custo'}
                  </button>
                  {sucessoCusto && (
                    <p className="text-xs font-bold text-emerald-700 mt-2">{sucessoCusto}</p>
                  )}
                </form>
              </div>

              {/* Lista de Custos */}
              <div className="lg:col-span-7 bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-extrabold text-[#324855]">
                    Custos cadastrados ({custos.length})
                  </h2>
                </div>

                {custos.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-gray-200 bg-[#F8F8F8] p-8 text-center">
                    <p className="text-sm font-bold text-[#324855]">
                      Nenhum custo lançado ainda
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      Adicione o transporte, hospedagem ou passeios ao lado para destravar o cálculo do Magic Number.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-gray-100">
                    {custos.map((custo) => (
                      <div
                        key={custo.id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                                custo.tipo === 'fixo'
                                  ? 'bg-[#324855]/10 text-[#324855]'
                                  : 'bg-[#FFD0C7]/60 text-[#E35336]'
                              }`}
                            >
                              {custo.tipo === 'fixo' ? 'Fixo' : 'Por passageiro'}
                            </span>
                            <span className="text-[11px] font-semibold text-gray-400">
                              {LABEL_CATEGORIA[custo.categoria] || custo.categoria}
                            </span>
                          </div>
                          <p className="text-sm font-bold text-[#324855] mt-1">
                            {custo.descricao}
                          </p>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-4">
                          <span className="text-sm font-extrabold text-[#324855]">
                            {formatarMoeda(custo.valor)}
                            {custo.tipo === 'variavel' && (
                              <span className="text-[11px] font-medium text-gray-400">
                                {' '}
                                /pessoa
                              </span>
                            )}
                          </span>
                          <button
                            type="button"
                            disabled={removendoCustoId === custo.id}
                            onClick={() => handleRemoverCusto(custo.id)}
                            className="text-xs font-bold text-red-600 hover:text-red-700 disabled:opacity-50 cursor-pointer"
                          >
                            {removendoCustoId === custo.id ? 'Removendo...' : 'Remover'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {/* ABA 2: PASSAGEIROS & COBRANÇA */}
        {abaAtiva === 'passageiros' && (
        <AbaPassageiros
            excursao={excursao}
            passageiros={passageiros}
            setPassageiros={setPassageiros}
            onVagasAtualizadas={(vagasDisp) =>
            setExcursao((prev) =>
                prev ? { ...prev, vagas_disponiveis: vagasDisp } : prev
            )
            }
        />
        )}

        {/* ABA 3: DADOS & DIVULGAÇÃO */}
        {abaAtiva === 'dados' && (
          <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 md:p-8 max-w-3xl">
            <h2 className="text-xl font-extrabold text-[#324855] mb-1">
              Editar dados da excursão
            </h2>
            <p className="text-xs text-gray-500 mb-6">
              Alterações de preço ou total de vagas atualizam automaticamente o Magic Number e os cenários de lotação.
            </p>

            {erroEdicao && (
              <div className="mb-5 bg-red-50 border border-red-200 text-red-700 text-sm font-medium rounded-xl p-4">
                {erroEdicao}
              </div>
            )}

            {sucessoEdicao && (
              <div className="mb-5 bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-medium rounded-xl p-4">
                {sucessoEdicao}
              </div>
            )}

            <form onSubmit={handleSalvarEdicao} className="space-y-5">
              <div>
                <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                  Título da excursão *
                </label>
                <input
                  type="text"
                  required
                  value={editTitulo}
                  onChange={(e) => setEditTitulo(e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#E35336]"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <SeletorCidade
                  label="Origem"
                  value={editOrigem}
                  onChange={setEditOrigem}
                  required
                />
                <SeletorCidade
                  label="Destino"
                  value={editDestino}
                  onChange={setEditDestino}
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
                    max={editDataIda && editDataIda < maxDataIda ? editDataIda : maxDataIda}
                    value={editDataCorte}
                    onChange={(e) => setEditDataCorte(e.target.value)}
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
                    value={editValorSinal}
                    onChange={(e) => setEditValorSinal(e.target.value)}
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
                    min="2025-01-01"
                    max={maxDataIda}
                    value={editDataIda}
                    onChange={(e) => setEditDataIda(e.target.value)}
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
                    min={editDataIda || undefined}
                    max={maxDataVoltaEdicao || undefined}
                    value={editDataVolta}
                    onChange={(e) => setEditDataVolta(e.target.value)}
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
                    value={editPreco}
                    onChange={(e) => setEditPreco(e.target.value)}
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
                    value={editVagasTotais}
                    onChange={(e) => setEditVagasTotais(e.target.value)}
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
                      setEditVisibilidade('publica');
                      if (excursao.visibilidade === 'link') {
                        setEditStatus('em_analise');
                      }
                    }}
                    className={`text-left p-4 rounded-xl border-2 transition cursor-pointer ${
                      editVisibilidade === 'publica'
                        ? 'border-[#E35336] bg-[#FFD0C7]/20'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <p className="font-bold text-sm text-[#324855]">Pública na vitrine</p>
                    <p className="text-xs text-gray-500 mt-1">
                      Aparece na busca pública da Vacare.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setEditVisibilidade('link')}
                    className={`text-left p-4 rounded-xl border-2 transition cursor-pointer ${
                      editVisibilidade === 'link'
                        ? 'border-[#E35336] bg-[#FFD0C7]/20'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <p className="font-bold text-sm text-[#324855]">Só por link</p>
                    <p className="text-xs text-gray-500 mt-1">
                      Oculta da vitrine pública; acessível apenas por quem tiver o link.
                    </p>
                  </button>
                </div>
                {excursao.visibilidade === 'link' &&
                  editVisibilidade === 'publica' && (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mt-3 text-xs text-amber-900">
                      Ao mudar para a vitrine pública, esta excursão será enviada para análise
                      da equipe Vacare e ficará com status "Em análise".
                    </div>
                  )}
              </div>

              {/* Aprovação de passageiros */}
              <div>
                <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-2">
                  Aprovação de passageiros
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setEditAprovacao('automatica')}
                    className={`text-left p-4 rounded-xl border-2 transition cursor-pointer ${
                      editAprovacao === 'automatica'
                        ? 'border-[#E35336] bg-[#FFD0C7]/20'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <p className="font-bold text-sm text-[#324855]">
                      Automática (vaga garantida na hora)
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      A reserva entra como aprovada e ocupa a vaga imediatamente.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditAprovacao('manual')}
                    className={`text-left p-4 rounded-xl border-2 transition cursor-pointer ${
                      editAprovacao === 'manual'
                        ? 'border-[#E35336] bg-[#FFD0C7]/20'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <p className="font-bold text-sm text-[#324855]">
                      Manual (você aprova cada passageiro)
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      A solicitação fica pendente até você aceitar ou recusar.
                    </p>
                  </button>
                </div>
              </div>

              {/* Status */}
              <div>
                <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-2">
                  Status
                </label>
                <div className="flex flex-wrap gap-2">
                  {(
                    editVisibilidade === 'link'
                      ? [
                          { id: 'publicada', label: 'Publicada' },
                          { id: 'rascunho', label: 'Rascunho' },
                          { id: 'encerrada', label: 'Encerrada' },
                        ]
                      : [
                          ...(excursao.visibilidade === 'publica' &&
                          excursao.status === 'publicada' &&
                          excursao.verificada
                            ? [{ id: 'publicada', label: 'Publicada' }]
                            : []),
                          { id: 'em_analise', label: 'Em análise' },
                          { id: 'rascunho', label: 'Rascunho' },
                          { id: 'encerrada', label: 'Encerrada' },
                        ]
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setEditStatus(st.id)}
                      className={`px-4 py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        editStatus === st.id
                          ? 'bg-[#324855] text-white border-[#324855]'
                          : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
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
                  htmlFor="banner-excursao-editar"
                  className="inline-flex items-center justify-center bg-[#E35336] hover:bg-[#c94429] text-white font-bold text-sm px-5 py-2.5 rounded-xl cursor-pointer"
                >
                  {uploadingBanner ? 'Enviando imagem...' : bannerPreview ? 'Trocar imagem' : 'Fazer upload da imagem'}
                </label>
                <input
                  id="banner-excursao-editar"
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
                      setEditImagemUrl('');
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
                  value={editDescricao}
                  onChange={(e) => setEditDescricao(e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#E35336]"
                />
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={salvandoEdicao || (excursao.status === 'rejeitada' && !modoAdmin)}
                  className="bg-[#E35336] hover:bg-[#c84126] disabled:opacity-60 text-white font-bold text-sm px-6 py-3 rounded-xl shadow-sm transition cursor-pointer"
                >
                  {salvandoEdicao ? 'Salvando...' : 'Salvar alterações'}
                </button>
              </div>
            </form>
          </section>
        )}

        {toastFeedback && (
          <div className={`fixed bottom-5 right-5 z-50 rounded-xl px-4 py-3 text-sm font-bold text-white shadow-lg ${
            toastFeedback.tipo === 'sucesso' ? 'bg-emerald-600' : 'bg-red-600'
          }`}>
            {toastFeedback.texto}
            <button type="button" onClick={()=>setToastFeedback(null)} className="ml-3">Fechar</button>
          </div>
        )}
      </main>
    </div>
  );
}