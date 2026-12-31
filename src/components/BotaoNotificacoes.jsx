'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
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

export default function BotaoNotificacoes({ userId }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [notificacoes, setNotificacoes] = useState([]);
  const [carregando, setCarregando] = useState(false);

  async function carregar() {
    if (!userId) return;
    setCarregando(true);
    const { data, error } = await supabase
      .from('notificacoes')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(10);
    if (!error) setNotificacoes(data || []);
    setCarregando(false);
  }

  useEffect(() => {
    carregar();
    const intervalo = setInterval(carregar, 60000);
    const aoFocar = () => carregar();
    window.addEventListener('focus', aoFocar);
    return () => {
      clearInterval(intervalo);
      window.removeEventListener('focus', aoFocar);
    };
  }, [userId]);

  async function marcarTodas() {
    await supabase
      .from('notificacoes')
      .update({ lida: true })
      .eq('user_id', userId)
      .eq('lida', false);
    await carregar();
  }

  async function abrirNotificacao(item) {
    if (!item.lida) {
      await supabase
        .from('notificacoes')
        .update({ lida: true })
        .eq('id', item.id)
        .eq('user_id', userId);
    }
    setAberto(false);
    router.push(item.link || '/minha-conta/notificacoes');
  }

  const naoLidas = notificacoes.filter((item) => !item.lida).length;

  return (
    <div className="relative" id="notification-container">
      <button
        type="button"
        onClick={() => {
          setAberto((valor) => !valor);
          carregar();
        }}
        className="relative w-10 h-10 rounded-full border border-gray-200 text-[#324855] flex items-center justify-center hover:bg-gray-50"
        title="Notificações"
      >
        <span aria-hidden="true" className="text-lg">🔔</span>
        {naoLidas > 0 && (
          <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-[#E35336] text-white text-[10px] font-bold flex items-center justify-center">
            {naoLidas > 99 ? '99+' : naoLidas}
          </span>
        )}
      </button>

      {aberto && (
        <div className="absolute right-0 mt-2 w-[min(22rem,calc(100vw-2rem))] bg-white rounded-2xl shadow-xl border border-gray-100 z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex justify-between items-center">
            <p className="font-extrabold text-sm text-[#324855]">Notificações</p>
            <button type="button" onClick={marcarTodas} className="text-[11px] font-bold text-[#E35336]">
              Marcar todas como lidas
            </button>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {carregando && <p className="p-4 text-xs text-gray-500">Carregando...</p>}
            {!carregando && notificacoes.length === 0 && (
              <p className="p-5 text-xs text-gray-500 text-center">Nenhuma notificação.</p>
            )}
            {notificacoes.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => abrirNotificacao(item)}
                className={`w-full text-left px-4 py-3 border-b border-gray-50 hover:bg-gray-50 ${
                  item.lida ? '' : 'bg-[#FFD0C7]/20'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-xs font-extrabold text-[#324855]">{item.titulo}</p>
                  <span className="text-[10px] text-gray-400 shrink-0">
                    {tempoRelativo(item.created_at)}
                  </span>
                </div>
                <p className="text-[11px] text-gray-600 mt-1 line-clamp-2">{item.mensagem}</p>
              </button>
            ))}
          </div>
          <div className="p-3 border-t border-gray-100 text-center">
            <Link
              href="/minha-conta/notificacoes"
              onClick={() => setAberto(false)}
              className="text-xs font-bold text-[#324855]"
            >
              Ver todas
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
