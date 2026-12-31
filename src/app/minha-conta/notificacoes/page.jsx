'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import { supabase } from '@/lib/supabase';

function tempoRelativo(data) {
  const segundos = Math.max(0, Math.floor((Date.now() - new Date(data).getTime()) / 1000));
  if (segundos < 60) return 'agora';
  const minutos = Math.floor(segundos / 60);
  if (minutos < 60) return `há ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `há ${horas} h`;
  const dias = Math.floor(horas / 24);
  return `há ${dias} dia${dias === 1 ? '' : 's'}`;
}

export default function NotificacoesPage() {
  const router = useRouter();
  const [userId, setUserId] = useState(null);
  const [lista, setLista] = useState([]);
  const [filtro, setFiltro] = useState('todas');
  const [carregando, setCarregando] = useState(true);

  async function carregar(uid) {
    const { data, error } = await supabase
      .from('notificacoes')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: false });
    if (!error) setLista(data || []);
    setCarregando(false);
  }

  useEffect(() => {
    async function iniciar() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) {
        router.replace('/login');
        return;
      }
      setUserId(session.user.id);
      await carregar(session.user.id);
    }
    iniciar();
  }, [router]);

  async function marcarTodas() {
    await supabase
      .from('notificacoes')
      .update({ lida: true })
      .eq('user_id', userId)
      .eq('lida', false);
    await carregar(userId);
  }

  async function abrir(item) {
    if (!item.lida) {
      await supabase
        .from('notificacoes')
        .update({ lida: true })
        .eq('id', item.id)
        .eq('user_id', userId);
    }
    router.push(item.link || '/minha-conta/notificacoes');
  }

  async function apagar(item) {
    await supabase
      .from('notificacoes')
      .delete()
      .eq('id', item.id)
      .eq('user_id', userId);
    setLista((prev) => prev.filter((x) => x.id !== item.id));
  }

  const filtradas = filtro === 'nao_lidas'
    ? lista.filter((item) => !item.lida)
    : lista;

  return (
    <div className="min-h-screen bg-[#F8F8F8] text-[#324855]">
      <Navbar />
      <main className="max-w-3xl mx-auto px-4 py-10">
        <Link href="/minha-conta" className="text-xs font-bold text-[#E35336]">
          ← Voltar para Minha conta
        </Link>
        <h1 className="text-3xl font-extrabold mt-5">Notificações</h1>
        <div className="flex flex-wrap gap-2 mt-5">
          <button
            type="button"
            onClick={() => setFiltro('todas')}
            className={`px-4 py-2 rounded-xl text-xs font-bold ${
              filtro === 'todas' ? 'bg-[#324855] text-white' : 'bg-white border border-gray-200'
            }`}
          >
            Todas
          </button>
          <button
            type="button"
            onClick={() => setFiltro('nao_lidas')}
            className={`px-4 py-2 rounded-xl text-xs font-bold ${
              filtro === 'nao_lidas' ? 'bg-[#324855] text-white' : 'bg-white border border-gray-200'
            }`}
          >
            Não lidas
          </button>
          <button
            type="button"
            onClick={marcarTodas}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-[#E35336] text-white"
          >
            Marcar todas como lidas
          </button>
        </div>

        <div className="space-y-3 mt-6">
          {carregando && <p className="text-sm text-gray-500">Carregando...</p>}
          {!carregando && filtradas.length === 0 && (
            <p className="bg-white rounded-2xl p-8 text-center text-sm text-gray-500">
              Nenhuma notificação neste filtro.
            </p>
          )}
          {filtradas.map((item) => (
            <article
              key={item.id}
              className={`bg-white rounded-2xl border p-5 ${
                item.lida ? 'border-gray-100' : 'border-amber-200 bg-amber-50'
              }`}
            >
              <button type="button" onClick={() => abrir(item)} className="w-full text-left">
                <div className="flex justify-between gap-3">
                  <h2 className="font-extrabold">{item.titulo}</h2>
                  <span className="text-[11px] text-gray-400 shrink-0">
                    {tempoRelativo(item.created_at)}
                  </span>
                </div>
                <p className="text-sm text-gray-600 mt-2">{item.mensagem}</p>
              </button>
              <button
                type="button"
                onClick={() => apagar(item)}
                className="text-xs font-bold text-red-600 mt-3"
              >
                Apagar
              </button>
            </article>
          ))}
        </div>
      </main>
    </div>
  );
}
