'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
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

const LABEL_PAGAMENTO = {
  pendente: 'Pendente',
  sinal: 'Sinal pago',
  quitado: 'Quitado',
  cancelado: 'Cancelado',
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

  useEffect(() => {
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

        const camposExcursao =
          'titulo,origem,destino,data_ida,data_volta,preco,imagem_url,decisao_corte,data_corte,valor_sinal';

        const [reservasRes, esperasRes] = await Promise.all([
          supabase
            .from('excursao_passageiros')
            .select(`*, excursao:excursoes(${camposExcursao})`)
            .eq('user_id', session.user.id)
            .order('created_at', { ascending: false }),
          supabase
            .from('excursao_lista_espera')
            .select(`*, excursao:excursoes(${camposExcursao})`)
            .eq('user_id', session.user.id)
            .order('created_at', { ascending: false }),
        ]);

        if (reservasRes.error) throw reservasRes.error;
        if (esperasRes.error) throw esperasRes.error;
        setReservas(reservasRes.data || []);
        setEsperas(esperasRes.data || []);
      } catch (err) {
        console.error('Erro ao carregar minhas viagens:', err);
        setErro('Não foi possível carregar suas viagens. Tente novamente.');
      } finally {
        setLoading(false);
      }
    }

    carregarViagens();
  }, [router]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8F8F8] font-sans text-[#324855]">
        <Navbar />
        <div className="flex justify-center items-center py-24">
          <p className="text-sm font-semibold text-gray-500">Carregando viagens...</p>
        </div>
      </div>
    );
  }

  const vazio = reservas.length === 0 && esperas.length === 0;

  return (
    <div className="min-h-screen bg-[#F8F8F8] font-sans text-[#324855]">
      <Navbar />
      <main className="max-w-4xl mx-auto px-4 py-12">
        <Link
          href="/minha-conta"
          className="text-xs font-bold text-[#E35336] hover:underline flex items-center gap-1.5"
        >
          ← Voltar para Minha conta
        </Link>
        <h1 className="text-3xl font-extrabold text-[#324855] mt-5 mb-8">
          Minhas viagens
        </h1>

        {erro && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl p-4">
            {erro}
          </div>
        )}

        {vazio ? (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-10 text-center">
            <div className="text-5xl mb-4">✈️</div>
            <h2 className="text-xl font-extrabold text-[#324855] mb-2">
              Nenhuma viagem reservada ainda
            </h2>
            <p className="text-sm text-gray-500 mb-8 font-medium leading-relaxed max-w-sm mx-auto">
              Você ainda não garantiu sua vaga nem entrou em uma lista de espera.
            </p>
            <Link
              href="/"
              className="inline-block bg-[#E35336] hover:bg-[#c84126] text-white font-bold py-3.5 px-8 rounded-xl transition shadow text-sm"
            >
              Explorar excursões
            </Link>
          </div>
        ) : (
          <div className="space-y-10">
            <section>
              <h2 className="text-xl font-extrabold text-[#324855] mb-4">
                Minhas reservas ({reservas.length})
              </h2>
              {reservas.length === 0 ? (
                <p className="text-sm text-gray-500">Nenhuma reserva encontrada.</p>
              ) : (
                <div className="space-y-4">
                  {reservas.map((reserva) => {
                    const exc = reserva.excursao;
                    const cancelada = exc?.decisao_corte === 'cancelada';
                    const confirmada = exc?.decisao_corte === 'confirmada';
                    return (
                      <article
                        key={reserva.id}
                        className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5"
                      >
                        <div className="flex flex-col sm:flex-row gap-4">
                          {exc?.imagem_url && (
                            <img
                              src={exc.imagem_url}
                              alt={exc.titulo}
                              className="w-full sm:w-32 h-28 object-cover rounded-xl"
                            />
                          )}
                          <div className="flex-1">
                            <div className="flex flex-wrap items-center gap-2 mb-2">
                              <h3 className="text-lg font-extrabold text-[#324855]">
                                {exc?.titulo || 'Excursão'}
                              </h3>
                              <span
                                className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border ${
                                  BADGE_PAGAMENTO[reserva.status_pagamento] ||
                                  BADGE_PAGAMENTO.pendente
                                }`}
                              >
                                {LABEL_PAGAMENTO[reserva.status_pagamento] ||
                                  reserva.status_pagamento}
                              </span>
                            </div>
                            <p className="text-xs text-gray-500">
                              {exc?.origem} → <strong>{exc?.destino}</strong>
                              {' • '}
                              {formatarData(exc?.data_ida)} até {formatarData(exc?.data_volta)}
                            </p>
                            <p className="text-sm font-bold text-[#324855] mt-3">
                              Pago {formatarMoeda(reserva.valor_pago)} de{' '}
                              {formatarMoeda(reserva.valor_total)}
                            </p>
                            {reserva.ponto_embarque && (
                              <p className="text-xs text-gray-500 mt-1">
                                Embarque: <strong>{reserva.ponto_embarque}</strong>
                              </p>
                            )}
                            {cancelada && (
                              <p className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded-lg p-2 mt-3">
                                Esta viagem foi cancelada pelo organizador.
                              </p>
                            )}
                            {confirmada && (
                              <p className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-2 mt-3">
                                A saída desta viagem foi confirmada.
                              </p>
                            )}
                            <Link
                              href={`/excursoes/${reserva.excursao_id}`}
                              className="inline-block mt-4 text-xs font-bold text-white bg-[#324855] hover:bg-[#E35336] px-4 py-2 rounded-lg transition"
                            >
                              Ver excursão
                            </Link>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {esperas.length > 0 && (
              <section>
                <h2 className="text-xl font-extrabold text-[#324855] mb-4">
                  Lista de espera ({esperas.length})
                </h2>
                <div className="space-y-4">
                  {esperas.map((espera) => {
                    const exc = espera.excursao;
                    return (
                      <article
                        key={espera.id}
                        className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-lg font-extrabold text-[#324855]">
                            {exc?.titulo || 'Excursão'}
                          </h3>
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                            {espera.status}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 mt-2">
                          {exc?.origem} → <strong>{exc?.destino}</strong>
                          {' • '}
                          {formatarData(exc?.data_ida)}
                        </p>
                        <Link
                          href={`/excursoes/${espera.excursao_id}`}
                          className="inline-block mt-4 text-xs font-bold text-[#E35336] hover:underline"
                        >
                          Ver excursão
                        </Link>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
