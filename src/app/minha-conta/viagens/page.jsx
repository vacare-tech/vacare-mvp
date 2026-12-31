'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import { supabase } from '@/lib/supabase';
import { limparDigitos } from '@/lib/validacoesViajante';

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

const LABEL_PAGAMENTO = {
  pendente: 'Pendente',
  sinal: 'Sinal pago',
  quitado: 'Quitado',
  cancelado: 'Cancelada',
};

const BADGE_PAGAMENTO = {
  pendente: 'bg-red-50 text-red-700 border-red-200',
  sinal: 'bg-amber-50 text-amber-700 border-amber-200',
  quitado: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelado: 'bg-gray-100 text-gray-500 border-gray-200',
};

export default function MinhasViagens() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [reservas, setReservas] = useState([]);
  const [esperas, setEsperas] = useState([]);
  const [erro, setErro] = useState('');
  const [cancelandoId, setCancelandoId] = useState(null);

  async function carregarViagens() {
    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();
      if (sessionError || !session?.user) {
        router.replace('/login');
        return;
      }

      const campos =
        'titulo,origem,destino,data_ida,data_volta,preco,imagem_url,status,decisao_corte,data_corte,valor_sinal';
      const [reservasRes, esperasRes] = await Promise.all([
        supabase
          .from('excursao_passageiros')
          .select(`*, excursao:excursoes(${campos})`)
          .eq('user_id', session.user.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('excursao_lista_espera')
          .select(`*, excursao:excursoes(${campos})`)
          .eq('user_id', session.user.id)
          .neq('status', 'desistiu')
          .order('created_at', { ascending: false }),
      ]);
      if (reservasRes.error) throw reservasRes.error;
      if (esperasRes.error) throw esperasRes.error;
      setReservas(reservasRes.data || []);
      setEsperas(esperasRes.data || []);
    } catch (err) {
      console.error('Erro ao carregar viagens:', err);
      setErro('Não foi possível carregar suas viagens.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    carregarViagens();
  }, [router]);

  async function handleContato(reserva) {
    const excursao = reserva.excursao;
    const { data, error } = await supabase.rpc(
      'obter_contato_organizador_reserva',
      { p_excursao_id: reserva.excursao_id }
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

  async function handleCancelar(reserva) {
    const passouCorte =
      reserva.excursao?.data_corte &&
      reserva.excursao.data_corte < hojeIso();
    const mensagem = passouCorte
      ? 'Cancelar esta reserva? A data de corte já passou e o sinal pode não ser reembolsável.'
      : 'Cancelar esta reserva? A vaga será liberada para outra pessoa.';
    if (!window.confirm(mensagem)) return;
    setCancelandoId(reserva.id);
    const { data, error } = await supabase.rpc('cancelar_minha_reserva', {
      p_passageiro_id: reserva.id,
    });
    if (error || !data?.ok) {
      console.error('Erro ao cancelar reserva:', error || data);
      setErro('Não foi possível cancelar a reserva.');
    } else {
      setReservas((prev) =>
        prev.map((item) =>
          item.id === reserva.id
            ? { ...item, status_pagamento: 'cancelado' }
            : item
        )
      );
    }
    setCancelandoId(null);
  }

  async function handleSairFila(espera) {
    if (!window.confirm('Sair da lista de espera?')) return;
    const { error } = await supabase
      .from('excursao_lista_espera')
      .update({ status: 'desistiu' })
      .eq('id', espera.id)
      .eq('user_id', espera.user_id);
    if (error) {
      console.error('Erro ao sair da fila:', error);
      setErro('Não foi possível sair da fila.');
      return;
    }
    setEsperas((prev) => prev.filter((item) => item.id !== espera.id));
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8F8F8]">
        <Navbar />
        <p className="text-center py-24 text-sm text-gray-500">Carregando viagens...</p>
      </div>
    );
  }

  const reservasAtivas = reservas.filter((r) => r.status_pagamento !== 'cancelado');
  const reservasCanceladas = reservas.filter((r) => r.status_pagamento === 'cancelado');
  const vazio = reservas.length === 0 && esperas.length === 0;

  function CardReserva({ reserva }) {
    const exc = reserva.excursao;
    const canceladaReserva = reserva.status_pagamento === 'cancelado';
    const pendenteAprovacao = reserva.status_aprovacao === 'pendente';
    const recusada = reserva.status_aprovacao === 'recusado';
    const viagemCancelada = exc?.decisao_corte === 'cancelada';
    const confirmada = exc?.decisao_corte === 'confirmada';
    const passouCorte = exc?.data_corte && exc.data_corte < hojeIso();
    return (
      <article className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-lg font-extrabold">{exc?.titulo || 'Excursão'}</h3>
          <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${BADGE_PAGAMENTO[reserva.status_pagamento]}`}>
            {LABEL_PAGAMENTO[reserva.status_pagamento]}
          </span>
          {/* O badge mostra em que etapa a solicitação está. */}
          {pendenteAprovacao && (
            <span className="text-[10px] font-bold px-2.5 py-1 rounded-full border bg-amber-100 text-amber-800 border-amber-200">
              Aguardando aprovação
            </span>
          )}
          {reserva.status_aprovacao === 'aprovado' && (
            <span className="text-[10px] font-bold px-2.5 py-1 rounded-full border bg-emerald-100 text-emerald-700 border-emerald-200">
              Aprovada
            </span>
          )}
          {recusada && (
            <span className="text-[10px] font-bold px-2.5 py-1 rounded-full border bg-red-100 text-red-700 border-red-200">
              Recusada
            </span>
          )}
        </div>
        <p className="text-xs text-gray-500 mt-2">
          {exc?.origem} → <strong>{exc?.destino}</strong> • {formatarData(exc?.data_ida)}
        </p>
        <p className="text-sm font-bold mt-3">{reserva.nome_completo}</p>
        <p className="text-xs text-gray-500">
          Documento: {reserva.documento || '-'} • Embarque: {reserva.ponto_embarque || '-'}
        </p>
        <p className="text-sm font-bold text-[#324855] mt-2">
          Pago {formatarMoeda(reserva.valor_pago)} de {formatarMoeda(reserva.valor_total)}
        </p>
        {exc?.data_corte && (
          <p className="text-xs text-gray-500 mt-2">
            Data de corte: {formatarData(exc.data_corte)}.
            {passouCorte ? ' O prazo já passou.' : ' O prazo ainda está aberto.'}
            {' '}Sinal não reembolsável após o corte.
          </p>
        )}
        {confirmada && (
          <p className="text-xs font-bold text-emerald-700 mt-2">Saída confirmada.</p>
        )}
        {viagemCancelada && (
          <p className="text-xs font-bold text-red-700 mt-2">Viagem cancelada pelo organizador.</p>
        )}
        <div className="flex flex-wrap gap-2 mt-4">
          <Link
            href={`/excursoes/${reserva.excursao_id}`}
            className="bg-[#324855] text-white text-xs font-bold px-4 py-2 rounded-lg"
          >
            Detalhes da viagem
          </Link>
          {!pendenteAprovacao && !recusada && (
            <button
              type="button"
              onClick={() => handleContato(reserva)}
              className="bg-[#25D366] text-white text-xs font-bold px-4 py-2 rounded-lg"
            >
              Falar com organizador
            </button>
          )}
          {!canceladaReserva && !viagemCancelada && (
            <button
              type="button"
              disabled={cancelandoId === reserva.id}
              onClick={() => handleCancelar(reserva)}
              className="border border-red-200 text-red-700 text-xs font-bold px-4 py-2 rounded-lg disabled:opacity-50"
            >
              {cancelandoId === reserva.id
                ? 'Cancelando...'
                : pendenteAprovacao
                ? 'Cancelar solicitação'
                : 'Cancelar reserva'}
            </button>
          )}
        </div>
      </article>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F8F8] text-[#324855]">
      <Navbar />
      <main className="max-w-4xl mx-auto px-4 py-12">
        <Link href="/minha-conta" className="text-xs font-bold text-[#E35336]">
          ← Voltar para Minha conta
        </Link>
        <h1 className="text-3xl font-extrabold mt-5 mb-8">Minhas viagens</h1>
        {erro && <div className="bg-red-50 text-red-700 rounded-xl p-3 text-sm mb-5">{erro}</div>}

        {vazio ? (
          <div className="bg-white rounded-2xl border border-gray-100 p-10 text-center">
            <h2 className="text-xl font-extrabold">Nenhuma viagem reservada ainda</h2>
            <p className="text-sm text-gray-500 mt-2">Você ainda não reservou nem entrou na fila.</p>
          </div>
        ) : (
          <div className="space-y-10">
            <section>
              <h2 className="text-xl font-extrabold mb-4">Minhas reservas ({reservasAtivas.length})</h2>
              <div className="space-y-4">
                {reservasAtivas.map((r) => <CardReserva key={r.id} reserva={r} />)}
              </div>
            </section>

            {reservasCanceladas.length > 0 && (
              <section>
                <h2 className="text-xl font-extrabold mb-4">Reservas canceladas ({reservasCanceladas.length})</h2>
                <div className="space-y-4">
                  {reservasCanceladas.map((r) => <CardReserva key={r.id} reserva={r} />)}
                </div>
              </section>
            )}

            {esperas.length > 0 && (
              <section>
                <h2 className="text-xl font-extrabold mb-4">Lista de espera ({esperas.length})</h2>
                <div className="space-y-4">
                  {esperas.map((espera) => (
                    <article key={espera.id} className="bg-white rounded-2xl border border-gray-100 p-5">
                      <h3 className="text-lg font-extrabold">{espera.excursao?.titulo || 'Excursão'}</h3>
                      <p className="text-xs text-gray-500 mt-1">
                        Status na fila: {espera.status}
                      </p>
                      <div className="flex gap-3 mt-3">
                        <Link href={`/excursoes/${espera.excursao_id}`} className="text-xs font-bold text-[#E35336]">
                          Ver excursão
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleSairFila(espera)}
                          className="text-xs font-bold text-red-700"
                        >
                          Sair da fila
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
