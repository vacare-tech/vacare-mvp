'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import { supabase } from '@/lib/supabase';
import { mascararEmail } from '@/lib/mascaraEmail';
import { validarImagemHero } from '@/lib/validacaoImagem';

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

function normalizarBusca(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function pluralizar(qtd, singular, plural) {
  const quantidade = Number(qtd) || 0;
  return `${quantidade} ${quantidade === 1 ? singular : plural}`;
}

function juntarListaNatural(itens) {
  if (itens.length <= 1) return itens[0] || '';
  if (itens.length === 2) return `${itens[0]} e ${itens[1]}`;
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

function montarResumoHistorico(pendencias) {
  const itens = [];
  const excursoes = Number(pendencias?.totalExcursoesHistorico) || 0;
  const passageiros = Number(pendencias?.totalPassageirosEmExcursoes) || 0;
  const reservas = Number(pendencias?.totalReservasHistorico) || 0;
  const espera = Number(pendencias?.entradasListaEspera) || 0;
  if (excursoes > 0) {
    itens.push(pluralizar(excursoes, 'excursão no histórico', 'excursões no histórico'));
  }
  if (passageiros > 0) {
    itens.push(pluralizar(passageiros, 'passageiro ativo', 'passageiros ativos'));
  }
  if (reservas > 0) {
    itens.push(pluralizar(reservas, 'reserva no histórico', 'reservas no histórico'));
  }
  if (espera > 0) {
    itens.push(pluralizar(espera, 'entrada na lista de espera', 'entradas na lista de espera'));
  }
  if (itens.length === 0) return 'Esta conta possui histórico vinculado.';
  return `Esta conta possui ${juntarListaNatural(itens)}.`;
}

function hojeBrasilia() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function labelStatusExcursao(item, hoje) {
  if (item.status === 'em_analise') return 'Em análise';
  if (item.status === 'ajustes_solicitados') return 'Ajustes solicitados';
  if (item.status === 'rejeitada') return 'Rejeitada definitivamente';
  if (item.status === 'encerrada') return 'Encerrada';
  if (item.status === 'rascunho') return 'Rascunho';
  if (item.status === 'publicada') {
    if (item.data_volta && item.data_volta < hoje) return 'Realizada';
    if (item.visibilidade === 'link') return 'Publicada (só por link)';
    return 'Aprovada / Publicada';
  }
  return item.status || 'Sem status';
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
  const [usuarios, setUsuarios] = useState([]);
  const [resumoUsuarios, setResumoUsuarios] = useState({
    total: 0,
    organizadores: 0,
    viajantes: 0,
    ativosUltimos30Dias: 0,
  });
  const [carregandoUsuarios, setCarregandoUsuarios] = useState(false);
  const [erroUsuarios, setErroUsuarios] = useState('');
  const [avisoServiceRole, setAvisoServiceRole] = useState('');
  const [adminUserId, setAdminUserId] = useState(null);
  const [buscaUsuarios, setBuscaUsuarios] = useState('');
  const [filtroUsuarios, setFiltroUsuarios] = useState('todos');
  const [paginaUsuarios, setPaginaUsuarios] = useState(1);
  const [usuarioReset, setUsuarioReset] = useState(null);
  const [enviandoReset, setEnviandoReset] = useState(false);
  const [feedbackReset, setFeedbackReset] = useState('');
  const [usuarioExcluir, setUsuarioExcluir] = useState(null);
  const [pendenciasExcluir, setPendenciasExcluir] = useState(null);
  const [usuarioBanir, setUsuarioBanir] = useState(null);
  const [acaoConta, setAcaoConta] = useState('banir');
  const [motivoBanimento, setMotivoBanimento] = useState('');
  const [transferirExc, setTransferirExc] = useState(null);
  const [novoOrganizadorId, setNovoOrganizadorId] = useState('');
  const [retomarVendas, setRetomarVendas] = useState(false);
  const [motivoTransferencia, setMotivoTransferencia] = useState('');
  const [buscaOrganizadoresTransferencia, setBuscaOrganizadoresTransferencia] = useState('');
  const [resultadosOrganizadores, setResultadosOrganizadores] = useState([]);
  const [organizadorSelecionado, setOrganizadorSelecionado] = useState(null);
  const [carregandoOrganizadores, setCarregandoOrganizadores] = useState(false);
  const [erroOrganizadores, setErroOrganizadores] = useState('');
  const [confirmarExcluir, setConfirmarExcluir] = useState('');
  const [filtroOrganizadores, setFiltroOrganizadores] = useState('todos');
  const [buscaOrganizadores, setBuscaOrganizadores] = useState('');
  const [filtroExcursao, setFiltroExcursao] = useState('todas');
  const [buscaExcursao, setBuscaExcursao] = useState('');
  const [visibilidadeExcursao, setVisibilidadeExcursao] = useState('todas');
  const [ordenacaoExcursao, setOrdenacaoExcursao] = useState('recentes');
  const [paginaExcursao, setPaginaExcursao] = useState(1);
  const [rejeitandoId, setRejeitandoId] = useState(null);
  const [motivoRejeicao, setMotivoRejeicao] = useState('');
  const [modoFeedback, setModoFeedback] = useState('ajustes');
  const [chipsSelecionados, setChipsSelecionados] = useState([]);
  const [acaoEmCurso, setAcaoEmCurso] = useState(null);
  const [auditoria, setAuditoria] = useState([]);
  const [heroImagemUrl, setHeroImagemUrl] = useState('');
  const [heroPreview, setHeroPreview] = useState('');
  const [heroFile, setHeroFile] = useState(null);
  const [heroErro, setHeroErro] = useState('');
  const [heroLoading, setHeroLoading] = useState(false);

  const buscarOrganizadoresTransferencia = useCallback(async (termo) => {
    if (!transferirExc) return;
    setCarregandoOrganizadores(true);
    setErroOrganizadores('');
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const params = new URLSearchParams();
      if (termo.trim()) params.set('q', termo.trim());
      if (transferirExc.organizador_id) {
        params.set('excluir_id', transferirExc.organizador_id);
      }
      const response = await fetch(`/api/admin/organizadores/buscar?${params.toString()}`, {
        headers:{ Authorization:`Bearer ${session?.access_token || ''}` },
      });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        throw new Error(data.erro || 'Não foi possível buscar organizadores.');
      }
      setResultadosOrganizadores(data.organizadores || []);
    } catch (error) {
      setErroOrganizadores(error.message || 'Não foi possível buscar organizadores.');
      setResultadosOrganizadores([]);
    } finally {
      setCarregandoOrganizadores(false);
    }
  }, [transferirExc]);

  useEffect(() => {
    if (!transferirExc) return;
    setBuscaOrganizadoresTransferencia('');
    setOrganizadorSelecionado(null);
    setNovoOrganizadorId('');
    setRetomarVendas(false);
    setMotivoTransferencia('');
  }, [transferirExc?.id]);

  useEffect(() => {
    if (!transferirExc) return;
    const delay = buscaOrganizadoresTransferencia.trim() ? 250 : 0;
    const timer = setTimeout(
      () => buscarOrganizadoresTransferencia(buscaOrganizadoresTransferencia),
      delay
    );
    return () => clearTimeout(timer);
  }, [
    buscaOrganizadoresTransferencia,
    transferirExc?.id,
    buscarOrganizadoresTransferencia,
  ]);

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
        setAdminUserId(session.user.id);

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
          // O PostgREST pode limitar a 1.000 linhas por padrão.
          // Para mais de 1.000 excursões, evoluir para busca server-side/paginação.
          supabase
            .from('excursoes')
            .select('*')
            .order('created_at', { ascending: false }),
          supabase
            .from('mensagens_contato')
            .select('*')
            .order('created_at', { ascending: false }),
          carregarUsuarios(session.access_token),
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

  useEffect(() => {
    fetch('/api/configuracoes/home', { cache:'no-store' })
      .then((r)=>r.json())
      .then((data)=> {
        setHeroImagemUrl(data?.hero_imagem_url || '');
        setHeroPreview(data?.hero_imagem_url || '');
      })
      .catch(()=>setHeroErro('Não foi possível carregar a imagem atual.'));
  }, []);

  async function enviarHeroImagem() {
    if (!heroFile) return;
    setHeroLoading(true);
    setHeroErro('');
    try {
      const { data:{session} } = await supabase.auth.getSession();
      const form = new FormData();
      form.append('imagem', heroFile);
      const response = await fetch('/api/admin/configuracoes/hero-imagem', {
        method:'POST',
        headers:{ Authorization:`Bearer ${session?.access_token || ''}` },
        body:form,
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.erro || 'Não foi possível enviar.');
      setHeroImagemUrl(data.hero_imagem_url);
      setHeroPreview(data.hero_imagem_url);
      setHeroFile(null);
      setHeroErro('Imagem da tela inicial atualizada!');
    } catch (error) {
      setHeroErro(error.message || 'Não foi possível enviar.');
    } finally {
      setHeroLoading(false);
    }
  }

  async function removerHeroImagem() {
    setHeroLoading(true);
    setHeroErro('');
    try {
      const { data:{session} } = await supabase.auth.getSession();
      const response = await fetch('/api/admin/configuracoes/hero-imagem', {
        method:'DELETE',
        headers:{ Authorization:`Bearer ${session?.access_token || ''}` },
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.erro || 'Não foi possível remover.');
      setHeroImagemUrl('');
      setHeroPreview('');
      setHeroFile(null);
      setHeroErro('Imagem removida. O fundo padrão voltou.');
    } catch (error) {
      setHeroErro(error.message || 'Não foi possível remover.');
    } finally {
      setHeroLoading(false);
    }
  }

  async function carregarUsuarios(accessToken = null) {
    setCarregandoUsuarios(true);
    setErroUsuarios('');
    setAvisoServiceRole('');
    try {
      let token = accessToken;
      if (!token) {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        token = session?.access_token;
      }

      if (!token) throw new Error('Sessão inválida.');
      const response = await fetch('/api/admin/usuarios', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        if (String(data.erro || '').includes('SUPABASE_SERVICE_ROLE_KEY')) {
          setAvisoServiceRole(
            'SUPABASE_SERVICE_ROLE_KEY não está configurada. Configure a variável no .env.local e na Vercel para usar a gestão de usuários.'
          );
          return;
        }

        throw new Error(data.erro || 'Não foi possível carregar usuários.');
      }

      setUsuarios(data.usuarios || []);
      setResumoUsuarios(data.resumo || {
        total: 0,
        organizadores: 0,
        viajantes: 0,
        ativosUltimos30Dias: 0,
      });
    } catch (error) {
      console.error('Erro ao carregar usuários:', error);
      setErroUsuarios(error.message || 'Não foi possível carregar usuários.');
    } finally {
      setCarregandoUsuarios(false);
    }

  }

  async function carregarAuditoria() {
    try {
      const { data:{session} } = await supabase.auth.getSession();
      const response = await fetch('/api/admin/auditoria', {
        headers:{ Authorization:`Bearer ${session?.access_token || ''}` },
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.erro || 'Não foi possível carregar auditoria.');
      setAuditoria(data.logs || []);
    } catch (error) {
      console.error('Erro ao carregar auditoria:', error);
      setErro('Não foi possível carregar auditoria.');
    }
  }

  async function registrarAuditoriaUI(acao, alvoTipo, alvoId, motivo = null, detalhes = {}) {
    const { data:{session} } = await supabase.auth.getSession();
    const response = await fetch('/api/admin/auditoria', {
      method:'POST',
      headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${session?.access_token || ''}` },
      body:JSON.stringify({ acao, alvoTipo, alvoId, motivo, detalhes }),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      console.error('Erro ao registrar auditoria:', data.erro || response.status);
    }
  }

  async function recarregarExcursoes() {
    const { data, error } = await supabase
      .from('excursoes')
      .select('*')
      .order('created_at', { ascending:false });
    if (error) {
      console.error('Erro ao recarregar excursões:', error);
      setErro('Não foi possível atualizar a lista de excursões.');
      return;
    }
    setExcursoes(data || []);
  }

  async function recarregarAposAcao() {
    await Promise.all([
      carregarUsuarios(),
      carregarAuditoria(),
      recarregarExcursoes(),
    ]);
  }

  const pendentes = organizadores.filter((item) => item.status === 'pendente').length;
  const verificadas = excursoes.filter((item) => item.verificada).length;
  const pendentesAnalise = excursoes.filter(
    (item) => item.status === 'em_analise' && item.visibilidade === 'publica'
  ).length;

  const hoje = hojeBrasilia();

  const organizadoresFiltrados = useMemo(() => {
    const termo = normalizarBusca(buscaOrganizadores);
    return organizadores.filter((item) => {
      const matchStatus =
        filtroOrganizadores === 'todos' ||
        item.status === {
          pendentes: 'pendente',
          aprovados: 'aprovado',
          rejeitados: 'rejeitado',
        }[filtroOrganizadores];
      const texto = normalizarBusca(
        `${item.nome || ''} ${item.email || ''} ${item.cidade || ''} ${item.whatsapp || ''}`
      );
      return matchStatus && (!termo || texto.includes(termo));
    });
  }, [organizadores, filtroOrganizadores, buscaOrganizadores]);

  const excursoesBase = useMemo(() => {
    const termo = normalizarBusca(buscaExcursao);
    return excursoes.filter((item) => {
      const texto = normalizarBusca(
        `${item.titulo || ''} ${item.organizador_nome || ''} ${item.origem || ''} ${item.destino || ''}`
      );
      const matchBusca = !termo || texto.includes(termo);
      const matchVisibilidade =
        visibilidadeExcursao === 'todas' ||
        item.visibilidade === visibilidadeExcursao;
      return matchBusca && matchVisibilidade;
    });
  }, [excursoes, buscaExcursao, visibilidadeExcursao]);

  const contadoresStatus = useMemo(() => {
    const contar = (fn) => excursoesBase.filter(fn).length;
    return {
      pendentes: contar(
        (e) => e.status === 'em_analise' && e.visibilidade === 'publica'
      ),
      ajustes: contar((e) => e.status === 'ajustes_solicitados'),
      aprovadas: contar(
        (e) =>
          e.status === 'publicada' &&
          (!e.data_volta || e.data_volta >= hoje)
      ),
      realizadas: contar(
        (e) =>
          e.status === 'encerrada' ||
          (e.status === 'publicada' &&
            Boolean(e.data_volta) &&
            e.data_volta < hoje)
      ),
      rejeitadas: contar((e) => e.status === 'rejeitada'),
      rascunhos: contar((e) => e.status === 'rascunho'),
      todas: excursoesBase.length,
    };
  }, [excursoesBase, hoje]);

  const excursoesFiltradas = useMemo(() => {
    const lista = excursoesBase.filter((item) => {
      if (filtroExcursao === 'pendentes') {
        return item.status === 'em_analise' && item.visibilidade === 'publica';
      }
      if (filtroExcursao === 'ajustes') return item.status === 'ajustes_solicitados';
      if (filtroExcursao === 'aprovadas') {
        return item.status === 'publicada' &&
          (!item.data_volta || item.data_volta >= hoje);
      }
      if (filtroExcursao === 'realizadas') {
        return item.status === 'encerrada' ||
          (item.status === 'publicada' &&
            Boolean(item.data_volta) &&
            item.data_volta < hoje);
      }
      if (filtroExcursao === 'rejeitadas') return item.status === 'rejeitada';
      if (filtroExcursao === 'rascunhos') return item.status === 'rascunho';
      return true;
    });
    return [...lista].sort((a, b) => {
      if (ordenacaoExcursao === 'antigas') {
        return new Date(a.created_at || 0) - new Date(b.created_at || 0);
      }
      if (ordenacaoExcursao === 'proxima') {
        const aData = a.data_ida ? new Date(`${a.data_ida}T00:00:00`) : new Date('9999-12-31');
        const bData = b.data_ida ? new Date(`${b.data_ida}T00:00:00`) : new Date('9999-12-31');
        return aData - bData;
      }
      return new Date(b.created_at || 0) - new Date(a.created_at || 0);
    });
  }, [excursoesBase, filtroExcursao, ordenacaoExcursao, hoje]);

  useEffect(() => {
    setPaginaExcursao(1);
  }, [buscaExcursao, visibilidadeExcursao, ordenacaoExcursao, filtroExcursao]);

  const totalPaginas = Math.max(1, Math.ceil(excursoesFiltradas.length / 20));
  const paginaSeguro = Math.min(paginaExcursao, totalPaginas);
  const inicioPagina = (paginaSeguro - 1) * 20;
  const excursoesPagina = excursoesFiltradas.slice(inicioPagina, inicioPagina + 20);
  const fimPagina = Math.min(inicioPagina + 20, excursoesFiltradas.length);

  const usuariosFiltrados = useMemo(() => {
    const termo = normalizarBusca(buscaUsuarios);
    return usuarios.filter((usuario) => {
      const texto = normalizarBusca(
        `${usuario.nome || ''} ${usuario.email || ''} ${usuario.telefone || ''}`
      );
      const matchBusca = !termo || texto.includes(termo);
      const matchFiltro =
        filtroUsuarios === 'todos' ||
        (filtroUsuarios === 'organizadores' && usuario.papel === 'organizador') ||
        (filtroUsuarios === 'viajantes' && usuario.papel === 'viajante') ||
        (filtroUsuarios === 'ativos' &&
          usuario.last_sign_in_at &&
          new Date(usuario.last_sign_in_at).getTime() >=
            Date.now() - 30 * 24 * 60 * 60 * 1000) ||
        (filtroUsuarios === 'admins' && usuario.ehAdmin);
      return matchBusca && matchFiltro;
    });
  }, [usuarios, buscaUsuarios, filtroUsuarios]);

  useEffect(() => {
    setPaginaUsuarios(1);
  }, [buscaUsuarios, filtroUsuarios]);

  const totalPaginasUsuarios = Math.max(1, Math.ceil(usuariosFiltrados.length / 20));
  const paginaUsuariosSeguro = Math.min(paginaUsuarios, totalPaginasUsuarios);
  const inicioUsuarios = (paginaUsuariosSeguro - 1) * 20;
  const usuariosPagina = usuariosFiltrados.slice(inicioUsuarios, inicioUsuarios + 20);

  async function enviarResetSenha() {
    if (!usuarioReset) return;
    setEnviandoReset(true);
    setFeedbackReset('');
    setErroUsuarios('');
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const response = await fetch(`/api/admin/usuarios/${usuarioReset.id}/enviar-redefinicao-senha`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.erro || 'Não foi possível enviar o link.');
      setFeedbackReset(data.mensagem || 'Link enviado.');
    } catch (error) {
      setFeedbackReset(error.message || 'Não foi possível enviar o link.');
    } finally {
      setEnviandoReset(false);
    }
  }

  async function abrirExcluir(usuario) {
    setUsuarioExcluir(usuario);
    setConfirmarExcluir('');
    setPendenciasExcluir(null);
    const { data: { session } } = await supabase.auth.getSession();
    const response = await fetch(`/api/admin/usuarios/${usuario.id}/pendencias`, {
      headers:{ Authorization:`Bearer ${session.access_token}` },
    });
    const data = await response.json();
    if (response.ok && data.ok) setPendenciasExcluir(data.pendencias);
  }

  async function banirOuReativar() {
    if (!usuarioBanir) return;
    if (['suspender','banir'].includes(acaoConta) && !motivoBanimento.trim()) {
      setErroUsuarios('Informe o motivo.');
      return;
    }
    const { data: { session } } = await supabase.auth.getSession();
    const response = await fetch(`/api/admin/usuarios/${usuarioBanir.id}/banir`, {
      method:'POST',
      headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${session.access_token}` },
      body:JSON.stringify({ acao:acaoConta, motivo:motivoBanimento }),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      setErroUsuarios(data.erro || 'Não foi possível alterar a conta.');
      return;
    }
    setUsuarios((lista) => lista.map((u) =>
      u.id === usuarioBanir.id
        ? { ...u, statusConta:acaoConta === 'reativar' ? 'ativa' : acaoConta === 'suspender' ? 'suspensa' : 'banida', motivoBloqueio:acaoConta === 'reativar' ? '' : motivoBanimento }
        : u
    ));
    setUsuarioBanir(null);
    setMotivoBanimento('');
    await recarregarAposAcao();
  }

  async function transferirExcursao() {
    if (!transferirExc || !novoOrganizadorId) return;
    const { data: { session } } = await supabase.auth.getSession();
    const response = await fetch(`/api/admin/excursoes/${transferirExc.id}/transferir`, {
      method:'POST',
      headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${session.access_token}` },
      body:JSON.stringify({
        novoOrganizadorId,
        retomar:retomarVendas,
        preservarEstadoPausa:!transferirExc.reservas_pausadas,
        motivo:motivoTransferencia,
      }),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      setErro(data.erro || 'Não foi possível transferir.');
      return;
    }
    const pausadaFinal = data.reservas_pausadas;
    setExcursoes((lista) => lista.map((e) =>
      e.id === transferirExc.id
        ? { ...e, organizador_id:novoOrganizadorId, reservas_pausadas:pausadaFinal, motivo_pausa:pausadaFinal ? 'Transferência concluída — decisão manual sobre retomada' : null }
        : e
    ));
    setTransferirExc(null);
    setNovoOrganizadorId('');
    setOrganizadorSelecionado(null);
    setMotivoTransferencia('');
    await recarregarAposAcao();
  }

  async function apagarUsuario() {
    if (confirmarExcluir !== 'APAGAR') {
      setErroUsuarios('Digite APAGAR para confirmar.');
      return;
    }

    setSalvandoSenha(true);
    setErroUsuarios('');
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const response = await fetch(`/api/admin/usuarios/${usuarioExcluir.id}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.erro || 'Não foi possível apagar.');
      setUsuarios((lista) => lista.filter((item) => item.id !== usuarioExcluir.id));
      setResumoUsuarios((resumo) => ({
        ...resumo,
        total: Math.max(0, resumo.total - 1),
        organizadores:
          usuarioExcluir.papel === 'organizador'
            ? Math.max(0, resumo.organizadores - 1)
            : resumo.organizadores,
        viajantes:
          usuarioExcluir.papel === 'viajante'
            ? Math.max(0, resumo.viajantes - 1)
            : resumo.viajantes,
      }));
      setUsuarioExcluir(null);
      setConfirmarExcluir('');
      await recarregarAposAcao();
    } catch (error) {
      setErroUsuarios(error.message);
    } finally {
      setSalvandoSenha(false);
    }
  }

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
    await registrarAuditoriaUI(
      status === 'aprovado' ? 'aprovar_organizador' : 'rejeitar_organizador',
      'organizador', id, status === 'rejeitado' ? 'Rejeitado pelo painel' : null
    );
    setAcaoEmCurso(null);
    await recarregarAposAcao();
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
        await registrarAuditoriaUI('aprovar_excursao', 'excursao', id);
      }
      setAcaoEmCurso(null);
      await recarregarAposAcao();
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
        await registrarAuditoriaUI(
          modoFeedback === 'ajustes' ? 'solicitar_ajustes_excursao' : 'rejeitar_excursao',
          'excursao', id, motivo
        );
        setRejeitandoId(null);
        setMotivoRejeicao('');
        setChipsSelecionados([]);
      }
      setAcaoEmCurso(null);
      await recarregarAposAcao();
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
      await registrarAuditoriaUI('encerrar_excursao', 'excursao', id);
      setAcaoEmCurso(null);
      await recarregarAposAcao();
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
      await registrarAuditoriaUI('reativar_excursao', 'excursao', id);
      setAcaoEmCurso(null);
      await recarregarAposAcao();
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
    ['usuarios', 'Usuários', resumoUsuarios.total],
    ['excursoes', 'Excursões', excursoes.length],
    ['pendencias', 'Pendências (Órfãs / Pausadas)', excursoes.filter((e) => !e.organizador_id || e.reservas_pausadas).length],
    ['mensagens', 'Mensagens de contato', mensagens.length],
    ['auditoria', 'Auditoria', auditoria.length],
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

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
              Organizadores pendentes
            </p>
            <p className="text-3xl font-extrabold text-[#E35336] mt-2">{pendentes}</p>
            <p className="text-xs text-gray-500 mt-1">Aguardando análise</p>
          </div>

          <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mb-8">
            <h2 className="text-lg font-extrabold text-[#324855]">Imagem da Tela Inicial (Hero)</h2>
            <p className="text-xs text-gray-500 mt-1">
              Formato horizontal/paisagem • JPG, PNG ou WebP • até 5 MB • largura mínima recomendada 1000×500 px.
            </p>
            <div className="mt-4 rounded-2xl overflow-hidden border border-gray-200 h-52 bg-gradient-to-br from-[#324855] via-[#E35336] to-[#FFD0C7]">
              {heroPreview && <img src={heroPreview} alt="Preview do Hero" className="w-full h-full object-cover"/>}
            </div>
            <div className="flex flex-wrap gap-3 mt-4">
              <label htmlFor="hero-upload-admin" className="bg-[#E35336] hover:bg-[#c94429] text-white text-xs font-bold px-5 py-2.5 rounded-xl cursor-pointer">
                {heroImagemUrl ? 'Alterar imagem' : 'Enviar imagem'}
              </label>
              <input
                id="hero-upload-admin"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={async (e)=>{
                  const file=e.target.files?.[0];
                  if(!file)return;
                  const resultado=await validarImagemHero(file);
                  if(!resultado.ok){setHeroErro(resultado.erro);e.target.value='';return;}
                  setHeroErro('');
                  setHeroFile(file);
                  setHeroPreview(URL.createObjectURL(file));
                }}
                className="sr-only"
              />
              {heroFile && (
                <button type="button" onClick={enviarHeroImagem} disabled={heroLoading} className="bg-[#324855] text-white text-xs font-bold px-5 py-2.5 rounded-xl disabled:opacity-50">
                  {heroLoading?'Enviando...':'Salvar imagem'}
                </button>
              )}
              {heroImagemUrl && (
                <button type="button" onClick={removerHeroImagem} disabled={heroLoading} className="border border-red-200 text-red-700 text-xs font-bold px-5 py-2.5 rounded-xl disabled:opacity-50">
                  Remover / restaurar padrão
                </button>
              )}
            </div>
            {heroErro && <p className={`text-xs font-bold mt-3 ${heroErro.includes('atualizada')||heroErro.includes('removida')?'text-emerald-700':'text-red-700'}`}>{heroErro}</p>}
          </section>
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
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
              Usuários ativos / cadastrados
            </p>
            <p className="text-3xl font-extrabold text-[#E35336] mt-2">
              {resumoUsuarios.total}
            </p>
            <p className="text-xs text-gray-500 mt-1">
              {resumoUsuarios.organizadores} organizadores · {resumoUsuarios.viajantes} viajantes
            </p>
          </div>
        </div>

        <div className="flex gap-2 overflow-x-auto border-b border-gray-200 mb-6">
          {abas.map(([valor, nome, contador]) => (
            <button
              key={valor}
              onClick={() => {
                setAba(valor);
                if ((valor === 'usuarios' || valor === 'pendencias') && usuarios.length === 0 && !carregandoUsuarios) {
                  carregarUsuarios();
                }
                if (valor === 'auditoria') carregarAuditoria();
              }}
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

        {(aba === 'organizadores' || aba === 'usuarios') && (
          <section>
            <div className="bg-white border border-gray-100 rounded-2xl p-4 mb-5">
              <div className="flex flex-col md:flex-row gap-3">
                {aba === 'organizadores' && (
                <>
                <div className="relative flex-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">🔍</span>
                  <input
                    value={buscaOrganizadores}
                    onChange={(e) => setBuscaOrganizadores(e.target.value)}
                    placeholder="Buscar por nome, e-mail, cidade ou WhatsApp"
                    className="w-full border border-gray-200 rounded-xl pl-9 pr-3 py-2.5 text-sm"
                  />
                </div>
                {buscaOrganizadores && (
                  <button
                    type="button"
                    onClick={() => setBuscaOrganizadores('')}
                    className="text-xs font-bold text-[#E35336]"
                  >
                    Limpar
                  </button>
                )}
                </>
                )}

                {aba === 'usuarios' && (
                  <section className="w-full space-y-5">
                    {avisoServiceRole && (
                      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-sm text-amber-900">
                        {avisoServiceRole}
                      </div>
                    )}

                    {erroUsuarios && (
                      <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">
                        {erroUsuarios}
                      </div>
                    )}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                      {[
                        ['Total de Usuários', resumoUsuarios.total],
                        ['Organizadores', resumoUsuarios.organizadores],
                        ['Viajantes', resumoUsuarios.viajantes],
                        ['Ativos nos últimos 30 dias', resumoUsuarios.ativosUltimos30Dias],
                      ].map(([nome, valor]) => (
                        <div key={nome} className="bg-white border border-gray-100 rounded-2xl p-4">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">{nome}</p>
                          <p className="text-2xl font-extrabold text-[#324855] mt-2">{valor}</p>
                        </div>
                      ))}
                    </div>
                    <div className="bg-white border border-gray-100 rounded-2xl p-4">
                      <div className="flex flex-col md:flex-row gap-3">
                        <input
                          value={buscaUsuarios}
                          onChange={(e) => setBuscaUsuarios(e.target.value)}
                          placeholder="Buscar por nome, e-mail ou telefone"
                          className="flex-1 border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
                        />
                        {buscaUsuarios && (
                          <button type="button" onClick={() => setBuscaUsuarios('')} className="text-xs font-bold text-[#E35336]">
                            Limpar
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {[
                        ['todos', 'Todos', resumoUsuarios.total],
                        ['organizadores', 'Organizadores', resumoUsuarios.organizadores],
                        ['viajantes', 'Viajantes', resumoUsuarios.viajantes],
                        ['ativos', 'Ativos (30d)', resumoUsuarios.ativosUltimos30Dias],
                        ['admins', 'Admins', usuarios.filter((u) => u.ehAdmin).length],
                      ].map(([valor, nome, contador]) => (
                        <button
                          key={valor}
                          type="button"
                          onClick={() => setFiltroUsuarios(valor)}
                          className={`px-3 py-2 rounded-xl text-xs font-bold ${
                            filtroUsuarios === valor
                              ? 'bg-[#324855] text-white'
                              : 'bg-white border border-gray-200 text-gray-600'
                          }`}
                        >
                          {nome} ({contador})
                        </button>
                      ))}
                    </div>
                    {carregandoUsuarios && (
                      <p className="text-sm text-gray-500">Carregando usuários...</p>
                    )}
                    {!carregandoUsuarios && usuariosPagina.map((usuario) => {
                      const proprioAdmin = usuario.id === adminUserId;
                      const bloquearExcluir = usuario.ehAdmin || proprioAdmin;
                      return (
                        <article key={usuario.id} className="bg-white border border-gray-100 rounded-2xl p-5">
                          <div className="flex flex-col lg:flex-row lg:justify-between gap-4">
                            <div>
                              <div className="flex flex-wrap gap-2 items-center">
                                <h2 className="font-extrabold text-lg">{usuario.nome || 'Sem nome'}</h2>
                                {usuario.ehAdmin && (
                                  <span className="text-[10px] font-bold px-2 py-1 rounded-full bg-[#324855] text-white">
                                    Admin
                                  </span>
                                )}
                                {!usuario.ehAdmin && (
                                  <span className={`text-[10px] font-bold px-2 py-1 rounded-full ${
                                    usuario.papel === 'organizador'
                                      ? 'bg-[#FFD0C7] text-[#E35336]'
                                      : 'bg-gray-100 text-gray-600'
                                  }`}>
                                    {usuario.papel === 'organizador' ? 'Organizador' : 'Viajante'}
                                  </span>
                                )}
                                {usuario.statusConta && (
                                  <span className={`text-[10px] font-bold px-2 py-1 rounded-full ${
                                    usuario.statusConta === 'banida'
                                      ? 'bg-red-100 text-red-700'
                                      : usuario.statusConta === 'suspensa'
                                      ? 'bg-amber-100 text-amber-800'
                                      : usuario.statusConta === 'encerrada'
                                      ? 'bg-gray-200 text-gray-700'
                                      : 'bg-emerald-100 text-emerald-700'
                                  }`}>
                                    {usuario.statusConta === 'ativa' ? 'Ativa' : usuario.statusConta.charAt(0).toUpperCase() + usuario.statusConta.slice(1)}
                                  </span>
                                )}
                                {usuario.papel === 'organizador' &&
                                  usuario.statusOrganizador === 'pendente' && (
                                  <span className="text-[10px] font-bold px-2 py-1 rounded-full bg-amber-100 text-amber-800">
                                    Aprovação pendente
                                  </span>
                                )}
                                {usuario.papel === 'organizador' &&
                                  usuario.statusOrganizador === 'rejeitado' && (
                                  <span className="text-[10px] font-bold px-2 py-1 rounded-full bg-red-100 text-red-700">
                                    Cadastro rejeitado
                                  </span>
                                )}
                                {!usuario.email_confirmed_at && (
                                  <span className="text-[10px] font-bold px-2 py-1 rounded-full bg-gray-100 text-gray-600">
                                    E-mail não confirmado
                                  </span>
                                )}
                              </div>
                              <p className="text-sm text-gray-600 mt-2">{usuario.email || '-'}</p>
                              <p className="text-xs text-gray-500 mt-1">
                                Telefone: {usuario.telefone || '-'}
                              </p>
                              <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-gray-500 mt-3">
                                <span>Cadastro: {formatarDataHora(usuario.created_at)}</span>
                                <span>Último acesso: {formatarDataHora(usuario.last_sign_in_at)}</span>
                                <span>
                                  {usuario.papel === 'organizador'
                                    ? usuario.quantidadeExcursões === 0
                                      ? 'Nenhuma excursão criada'
                                      : pluralizar(
                                          usuario.quantidadeExcursões,
                                          'excursão criada',
                                          'excursões criadas'
                                        )
                                    : usuario.quantidadeReservas === 0
                                      ? 'Nenhuma reserva'
                                      : pluralizar(
                                          usuario.quantidadeReservas,
                                          'reserva',
                                          'reservas'
                                        )}
                                </span>
                              </div>
                              {(usuario.statusConta === 'suspensa' ||
                                usuario.statusConta === 'banida') &&
                                usuario.motivoBloqueio && (
                                <div className={`rounded-xl p-3 text-xs mt-3 ${
                                  usuario.statusConta === 'suspensa'
                                    ? 'bg-amber-50 text-amber-900 border border-amber-200'
                                    : 'bg-red-50 text-red-800 border border-red-200'
                                }`}>
                                  {usuario.statusConta === 'suspensa'
                                    ? 'Motivo da suspensão'
                                    : 'Motivo do banimento'}: {usuario.motivoBloqueio}
                                </div>
                              )}
                            </div>
                            <div className="flex flex-col gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setUsuarioReset(usuario);
                                  setFeedbackReset('');
                                }}
                                className="px-4 py-2 rounded-lg bg-[#324855] text-white text-xs font-bold disabled:opacity-40"
                              >
                                Enviar link de redefinição
                              </button>
                              <button
                                type="button"
                                disabled={bloquearExcluir}
                                onClick={() => {
                                  abrirExcluir(usuario);
                                }}
                                className="px-4 py-2 rounded-lg border border-red-200 text-red-700 text-xs font-bold disabled:opacity-40"
                              >
                                Apagar cadastro
                              </button>
                              {usuario.statusConta === 'ativa' && (
                                <>
                                  <button type="button" disabled={usuario.ehAdmin} onClick={() => { setUsuarioBanir(usuario); setAcaoConta('suspender'); setMotivoBanimento(''); }} className="px-4 py-2 rounded-lg border border-amber-300 text-amber-800 text-xs font-bold disabled:opacity-40">Suspender</button>
                                  <button type="button" disabled={usuario.ehAdmin} onClick={() => { setUsuarioBanir(usuario); setAcaoConta('banir'); setMotivoBanimento(''); }} className="px-4 py-2 rounded-lg border border-red-300 text-red-700 text-xs font-bold disabled:opacity-40">Banir</button>
                                </>
                              )}
                              {['suspensa','banida','encerrada'].includes(usuario.statusConta) && (
                                <button type="button" disabled={usuario.ehAdmin} onClick={() => { setUsuarioBanir(usuario); setAcaoConta('reativar'); setMotivoBanimento(''); }} className="px-4 py-2 rounded-lg border border-emerald-300 text-emerald-700 text-xs font-bold disabled:opacity-40">Reativar</button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                    {!carregandoUsuarios && usuariosPagina.length === 0 && (
                      <p className="bg-white rounded-2xl p-6 text-center text-sm text-gray-500">
                        Nenhum usuário encontrado.
                      </p>
                    )}
                    {usuariosFiltrados.length > 0 && (
                      <div className="flex flex-col sm:flex-row sm:justify-between gap-3 bg-white border border-gray-100 rounded-2xl p-4">
                        <p className="text-xs text-gray-500">
                          Mostrando {inicioUsuarios + 1}–{Math.min(inicioUsuarios + 20, usuariosFiltrados.length)} de {usuariosFiltrados.length}
                        </p>
                        <div className="flex gap-2">
                          <button type="button" disabled={paginaUsuariosSeguro <= 1} onClick={() => setPaginaUsuarios(paginaUsuariosSeguro - 1)} className="px-3 py-2 border rounded-lg text-xs font-bold disabled:opacity-40">
                            Anterior
                          </button>
                          <span className="px-3 py-2 text-xs font-bold">Página {paginaUsuariosSeguro} de {totalPaginasUsuarios}</span>
                          <button type="button" disabled={paginaUsuariosSeguro >= totalPaginasUsuarios} onClick={() => setPaginaUsuarios(paginaUsuariosSeguro + 1)} className="px-3 py-2 border rounded-lg text-xs font-bold disabled:opacity-40">
                            Próxima
                          </button>
                        </div>
                      </div>
                    )}
                  </section>
                )}
              </div>
            </div>
            {aba === 'organizadores' && (
            <>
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
            </>
            )}
            {aba === 'organizadores' && (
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
            )}
          </section>
        )}

        {aba === 'pendencias' && (
          <section className="space-y-4">
            {excursoes.filter((e) => !e.organizador_id || e.reservas_pausadas).map((item) => {
              const orgAtual = organizadores.find((o) => o.id === item.organizador_id);
              const usuarioOrg = usuarios.find((u) => u.id === orgAtual?.user_id);
              const podeRetomar =
                Boolean(item.organizador_id) &&
                orgAtual?.status === 'aprovado' &&
                usuarioOrg?.statusConta === 'ativa';
              return (
              <article key={item.id} className="bg-white border border-amber-200 rounded-2xl p-5">
                <h2 className="text-lg font-extrabold">{item.titulo}</h2>
                <p className="text-xs text-gray-500 mt-1">
                  Status: {item.status || '-'} · Data: {formatarData(item.data_ida)}
                </p>
                <p className="text-sm text-amber-900 mt-2">
                  Motivo da pausa: {item.motivo_pausa || 'Não informado.'}
                </p>
                <p className="text-xs text-gray-500 mt-2">
                  Organizador atual: <strong>{orgAtual?.nome || 'Sem organizador'}</strong>
                  {orgAtual && (
                    <> · Conta: <strong>{usuarioOrg?.statusConta || 'status desconhecido'}</strong></>
                  )}
                </p>
                <div className="flex gap-2 mt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setTransferirExc(item);
                      setNovoOrganizadorId('');
                      setRetomarVendas(false);
                      setMotivoTransferencia('');
                    }}
                    className="px-4 py-2 rounded-lg bg-[#324855] text-white text-xs font-bold"
                  >
                    Transferir titularidade
                  </button>
                  {podeRetomar && (
                    <button
                      type="button"
                      onClick={async () => {
                        const org = organizadores.find((o) => o.id === item.organizador_id);
                        if (!org) return;
                        const {
                          data: { session },
                        } = await supabase.auth.getSession();
                        const response = await fetch(`/api/admin/excursoes/${item.id}/transferir`, {
                          method:'POST',
                          headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${session.access_token}` },
                          body:JSON.stringify({ novoOrganizadorId:org.id, retomar:true, acaoRetomar:true }),
                        });
                        const data = await response.json();
                        if (!response.ok || !data.ok) {
                          setErro(data.erro || 'Não foi possível retomar reservas.');
                          return;
                        }
                        setExcursoes((lista) => lista.map((e) =>
                          e.id === item.id ? { ...e, reservas_pausadas:false, motivo_pausa:null } : e
                        ));
                        await recarregarAposAcao();
                      }}
                      className="px-4 py-2 rounded-lg border border-emerald-300 text-emerald-700 text-xs font-bold"
                    >
                      Retomar reservas
                    </button>
                  )}
                  {!podeRetomar && item.organizador_id && (
                    <p className="text-xs text-amber-800">
                      Para retomar vendas, reative o organizador ou transfira a titularidade.
                    </p>
                  )}
                  {!item.organizador_id && (
                    <p className="text-xs text-amber-800">
                      Para retomar vendas, transfira a titularidade para um organizador ativo.
                    </p>
                  )}
                </div>
              </article>
              );
            })}
            {excursoes.filter((e) => !e.organizador_id || e.reservas_pausadas).length === 0 && (
              <p className="text-sm text-gray-500">Nenhuma excursão órfã ou pausada.</p>
            )}
          </section>
        )}

        {aba === 'excursoes' && (
          <section className="space-y-4">
            <div className="bg-white border border-gray-100 rounded-2xl p-4 space-y-3">
              <div className="flex flex-col md:flex-row gap-3">
                <div className="relative flex-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">🔍</span>
                  <input
                    value={buscaExcursao}
                    onChange={(e) => setBuscaExcursao(e.target.value)}
                    placeholder="Buscar por título, organizador, origem ou destino"
                    className="w-full border border-gray-200 rounded-xl pl-9 pr-3 py-2.5 text-sm"
                  />
                </div>
                {buscaExcursao && (
                  <button
                    type="button"
                    onClick={() => setBuscaExcursao('')}
                    className="text-xs font-bold text-[#E35336]"
                  >
                    Limpar
                  </button>
                )}
                <select
                  value={visibilidadeExcursao}
                  onChange={(e) => setVisibilidadeExcursao(e.target.value)}
                  className="border border-gray-200 rounded-xl px-3 py-2.5 text-xs font-bold text-[#324855]"
                >
                  <option value="todas">Todas as visibilidades</option>
                  <option value="publica">Vitrine Pública</option>
                  <option value="link">Só por link</option>
                </select>
                <select
                  value={ordenacaoExcursao}
                  onChange={(e) => setOrdenacaoExcursao(e.target.value)}
                  className="border border-gray-200 rounded-xl px-3 py-2.5 text-xs font-bold text-[#324855]"
                >
                  <option value="recentes">Mais recentes primeiro</option>
                  <option value="proxima">Viagem mais próxima</option>
                  <option value="antigas">Mais antigas primeiro</option>
                </select>
                {(buscaExcursao ||
                  visibilidadeExcursao !== 'todas' ||
                  filtroExcursao !== 'todas' ||
                  ordenacaoExcursao !== 'recentes') && (
                  <button
                    type="button"
                    onClick={() => {
                      setBuscaExcursao('');
                      setVisibilidadeExcursao('todas');
                      setFiltroExcursao('todas');
                      setOrdenacaoExcursao('recentes');
                    }}
                    className="text-xs font-bold text-[#E35336]"
                  >
                    Limpar filtros
                  </button>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                ['pendentes', 'Pendentes de aprovação', contadoresStatus.pendentes],
                ['ajustes', 'Pendentes de ajustes', contadoresStatus.ajustes],
                ['aprovadas', 'Aprovadas / Ativas', contadoresStatus.aprovadas],
                ['realizadas', 'Realizadas / Encerradas', contadoresStatus.realizadas],
                ['rejeitadas', 'Rejeitadas', contadoresStatus.rejeitadas],
                ['rascunhos', 'Rascunhos', contadoresStatus.rascunhos],
                ['todas', 'Todas', contadoresStatus.todas],
              ].map(([valor, nome, contador]) => (
                <button
                  key={valor}
                  type="button"
                  onClick={() => setFiltroExcursao(valor)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold ${
                    filtroExcursao === valor
                      ? 'bg-[#324855] text-white'
                      : 'bg-white text-gray-600 border border-gray-200'
                  }`}
                >
                  {nome} ({contador})
                </button>
              ))}
            </div>
            {excursoesPagina.map((item) => (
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
                        {labelStatusExcursao(item, hoje)}
                      </span>
                      <span className="bg-gray-100 text-gray-600 px-2.5 py-1 rounded-full text-xs font-bold">
                        {item.visibilidade === 'link'
                          ? 'Só por link (não requer análise)'
                          : 'Vitrine Pública'}
                      </span>
                    </div>
                    {(item.status === 'ajustes_solicitados' || item.status === 'rejeitada') &&
                      item.motivo_rejeicao && (
                        <p className="text-xs text-gray-600 bg-gray-50 border border-gray-100 rounded-lg px-3 py-2 mt-3">
                          <strong className="text-[#324855]">Motivo:</strong>{' '}
                          {item.motivo_rejeicao}
                        </p>
                      )}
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
                      type="button"
                      onClick={() => {
                        setTransferirExc(item);
                        setNovoOrganizadorId('');
                        setRetomarVendas(false);
                        setMotivoTransferencia('');
                      }}
                      className="px-4 py-2 rounded-lg border border-[#324855] text-[#324855] text-xs font-bold text-center"
                    >
                      Transferir titularidade
                    </button>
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
            {excursoesFiltradas.length === 0 && (
              <div className="text-sm text-gray-500 bg-white rounded-2xl p-6 text-center">
                <p>
                  {excursoes.length === 0
                    ? 'Nenhuma excursão cadastrada.'
                    : 'Nenhuma excursão encontrada para este filtro ou busca.'}
                </p>
                {excursoes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setBuscaExcursao('');
                      setVisibilidadeExcursao('todas');
                      setFiltroExcursao('todas');
                    }}
                    className="mt-3 text-xs font-bold text-[#E35336]"
                  >
                    Ver todas
                  </button>
                )}
              </div>
            )}
            {excursoesFiltradas.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white border border-gray-100 rounded-2xl p-4">
                <p className="text-xs text-gray-500">
                  Mostrando {inicioPagina + 1}–{fimPagina} de {excursoesFiltradas.length} excursões
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={paginaSeguro <= 1}
                    onClick={() => setPaginaExcursao(paginaSeguro - 1)}
                    className="px-3 py-2 rounded-lg border border-gray-200 text-xs font-bold disabled:opacity-40"
                  >
                    Anterior
                  </button>
                  <span className="px-3 py-2 text-xs font-bold">
                    Página {paginaSeguro} de {totalPaginas}
                  </span>
                  <button
                    type="button"
                    disabled={paginaSeguro >= totalPaginas}
                    onClick={() => setPaginaExcursao(paginaSeguro + 1)}
                    className="px-3 py-2 rounded-lg border border-gray-200 text-xs font-bold disabled:opacity-40"
                  >
                    Próxima
                  </button>
                </div>
              </div>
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

        {aba === 'auditoria' && (
           <section className="space-y-3">
             {auditoria.map((log) => {
               const labels = {
                 suspender_conta:'Conta suspensa',
                 banir_conta:'Conta banida',
                 reativar_conta:'Conta reativada',
                 apagar_conta:'Conta apagada',
                 transferir_excursao:'Excursão transferida',
                 retomar_reservas:'Reservas retomadas',
                 aprovar_organizador:'Organizador aprovado',
                 rejeitar_organizador:'Organizador rejeitado',
                 aprovar_excursao:'Excursão aprovada',
                 rejeitar_excursao:'Excursão rejeitada',
                 solicitar_ajustes_excursao:'Ajustes solicitados',
               };
               return (
                 <article key={log.id} className="bg-white border border-gray-100 rounded-2xl p-4">
                   <div className="flex flex-wrap items-center gap-2">
                     <span className="bg-[#324855]/10 text-[#324855] text-[10px] font-bold px-2.5 py-1 rounded-full">
                       {labels[log.acao] || log.acao}
                     </span>
                     <span className="text-xs text-gray-500">{formatarDataHora(log.criado_em)}</span>
                   </div>
                   <p className="text-sm font-bold text-[#324855] mt-2">
                     Executado por: {log.admin_nome || 'Admin'}
                     {log.admin_email ? ` (${log.admin_email})` : ''}
                   </p>
                   <p className="text-xs text-gray-600 mt-1">
                     Alvo: {log.alvo_nome || log.alvo_id}
                   </p>
                   {log.motivo && <p className="text-xs text-gray-600 mt-1">Motivo: {log.motivo}</p>}
                 </article>
               );
             })}
             {auditoria.length === 0 && (
               <p className="text-sm text-gray-500 bg-white rounded-2xl p-6 text-center">
                 Nenhum registro de auditoria ainda.
               </p>
             )}
           </section>
        )}

        {usuarioReset && (
          <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl p-6 max-w-md w-full">
              <h2 className="text-xl font-extrabold">Enviar link de redefinição</h2>
              <p className="text-sm text-gray-500 mt-2">
                Usuário: <strong>{usuarioReset.nome}</strong>
              </p>
              <p className="text-sm text-gray-600 mt-3">
                Será enviado um link diretamente para o e-mail cadastrado:
                <strong> {mascararEmail(usuarioReset.email)}</strong>.
                O administrador não terá acesso à senha do usuário.
              </p>
              {feedbackReset && (
                <p className={`text-xs font-bold mt-3 ${feedbackReset.includes('enviado') ? 'text-emerald-700' : 'text-red-700'}`}>
                  {feedbackReset}
                </p>
              )}
              <div className="flex justify-end gap-2 mt-5">
                <button
                  type="button"
                  onClick={() => {
                    setUsuarioReset(null);
                    setFeedbackReset('');
                  }}
                  className="px-4 py-2 rounded-lg border border-gray-200 text-xs font-bold"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={enviandoReset}
                  onClick={enviarResetSenha}
                  className="px-4 py-2 rounded-lg bg-[#E35336] text-white text-xs font-bold disabled:opacity-50"
                >
                  {enviandoReset ? 'Enviando...' : 'Enviar link'}
                </button>
              </div>
            </div>
          </div>
        )}

        {usuarioExcluir && (
          <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl p-6 max-w-md w-full">
              <h2 className="text-xl font-extrabold text-red-700">Apagar cadastro permanentemente</h2>
              {!pendenciasExcluir ? (
                <p className="text-sm text-gray-500 mt-4">Carregando histórico e pendências...</p>
              ) : pendenciasExcluir.possuiHistoricoPassado ||
                pendenciasExcluir.possuiBloqueioEncerramento ? (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4 mt-4 text-sm text-red-800">
                  <h3 className="font-extrabold text-base">Exclusão definitiva bloqueada</h3>
                  <p className="mt-2">{montarResumoHistorico(pendenciasExcluir)}</p>
                  <p className="mt-3">
                    Por segurança e auditoria, contas com excursões ou reservas vinculadas não podem ser apagadas.
                    Para restringir o acesso, use <strong>Suspender</strong> ou <strong>Banir</strong> na lista de usuários — e, se precisar,
                    transfira a titularidade das excursões na aba Excursões ou Pendências.
                  </p>
                </div>
              ) : (
                <>
                  <p className="text-sm text-gray-600 mt-3">
                    Esta conta não possui excursões nem reservas vinculadas e pode ser removida permanentemente.
                  </p>
                  <p className="text-sm font-bold mt-4">
                    Digite <strong>APAGAR</strong> para confirmar:
                  </p>
                  <input
                    value={confirmarExcluir}
                    onChange={(e) => setConfirmarExcluir(e.target.value)}
                    className="w-full border border-red-200 rounded-xl px-3 py-3 mt-2 text-sm"
                  />
                </>
              )}
              <div className="flex justify-end gap-2 mt-5">
                {pendenciasExcluir &&
                  (pendenciasExcluir.possuiHistoricoPassado ||
                    pendenciasExcluir.possuiBloqueioEncerramento) ? (
                  <button
                    type="button"
                    onClick={() => {
                      setUsuarioExcluir(null);
                      setConfirmarExcluir('');
                    }}
                    className="px-4 py-2 rounded-lg bg-[#324855] text-white text-xs font-bold"
                  >
                    Fechar
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setUsuarioExcluir(null);
                        setConfirmarExcluir('');
                      }}
                      className="px-4 py-2 rounded-lg border border-gray-200 text-xs font-bold"
                    >
                      Cancelar
                    </button>
                    {pendenciasExcluir && (
                      <button
                        type="button"
                        disabled={salvandoSenha || confirmarExcluir !== 'APAGAR'}
                        onClick={apagarUsuario}
                        className="px-4 py-2 rounded-lg bg-red-700 text-white text-xs font-bold disabled:opacity-40"
                      >
                        {salvandoSenha ? 'Apagando...' : 'Confirmar exclusão'}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}
        {usuarioBanir && (
          <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl p-6 max-w-md w-full">
              <h2 className="text-xl font-extrabold">{acaoConta === 'reativar' ? 'Reativar conta' : acaoConta === 'suspender' ? 'Suspender conta' : 'Banir conta'}</h2>
              {['suspender','banir'].includes(acaoConta) && (
                <div>
                <label className="block text-xs font-bold text-[#324855] mt-4">
                  {acaoConta === 'suspender'
                    ? 'Motivo da suspensão'
                    : 'Motivo do banimento'}
                </label>
                <textarea
                  value={motivoBanimento}
                  onChange={(e) => setMotivoBanimento(e.target.value)}
                  placeholder={acaoConta === 'suspender'
                    ? 'Explique o motivo da suspensão...'
                    : 'Explique o motivo do banimento...'}
                  className="w-full border border-amber-200 rounded-xl p-3 mt-1 text-sm"
                />
                <p className="text-xs text-gray-500 mt-2">
                  Este motivo ficará registrado no perfil da conta e no log de auditoria.
                </p>
                </div>
              )}
              <div className="flex justify-end gap-2 mt-5">
                <button type="button" onClick={() => setUsuarioBanir(null)} className="px-4 py-2 border rounded-lg text-xs font-bold">Cancelar</button>
                <button type="button" onClick={banirOuReativar} className="px-4 py-2 bg-red-700 text-white rounded-lg text-xs font-bold">
                  {acaoConta === 'reativar' ? 'Reativar' : acaoConta === 'suspender' ? 'Confirmar suspensão' : 'Confirmar banimento'}
                </button>
              </div>
            </div>
          </div>
        )}
        {transferirExc && (
          <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl p-6 max-w-md w-full">
              <h2 className="text-xl font-extrabold">Transferir titularidade</h2>
              <div className="bg-[#F8F8F8] border border-gray-100 rounded-xl p-3 mt-3 text-sm">
                <p className="font-bold text-[#324855]">{transferirExc.titulo || 'Excursão'}</p>
                <p className="text-xs text-gray-500 mt-1">
                  Organizador atual: <strong>{transferirExc.organizador_nome || 'Sem organizador'}</strong>
                </p>
              </div>
              {organizadorSelecionado ? (
                <div className="border border-[#E35336] bg-[#FFD0C7]/20 rounded-xl p-3 mt-4">
                  <p className="text-sm font-bold text-[#324855]">{organizadorSelecionado.nome}</p>
                  <p className="text-xs text-gray-500 mt-1">
                    {organizadorSelecionado.email || 'E-mail não informado'} • {organizadorSelecionado.cidade || 'Cidade não informada'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setOrganizadorSelecionado(null);
                      setNovoOrganizadorId('');
                    }}
                    className="text-xs font-bold text-[#E35336] mt-2"
                  >
                    Trocar
                  </button>
                </div>
              ) : (
                <>
                  <div className="relative mt-4">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                      <circle cx="11" cy="11" r="7" />
                      <path d="m20 20-3.5-3.5" />
                    </svg>
                    <input
                      value={buscaOrganizadoresTransferencia}
                      onChange={(e) => setBuscaOrganizadoresTransferencia(e.target.value)}
                      placeholder="Pesquisar organizador por nome, e-mail ou cidade..."
                      className="w-full border border-gray-300 rounded-xl pl-9 pr-3 py-3 text-sm focus:outline-none focus:border-[#E35336]"
                    />
                  </div>
                  {carregandoOrganizadores && (
                    <p className="text-xs text-gray-500 mt-2">Buscando organizadores...</p>
                  )}
                  {erroOrganizadores && (
                    <p className="text-xs text-red-600 mt-2">{erroOrganizadores}</p>
                  )}
                  {!carregandoOrganizadores && !erroOrganizadores && (
                    <div className="max-h-56 overflow-y-auto border border-gray-200 rounded-xl mt-3">
                      {resultadosOrganizadores.map((org) => (
                        <button
                          key={org.id}
                          type="button"
                          onClick={() => {
                            setOrganizadorSelecionado(org);
                            setNovoOrganizadorId(org.id);
                          }}
                          className="w-full text-left px-3 py-3 border-b border-gray-100 last:border-b-0 hover:bg-[#FFD0C7]/20"
                        >
                          <p className="text-sm font-bold text-[#324855]">{org.nome || 'Sem nome'}</p>
                          <p className="text-xs text-gray-500 mt-1">
                            {org.email || 'E-mail não informado'} • {org.cidade || 'Cidade não informada'}
                          </p>
                        </button>
                      ))}
                      {resultadosOrganizadores.length === 0 && (
                        <p className="text-sm text-gray-500 p-4 text-center">
                          {buscaOrganizadoresTransferencia.trim()
                            ? 'Nenhum organizador aprovado encontrado para essa busca.'
                            : 'Não há outros organizadores aprovados e ativos disponíveis para transferência.'}
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}
              {transferirExc.reservas_pausadas && (
                <label className="flex items-center gap-2 text-sm mt-4">
                  <input type="checkbox" checked={retomarVendas} onChange={(e) => setRetomarVendas(e.target.checked)} />
                  Retomar vendas/reservas imediatamente
                </label>
              )}
              <textarea
                value={motivoTransferencia}
                onChange={(e) => setMotivoTransferencia(e.target.value)}
                placeholder="Motivo da transferência (opcional)"
                className="w-full border rounded-xl p-3 mt-4 text-sm"
              />
              <p className="text-xs text-gray-500 mt-3">
                Passageiros com reserva ativa serão notificados automaticamente sobre a troca do organizador.
              </p>
              <div className="flex justify-end gap-2 mt-5">
                <button type="button" onClick={() => setTransferirExc(null)} className="px-4 py-2 border rounded-lg text-xs font-bold">Cancelar</button>
                <button type="button" disabled={!novoOrganizadorId} onClick={transferirExcursao} className="px-4 py-2 bg-[#E35336] text-white rounded-lg text-xs font-bold disabled:opacity-40">Confirmar transferência</button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
