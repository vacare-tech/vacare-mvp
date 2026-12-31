'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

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

function calcularStatusPagamento(valorTotal, valorPago) {
  const total = Number(valorTotal || 0);
  const pago = Number(valorPago || 0);
  if (pago <= 0) return 'pendente';
  if (total > 0 && pago >= total) return 'quitado';
  return 'sinal';
}

function normalizarWhatsApp(numero) {
  const digitos = String(numero || '').replace(/\D/g, '');
  if (!digitos) return '';
  if (digitos.length === 10 || digitos.length === 11) {
    return `55${digitos}`;
  }

  function montarLinkListaEspera(item, excursao) {
    const fone = normalizarWhatsApp(item.whatsapp);
    if (!fone) return null;
    const primeiroNome = (item.nome_completo || 'viajante').trim().split(' ')[0];
    const mensagem = `Oi ${primeiroNome}! Tudo bem? Uma vaga foi liberada na excursão "${excursao.titulo}" (${excursao.destino}, saída em ${formatarData(excursao.data_ida)}). Você tem interesse em garantir a vaga?`;
    return `https://wa.me/${fone}?text=${encodeURIComponent(mensagem)}`;
  }
  return digitos;
}

function montarLinkWhatsApp(passageiro, excursao) {
  const fone = normalizarWhatsApp(passageiro.whatsapp);
  if (!fone) return null;

  const primeiroNome = (passageiro.nome_completo || 'viajante').trim().split(' ')[0];
  const saldo = Math.max(
    0,
    Number(passageiro.valor_total || 0) - Number(passageiro.valor_pago || 0)
  );

  const mensagem =
    saldo > 0
      ? `Oi ${primeiroNome}! Tudo bem? Passando para lembrar do saldo pendente de ${formatarMoeda(
          saldo
        )} referente à excursão "${excursao.titulo}" (${excursao.destino}, saída em ${formatarData(
          excursao.data_ida
        )}). Qualquer dúvida, estou por aqui!`
      : `Oi ${primeiroNome}! Tudo bem? Contato referente à excursão "${excursao.titulo}" (${excursao.destino}, saída em ${formatarData(
          excursao.data_ida
        )}).`;

  return `https://wa.me/${fone}?text=${encodeURIComponent(mensagem)}`;
}

function montarLinkContato(passageiro) {
  const fone = normalizarWhatsApp(passageiro.whatsapp);
  return fone ? `https://wa.me/${fone}` : null;
}

function escaparCsv(valor) {
  const texto = String(valor ?? '').replace(/"/g, '""');
  return `"${texto}"`;
}

const BADGE_PAGAMENTO = {
  quitado: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  sinal: 'bg-amber-50 text-amber-700 border-amber-200',
  pendente: 'bg-red-50 text-red-700 border-red-200',
  cancelado: 'bg-gray-100 text-gray-500 border-gray-200',
};

const LABEL_PAGAMENTO = {
  quitado: 'Quitado',
  sinal: 'Sinal pago',
  pendente: 'Pendente',
  cancelado: 'Cancelado',
};

export default function AbaPassageiros({
  excursao,
  passageiros,
  setPassageiros,
  onVagasAtualizadas,
}) {
  const [mostrarForm, setMostrarForm] = useState(false);
  const [busca, setBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState('todos');

  // Campos do formulário de novo passageiro
  const [nomeCompleto, setNomeCompleto] = useState('');
  const [documento, setDocumento] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [pontoEmbarque, setPontoEmbarque] = useState('');
  const [contatoEmergenciaNome, setContatoEmergenciaNome] = useState('');
  const [contatoEmergenciaTelefone, setContatoEmergenciaTelefone] = useState('');
  const [valorTotal, setValorTotal] = useState(String(excursao?.preco ?? ''));
  const [valorPago, setValorPago] = useState('0');
  const [observacoes, setObservacoes] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [listaEspera, setListaEspera] = useState([]);
  const [carregandoEspera, setCarregandoEspera] = useState(true);
  const [convidandoId, setConvidandoId] = useState(null);
  const [promovendoId, setPromovendoId] = useState(null);

  // Registro rápido de parcela / pagamento
  const [pagandoId, setPagandoId] = useState(null);
  const [valorParcela, setValorParcela] = useState('');
  const [processandoId, setProcessandoId] = useState(null);
  const [decidindoId, setDecidindoId] = useState(null);

  const vagasTotais = Number(excursao.vagas_totais || excursao.vagas_disponiveis || 40);
  // A lista principal considera apenas aprovados; pendentes ficam no bloco de solicitação.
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
  const quitados = ativos.filter((p) => p.status_pagamento === 'quitado').length;
  const totalRecebido = ativos.reduce((acc, p) => acc + Number(p.valor_pago || 0), 0);
  const totalAReceber = ativos.reduce(
    (acc, p) => acc + Math.max(0, Number(p.valor_total || 0) - Number(p.valor_pago || 0)),
    0
  );

  useEffect(() => {
    async function carregarListaEspera() {
      try {
        const { data, error } = await supabase
          .from('excursao_lista_espera')
          .select('*')
          .eq('excursao_id', excursao.id)
          .order('created_at', { ascending: true });
        if (error) throw error;
        setListaEspera(data || []);
      } catch (err) {
        console.error('Erro ao carregar lista de espera:', err);
        setErro('Não foi possível carregar a lista de espera.');
      } finally {
        setCarregandoEspera(false);
      }
    }

    carregarListaEspera();
  }, [excursao.id]);

  async function sincronizarVagas(listaAtualizada) {
    const ativosCount = listaAtualizada.filter(
      (p) =>
        p.status_pagamento !== 'cancelado' &&
        p.status_aprovacao === 'aprovado'
    ).length;
    const novasVagasDisp = Math.max(0, vagasTotais - ativosCount);

    await supabase
      .from('excursoes')
      .update({ vagas_disponiveis: novasVagasDisp })
      .eq('id', excursao.id);

    if (onVagasAtualizadas) {
      onVagasAtualizadas(novasVagasDisp);
    }
  }

  async function handleAdicionarPassageiro(e) {
    e.preventDefault();
    setErro('');

    const totalNum = Number(valorTotal);
    const pagoNum = Number(valorPago || 0);

    if (!nomeCompleto.trim()) {
      setErro('Informe o nome completo do passageiro.');
      return;
    }
    if (!Number.isFinite(totalNum) || totalNum < 0) {
      setErro('Informe um valor total válido.');
      return;
    }
    if (!Number.isFinite(pagoNum) || pagoNum < 0) {
      setErro('Informe um valor pago válido.');
      return;
    }

    const statusInicial = calcularStatusPagamento(totalNum, pagoNum);

    setSalvando(true);
    try {
      const { data, error } = await supabase
        .from('excursao_passageiros')
        .insert([
          {
            excursao_id: excursao.id,
            nome_completo: nomeCompleto.trim(),
            documento: documento.trim() || null,
            whatsapp: whatsapp.trim() || null,
            ponto_embarque: pontoEmbarque.trim() || null,
            contato_emergencia_nome: contatoEmergenciaNome.trim() || null,
            contato_emergencia_telefone: contatoEmergenciaTelefone.trim() || null,
            valor_total: totalNum,
            valor_pago: pagoNum,
            status_pagamento: statusInicial,
            origem: 'manual',
            observacoes: observacoes.trim() || null,
          },
        ])
        .select('*')
        .single();

      if (error) throw error;

      const novaLista = [data, ...passageiros];
      setPassageiros(novaLista);
      await sincronizarVagas(novaLista);

      setNomeCompleto('');
      setDocumento('');
      setWhatsapp('');
      setPontoEmbarque('');
      setContatoEmergenciaNome('');
      setContatoEmergenciaTelefone('');
      setValorTotal(String(excursao?.preco ?? ''));
      setValorPago('0');
      setObservacoes('');
      setMostrarForm(false);
    } catch (err) {
      console.error('Erro ao cadastrar passageiro:', err);
      setErro('Não foi possível cadastrar o passageiro. Tente novamente.');
    } finally {
      setSalvando(false);
    }
  }

  async function handleRegistrarParcela(passageiro) {
    const adicional = Number(valorParcela);
    if (!Number.isFinite(adicional) || adicional <= 0) {
      setErro('Informe um valor recebido maior que zero.');
      return;
    }

    setErro('');
    setProcessandoId(passageiro.id);
    try {
      const novoPago = Number(passageiro.valor_pago || 0) + adicional;
      const novoStatus = calcularStatusPagamento(passageiro.valor_total, novoPago);

      const { data, error } = await supabase
        .from('excursao_passageiros')
        .update({
          valor_pago: novoPago,
          status_pagamento: novoStatus,
        })
        .eq('id', passageiro.id)
        .select('*')
        .single();

      if (error) throw error;

      const novaLista = passageiros.map((p) => (p.id === passageiro.id ? data : p));
      setPassageiros(novaLista);
      setPagandoId(null);
      setValorParcela('');
    } catch (err) {
      console.error('Erro ao registrar pagamento:', err);
      setErro('Não foi possível atualizar o pagamento.');
    } finally {
      setProcessandoId(null);
    }
  }

  async function handleQuitar(passageiro) {
    setErro('');
    setProcessandoId(passageiro.id);
    try {
      const novoPago = Math.max(
        Number(passageiro.valor_total || 0),
        Number(passageiro.valor_pago || 0)
      );

      const { data, error } = await supabase
        .from('excursao_passageiros')
        .update({
          valor_pago: novoPago,
          status_pagamento: 'quitado',
        })
        .eq('id', passageiro.id)
        .select('*')
        .single();

      if (error) throw error;

      const novaLista = passageiros.map((p) => (p.id === passageiro.id ? data : p));
      setPassageiros(novaLista);
    } catch (err) {
      console.error('Erro ao quitar passageiro:', err);
      setErro('Não foi possível marcar como quitado.');
    } finally {
      setProcessandoId(null);
    }
  }

  async function handleAlternarCancelamento(passageiro) {
    setErro('');
    setProcessandoId(passageiro.id);
    try {
      const novoStatus =
        passageiro.status_pagamento === 'cancelado'
          ? calcularStatusPagamento(passageiro.valor_total, passageiro.valor_pago)
          : 'cancelado';

      const { data, error } = await supabase
        .from('excursao_passageiros')
        .update({ status_pagamento: novoStatus })
        .eq('id', passageiro.id)
        .select('*')
        .single();

      if (error) throw error;

      const novaLista = passageiros.map((p) => (p.id === passageiro.id ? data : p));
      setPassageiros(novaLista);
      await sincronizarVagas(novaLista);
    } catch (err) {
      console.error('Erro ao alterar status do passageiro:', err);
      setErro('Não foi possível alterar o status do passageiro.');
    } finally {
      setProcessandoId(null);
    }

  }

  async function handleMarcarConvidado(item) {
    setErro('');
    setConvidandoId(item.id);
    try {
      const { data, error } = await supabase
        .from('excursao_lista_espera')
        .update({ status: 'convidado' })
        .eq('id', item.id)
        .select('*')
        .single();
      if (error) throw error;
      setListaEspera((prev) => prev.map((x) => (x.id === item.id ? data : x)));
    } catch (err) {
      console.error('Erro ao marcar convidado:', err);
      setErro('Não foi possível marcar o viajante como convidado.');
    } finally {
      setConvidandoId(null);
    }
  }

  async function handlePromoverEspera(item) {
    setErro('');
    setPromovendoId(item.id);
    try {
      const { data, error } = await supabase
        .from('excursao_passageiros')
        .insert([
          {
            excursao_id: excursao.id,
            user_id: item.user_id || null,
            nome_completo: item.nome_completo,
            documento: item.documento || null,
            whatsapp: item.whatsapp,
            valor_total: Number(excursao.preco || 0),
            valor_pago: 0,
            status_pagamento: 'pendente',
            origem: 'plataforma',
            observacoes: item.observacoes || null,
          },
        ])
        .select('*')
        .single();
      if (error) throw error;

      const novaLista = [data, ...passageiros];
      setPassageiros(novaLista);
      await sincronizarVagas(novaLista);

      const { data: esperaAtualizada, error: esperaError } = await supabase
        .from('excursao_lista_espera')
        .update({ status: 'convertido' })
        .eq('id', item.id)
        .select('*')
        .single();
      if (esperaError) throw esperaError;
      setListaEspera((prev) =>
        prev.map((x) => (x.id === item.id ? esperaAtualizada : x))
      );
    } catch (err) {
      console.error('Erro ao promover lista de espera:', err);
      setErro('Não foi possível promover o viajante. Tente novamente.');
    } finally {
      setPromovendoId(null);
    }
  }

  async function handleRemoverPassageiro(passageiroId) {
    if (!window.confirm('Remover este passageiro permanentemente da lista?')) return;

    setErro('');
    setProcessandoId(passageiroId);
    try {
      const { error } = await supabase
        .from('excursao_passageiros')
        .delete()
        .eq('id', passageiroId);

      if (error) throw error;

      const novaLista = passageiros.filter((p) => p.id !== passageiroId);
      setPassageiros(novaLista);
      await sincronizarVagas(novaLista);
    } catch (err) {
      console.error('Erro ao remover passageiro:', err);
      setErro('Não foi possível remover o passageiro.');
    } finally {
      setProcessandoId(null);
    }
  }

    async function handleDecidir(passageiro, decisao) {
      setErro('');
      setDecidindoId(passageiro.id);
      try {
        const { data, error } = await supabase.rpc(
          'decidir_aprovacao_passageiro',
          { p_passageiro_id: passageiro.id, p_decisao: decisao }
        );
        if (error) throw error;
        if (!data?.ok) {
          setErro(
            data?.motivo === 'lotada'
              ? 'A viagem está lotada. Não é possível aceitar esta solicitação.'
              : 'Não foi possível decidir esta solicitação.'
          );
          return;
        }
        const status_aprovacao = decisao === 'aprovar' ? 'aprovado' : 'recusado';
        const status_pagamento =
          decisao === 'aprovar' ? passageiro.status_pagamento : 'cancelado';
        const novaLista = passageiros.map((p) =>
          p.id === passageiro.id
            ? { ...p, status_aprovacao, status_pagamento }
            : p
        );
        setPassageiros(novaLista);
        if (data.vagas_disponiveis !== undefined && onVagasAtualizadas) {
          onVagasAtualizadas(data.vagas_disponiveis);
        }
      } catch (err) {
        console.error('Erro ao decidir solicitação:', err);
        setErro('Não foi possível decidir esta solicitação.');
      } finally {
        setDecidindoId(null);
      }
  }

  function handleExportarCsv() {
    if (ativos.length === 0) return;

    const cabecalho = [
      'Nome Completo',
      'Documento (RG/CPF)',
      'WhatsApp',
      'Ponto de Embarque',
      'Contato Emergência (Nome)',
      'Telefone Emergência',
      'Status Pagamento',
      'Status Aprovação',
      'Valor Total (R$)',
      'Valor Pago (R$)',
      'Saldo Pendente (R$)',
      'Observacoes',
    ];

    const linhas = passageiros
      .filter(
        (p) =>
          p.status_aprovacao === 'aprovado' ||
          p.status_aprovacao === 'recusado' ||
          p.status_pagamento === 'cancelado'
      )
      .map((p) => {
      const saldo = Math.max(0, Number(p.valor_total || 0) - Number(p.valor_pago || 0));
      return [
        p.nome_completo || '',
        p.documento || '',
        p.whatsapp || '',
        p.ponto_embarque || '',
        p.contato_emergencia_nome || '',
        p.contato_emergencia_telefone || '',
        LABEL_PAGAMENTO[p.status_pagamento] || p.status_pagamento,
        p.status_aprovacao || 'aprovado',
        Number(p.valor_total || 0).toFixed(2).replace('.', ','),
        Number(p.valor_pago || 0).toFixed(2).replace('.', ','),
        saldo.toFixed(2).replace('.', ','),
        p.observacoes || '',
      ]
        .map(escaparCsv)
        .join(';');
    });

    const conteudo = '\uFEFF' + [cabecalho.map(escaparCsv).join(';'), ...linhas].join('\r\n');
    const blob = new Blob([conteudo], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const slug = (excursao.titulo || 'excursao')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `passageiros-${slug || 'vacare'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  const passageirosFiltrados = passageiros.filter((p) => {
    const matchStatus =
      filtroStatus === 'todos'
        ? p.status_aprovacao !== 'pendente'
        : p.status_pagamento === filtroStatus && p.status_aprovacao !== 'pendente';
    const termo = busca.trim().toLowerCase();
    const matchBusca = termo
      ? (p.nome_completo || '').toLowerCase().includes(termo) ||
        (p.documento || '').toLowerCase().includes(termo) ||
        (p.ponto_embarque || '').toLowerCase().includes(termo) ||
        (p.whatsapp || '').toLowerCase().includes(termo)
      : true;
    return matchStatus && matchBusca;
  });
  const proximoEspera = listaEspera.find((item) => item.status === 'aguardando');

  const filtros = [
    { id: 'todos', label: 'Todos', count: passageiros.length },
    {
      id: 'pendente',
      label: 'Pendente',
      count: passageiros.filter((p) => p.status_pagamento === 'pendente').length,
    },
    {
      id: 'sinal',
      label: 'Sinal pago',
      count: passageiros.filter((p) => p.status_pagamento === 'sinal').length,
    },
    {
      id: 'quitado',
      label: 'Quitado',
      count: passageiros.filter((p) => p.status_pagamento === 'quitado').length,
    },
    {
      id: 'cancelado',
      label: 'Cancelado',
      count: passageiros.filter((p) => p.status_pagamento === 'cancelado').length,
    },
  ];

  return (
    <div className="space-y-6">
      {/* O organizador decide aqui antes de liberar a vaga. */}
      {solicitacoesPendentes.length > 0 && (
        <section className="bg-amber-50 border border-amber-200 rounded-2xl p-5">
          <h2 className="text-lg font-extrabold text-amber-900">
            Solicitações aguardando sua aprovação ({solicitacoesPendentes.length})
          </h2>
          <div className="space-y-3 mt-4">
            {solicitacoesPendentes.map((p) => {
              const linkContato = montarLinkContato(p);
              return (
                <div key={p.id} className="bg-white border border-amber-200 rounded-xl p-4">
                  <p className="font-extrabold text-[#324855]">{p.nome_completo}</p>
                  <p className="text-xs text-gray-600 mt-1">
                    Documento: {p.documento || '-'} • WhatsApp: {p.whatsapp || '-'}
                  </p>
                  <p className="text-xs text-gray-600">
                    Embarque: {p.ponto_embarque || '-'} • Emergência:{' '}
                    {p.contato_emergencia_nome || '-'} ({p.contato_emergencia_telefone || '-'})
                  </p>
                  <div className="flex flex-wrap gap-2 mt-3">
                    {linkContato && (
                      <a
                        href={linkContato}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bg-[#25D366] text-white text-[11px] font-bold px-3 py-2 rounded-lg"
                      >
                        Chamar no WhatsApp
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={decidindoId === p.id}
                      onClick={() => handleDecidir(p, 'aprovar')}
                      className="bg-emerald-600 text-white text-[11px] font-bold px-3 py-2 rounded-lg disabled:opacity-50"
                    >
                      Aceitar passageiro
                    </button>
                    <button
                      type="button"
                      disabled={decidindoId === p.id}
                      onClick={() => handleDecidir(p, 'recusar')}
                      className="border border-red-200 text-red-700 text-[11px] font-bold px-3 py-2 rounded-lg disabled:opacity-50"
                    >
                      Recusar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 4 Mini KPIs de Passageiros */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
            Vagas preenchidas
          </p>
          <p className="text-3xl font-extrabold text-[#324855] mt-2">
            {ativos.length} <span className="text-base font-bold text-gray-400">/ {vagasTotais}</span>
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {Math.max(0, vagasTotais - ativos.length)} vagas livres
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
            Quitados
          </p>
          <p className="text-3xl font-extrabold text-emerald-700 mt-2">{quitados}</p>
          <p className="text-xs text-gray-500 mt-1">
            {ativos.length - quitados} com saldo em aberto
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
            Já recebido
          </p>
          <p className="text-3xl font-extrabold text-[#324855] mt-2">
            {formatarMoeda(totalRecebido)}
          </p>
          <p className="text-xs text-gray-500 mt-1">Soma dos sinais e quitações</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
            A receber
          </p>
          <p className="text-3xl font-extrabold text-[#E35336] mt-2">
            {formatarMoeda(totalAReceber)}
          </p>
          <p className="text-xs text-gray-500 mt-1">Saldo pendente dos ativos</p>
        </div>
      </section>

      {/* Barra de ações principais */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setErro('');
              setMostrarForm((prev) => !prev);
            }}
            className="bg-[#E35336] hover:bg-[#c84126] text-white font-bold text-xs px-5 py-3 rounded-xl shadow-sm transition cursor-pointer"
          >
            {mostrarForm ? 'Fechar formulário' : '+ Adicionar passageiro'}
          </button>

          <button
            type="button"
            disabled={ativos.length === 0}
            onClick={handleExportarCsv}
            className="bg-white border border-gray-200 hover:border-[#324855] disabled:opacity-50 text-[#324855] font-bold text-xs px-5 py-3 rounded-xl transition cursor-pointer"
          >
            Exportar lista CSV (ANTT / Hotel)
          </button>
        </div>

        <input
          type="text"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por nome, RG/CPF, embarque..."
          className="w-full sm:w-72 bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-xs focus:outline-none focus:border-[#E35336]"
        />
      </div>

      {erro && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-medium rounded-xl p-4">
          {erro}
        </div>
      )}

      <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
        <h2 className="text-lg font-extrabold text-[#324855]">
          Lista de espera ({listaEspera.length})
        </h2>
        {carregandoEspera ? (
          <p className="text-xs text-gray-500 mt-2">Carregando lista de espera...</p>
        ) : listaEspera.length === 0 ? (
          <p className="text-xs text-gray-500 mt-2">Nenhum viajante na lista de espera.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {proximoEspera && (
              <div className="bg-[#FFD0C7]/35 border border-[#E35336]/40 rounded-xl p-4">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#E35336]">
                  Próximo da fila
                </p>
                <p className="text-sm font-extrabold text-[#324855] mt-1">
                  {proximoEspera.nome_completo}
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  WhatsApp: {proximoEspera.whatsapp}
                </p>
                <div className="flex flex-wrap gap-2 mt-3">
                  {montarLinkListaEspera(proximoEspera, excursao) && (
                    <a
                      href={montarLinkListaEspera(proximoEspera, excursao)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => handleMarcarConvidado(proximoEspera)}
                      className="bg-[#25D366] hover:bg-[#1fb858] text-white text-xs font-bold px-4 py-2 rounded-lg"
                    >
                      {convidandoId === proximoEspera.id ? 'Marcando...' : 'Chamar no WhatsApp'}
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={promovendoId === proximoEspera.id}
                    onClick={() => handlePromoverEspera(proximoEspera)}
                    className="bg-[#324855] hover:bg-[#E35336] disabled:opacity-50 text-white text-xs font-bold px-4 py-2 rounded-lg cursor-pointer"
                  >
                    {promovendoId === proximoEspera.id
                      ? 'Promovendo...'
                      : 'Promover para passageiro'}
                  </button>
                </div>
              </div>
            )}
            <div className="divide-y divide-gray-100">
              {listaEspera.map((item) => (
                <div key={item.id} className="py-2 flex justify-between gap-3 text-xs">
                  <span className="font-bold text-[#324855]">{item.nome_completo}</span>
                  <span className="text-gray-500">{item.status}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Formulário de Novo Passageiro */}
      {mostrarForm && (
        <section className="bg-white rounded-2xl border border-[#E35336]/30 shadow-sm p-6">
          <h2 className="text-lg font-extrabold text-[#324855] mb-1">
            Novo passageiro (cadastro manual)
          </h2>
          <p className="text-xs text-gray-500 mb-5">
            Registre quem fechou pelo WhatsApp ou Instagram para centralizar a cobrança e a lista de embarque.
          </p>

          <form onSubmit={handleAdicionarPassageiro} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                  Nome completo *
                </label>
                <input
                  type="text"
                  required
                  value={nomeCompleto}
                  onChange={(e) => setNomeCompleto(e.target.value)}
                  placeholder="Nome conforme RG/CPF"
                  className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#E35336]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                  Documento (RG ou CPF)
                </label>
                <input
                  type="text"
                  value={documento}
                  onChange={(e) => setDocumento(e.target.value)}
                  placeholder="Ex: MG-12.345.678 ou 000.000.000-00"
                  className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#E35336]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                  WhatsApp (com DDD)
                </label>
                <input
                  type="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="Ex: 31999998888"
                  className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#E35336]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                  Ponto de embarque
                </label>
                <input
                  type="text"
                  value={pontoEmbarque}
                  onChange={(e) => setPontoEmbarque(e.target.value)}
                  placeholder="Ex: Terminal JK - BH"
                  className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#E35336]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                  Contato de emergência (nome)
                </label>
                <input
                  type="text"
                  value={contatoEmergenciaNome}
                  onChange={(e) => setContatoEmergenciaNome(e.target.value)}
                  placeholder="Ex: Maria (Mãe / Cônjuge)"
                  className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#E35336]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                  Telefone de emergência
                </label>
                <input
                  type="tel"
                  value={contatoEmergenciaTelefone}
                  onChange={(e) => setContatoEmergenciaTelefone(e.target.value)}
                  placeholder="Ex: 31988887777"
                  className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#E35336]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                  Valor combinado (R$) *
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  step="0.01"
                  value={valorTotal}
                  onChange={(e) => setValorTotal(e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#E35336]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                  Valor já pago / sinal (R$)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={valorPago}
                  onChange={(e) => setValorPago(e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#E35336]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#324855] uppercase tracking-wider mb-1.5">
                  Observações
                </label>
                <input
                  type="text"
                  value={observacoes}
                  onChange={(e) => setObservacoes(e.target.value)}
                  placeholder="Ex: Quarto casal, vegetariana..."
                  className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#E35336]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => setMostrarForm(false)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-gray-500 hover:text-[#324855] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvando}
                className="bg-[#E35336] hover:bg-[#c84126] disabled:opacity-60 text-white font-bold text-xs px-6 py-2.5 rounded-xl shadow-sm transition cursor-pointer"
              >
                {salvando ? 'Salvando...' : 'Salvar passageiro'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Filtros de status */}
      <div className="flex flex-wrap gap-2">
        {filtros.map((f) => {
          const ativo = filtroStatus === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFiltroStatus(f.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                ativo
                  ? 'bg-[#324855] text-white'
                  : 'bg-white text-gray-600 border border-gray-200 hover:border-[#324855]/40'
              }`}
            >
              {f.label} ({f.count})
            </button>
          );
        })}
      </div>

      {/* Lista de Passageiros */}
      <section className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        {passageiros.length === 0 ? (
          <div className="p-12 text-center">
            <h3 className="text-lg font-extrabold text-[#324855] mb-1">
              Nenhum passageiro cadastrado ainda
            </h3>
            <p className="text-xs text-gray-500 max-w-md mx-auto mb-5">
              Adicione seus passageiros manualmente para acompanhar sinais, cobrar pelo WhatsApp
              em 1 clique e gerar a lista de embarque pronta para a empresa de ônibus.
            </p>
            <button
              type="button"
              onClick={() => setMostrarForm(true)}
              className="bg-[#E35336] hover:bg-[#c84126] text-white font-bold text-xs px-5 py-3 rounded-xl transition cursor-pointer"
            >
              + Cadastrar primeiro passageiro
            </button>
          </div>
        ) : passageirosFiltrados.length === 0 ? (
          <div className="p-10 text-center text-xs font-semibold text-gray-500">
            Nenhum passageiro encontrado com este filtro ou busca.
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {passageirosFiltrados.map((p) => {
              const saldo = Math.max(
                0,
                Number(p.valor_total || 0) - Number(p.valor_pago || 0)
              );
              const cancelado = p.status_pagamento === 'cancelado';
              const linkWhats = montarLinkWhatsApp(p, excursao);
              const ocupado = processandoId === p.id;

              return (
                <div key={p.id} className="p-5 flex flex-col gap-3">
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    {/* Dados do passageiro */}
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3
                          className={`text-base font-extrabold ${
                            cancelado ? 'line-through text-gray-400' : 'text-[#324855]'
                          }`}
                        >
                          {p.nome_completo}
                        </h3>
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                            BADGE_PAGAMENTO[p.status_pagamento] || BADGE_PAGAMENTO.pendente
                          }`}
                        >
                          {LABEL_PAGAMENTO[p.status_pagamento] || p.status_pagamento}
                        </span>
                        {p.status_aprovacao === 'recusado' && (
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border bg-red-50 text-red-700 border-red-200">
                            Solicitação recusada
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
                        {p.documento && (
                          <span>
                            Doc: <strong className="text-[#324855]">{p.documento}</strong>
                          </span>
                        )}
                        {p.whatsapp && (
                          <span>
                            WhatsApp: <strong className="text-[#324855]">{p.whatsapp}</strong>
                          </span>
                        )}
                        {p.ponto_embarque && (
                          <span>
                            Embarque: <strong className="text-[#324855]">{p.ponto_embarque}</strong>
                          </span>
                        )}
                        {(p.contato_emergencia_nome || p.contato_emergencia_telefone) && (
                          <span className="text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                            Emergência: <strong className="text-[#324855]">{p.contato_emergencia_nome || 'Não inf.'}</strong> ({p.contato_emergencia_telefone || '-'})
                          </span>
                        )}
                      </div>

                      {p.observacoes && (
                        <p className="text-xs text-gray-500 italic">Obs: {p.observacoes}</p>
                      )}
                    </div>

                    {/* Valores e ações */}
                    <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                      <div className="text-left sm:text-right text-xs">
                        <p className="text-gray-500">
                          Pago:{' '}
                          <strong className="text-[#324855]">
                            {formatarMoeda(p.valor_pago)}
                          </strong>{' '}
                          / {formatarMoeda(p.valor_total)}
                        </p>
                        {!cancelado && (
                          <p
                            className={`font-bold mt-0.5 ${
                              saldo > 0 ? 'text-[#E35336]' : 'text-emerald-700'
                            }`}
                          >
                            {saldo > 0 ? `Falta ${formatarMoeda(saldo)}` : 'Tudo quitado'}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {!cancelado && saldo > 0 && (
                          <>
                            <button
                              type="button"
                              disabled={ocupado}
                              onClick={() => {
                                setPagandoId(pagandoId === p.id ? null : p.id);
                                setValorParcela('');
                              }}
                              className="bg-[#324855] hover:bg-[#E35336] text-white text-[11px] font-bold px-3 py-2 rounded-lg transition cursor-pointer"
                            >
                              + Parcela
                            </button>

                            <button
                              type="button"
                              disabled={ocupado}
                              onClick={() => handleQuitar(p)}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold px-3 py-2 rounded-lg transition cursor-pointer"
                            >
                              Quitar
                            </button>
                          </>
                        )}

                        {!cancelado && linkWhats && (
                          <a
                            href={linkWhats}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="bg-[#25D366] hover:bg-[#1fb858] text-white text-[11px] font-bold px-3 py-2 rounded-lg transition"
                          >
                            {saldo > 0 ? 'Cobrar WhatsApp' : 'WhatsApp'}
                          </a>
                        )}

                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() => handleAlternarCancelamento(p)}
                          className="border border-gray-200 hover:border-gray-400 text-gray-600 text-[11px] font-bold px-3 py-2 rounded-lg transition cursor-pointer"
                        >
                          {cancelado ? 'Reativar' : 'Cancelar'}
                        </button>

                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() => handleRemoverPassageiro(p.id)}
                          className="text-red-600 hover:text-red-700 text-[11px] font-bold px-2 py-2 cursor-pointer"
                        >
                          Excluir
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Barra rápida para somar pagamento/parcela */}
                  {pagandoId === p.id && !cancelado && (
                    <div className="bg-[#F8F8F8] border border-gray-200 rounded-xl p-3 flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-[#324855]">
                        Registrar valor recebido agora (R$):
                      </span>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={valorParcela}
                        onChange={(e) => setValorParcela(e.target.value)}
                        placeholder={saldo.toFixed(2)}
                        className="w-32 bg-white border border-gray-300 rounded-lg px-3 py-1.5 text-xs font-bold focus:outline-none focus:border-[#E35336]"
                      />
                      <button
                        type="button"
                        disabled={ocupado}
                        onClick={() => handleRegistrarParcela(p)}
                        className="bg-[#E35336] hover:bg-[#c84126] text-white text-xs font-bold px-4 py-1.5 rounded-lg transition cursor-pointer"
                      >
                        {ocupado ? 'Salvando...' : 'Confirmar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPagandoId(null);
                          setValorParcela('');
                        }}
                        className="text-xs font-bold text-gray-500 hover:text-[#324855] px-2 py-1.5 cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}