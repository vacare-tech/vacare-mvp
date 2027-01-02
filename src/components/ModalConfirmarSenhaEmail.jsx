'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';

export default function ModalConfirmarSenhaEmail({ open, onClose, onRevelado }) {
  const [senha, setSenha] = useState('');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [erro, setErro] = useState('');
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  async function confirmar(e) {
    e.preventDefault();
    setErro('');
    setLoading(true);
    try {
      const { data:{session} } = await supabase.auth.getSession();
      const response = await fetch('/api/minha-conta/revelar-email', {
        method:'POST',
        headers:{
          'Content-Type':'application/json',
          Authorization:`Bearer ${session?.access_token || ''}`,
        },
        body:JSON.stringify({ senha }),
      });
      const data = await response.json();
      if (!response.ok || !data.email) {
        throw new Error(data.erro || 'Não foi possível revelar o e-mail.');
      }
      onRevelado(data.email);
      setSenha('');
      onClose();
    } catch (error) {
      setErro(error.message || 'Não foi possível revelar o e-mail.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-xl">
        <h2 className="text-lg font-extrabold text-[#324855]">Confirme sua senha atual</h2>
        <p className="text-sm text-gray-500 mt-2">
          Sua senha é necessária para revelar o e-mail da conta.
        </p>
        <form onSubmit={confirmar} className="mt-4">
          <div className="relative">
            <input
              required
              type={mostrarSenha?'text':'password'}
              value={senha}
              onChange={(e)=>setSenha(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 pr-12"
              placeholder="Senha atual"
            />
            <button
              type="button"
              onClick={()=>setMostrarSenha((v)=>!v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#E35336]"
              aria-label={mostrarSenha?'Ocultar senha':'Mostrar senha'}
            >
              {mostrarSenha?'◉':'◎'}
            </button>
          </div>
          {erro&&<p className="text-xs font-bold text-red-700 mt-3">{erro}</p>}
          <div className="flex justify-end gap-2 mt-5">
            <button type="button" onClick={onClose} className="border border-slate-300 text-[#324855] text-xs font-bold px-4 py-2 rounded-lg">
              Cancelar
            </button>
            <button disabled={loading} className="bg-[#E35336] hover:bg-[#c94429] disabled:opacity-50 text-white text-xs font-bold px-4 py-2 rounded-lg">
              {loading?'Confirmando...':'Confirmar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
