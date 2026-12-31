'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

export default function BannerCadastroIncompleto() {
  const [mostrar, setMostrar] = useState(false);

  async function verificar(userId) {
    if (!userId) {
      setMostrar(false);
      return;
    }
    const { data } = await supabase
      .from('perfis')
      .select('cpf')
      .eq('id', userId)
      .maybeSingle();
    setMostrar(!data?.cpf);
  }

  useEffect(() => {
    async function iniciar() {
      const { data: { session } } = await supabase.auth.getSession();
      await verificar(session?.user?.id);
    }
    iniciar();
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => verificar(session?.user?.id)
    );
    const atualizar = () => iniciar();
    window.addEventListener('vacare:perfil-atualizado', atualizar);
    return () => {
      subscription?.unsubscribe();
      window.removeEventListener('vacare:perfil-atualizado', atualizar);
    };
  }, []);

  if (!mostrar) return null;
  return (
    <div className="bg-amber-50 border-b border-amber-200 px-4 py-3 text-center text-sm text-amber-900">
      <span className="font-bold">Cadastro incompleto:</span> informe seu CPF para concluir seu cadastro.
      Você pode pesquisar viagens, mas reservar vagas, salvar passageiros ou organizar excursões fica bloqueado.
      {' '}
      <Link href="/minha-conta#cpf" className="font-bold underline">
        Completar cadastro
      </Link>
    </div>
  );
}
