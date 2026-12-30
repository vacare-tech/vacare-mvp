'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import { supabase } from '@/lib/supabase';

export default function MinhasViagens() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function checkAuth() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.user) {
          router.push('/login');
          return;
        }
      } catch (err) {
        console.error("Erro ao verificar sessão:", err);
      } finally {
        setLoading(false);
      }
    }
    checkAuth();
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

  return (
    <div className="min-h-screen bg-[#F8F8F8] font-sans text-[#324855]">
      <Navbar />
      
      <main className="max-w-xl mx-auto px-4 py-12">
        <div className="mb-6">
          <Link
            href="/minha-conta"
            className="text-xs font-bold text-[#E35336] hover:underline flex items-center gap-1.5"
          >
            ← Voltar para Minha conta
          </Link>
        </div>

        <h1 className="text-3xl font-extrabold text-[#324855] mb-8">
          Minhas viagens
        </h1>

        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-10 text-center">
          <div className="text-5xl mb-4">✈️</div>
          <h2 className="text-xl font-extrabold text-[#324855] mb-2">
            Nenhuma viagem reservada ainda
          </h2>
          <p className="text-sm text-gray-500 mb-8 font-medium leading-relaxed max-w-sm mx-auto">
            Você ainda não garantiu sua vaga em nenhuma excursão. Explore nossas viagens verificadas e viva experiências incríveis com segurança!
          </p>
          <Link
            href="/"
            className="inline-block bg-[#E35336] hover:bg-[#c84126] text-white font-bold py-3.5 px-8 rounded-xl transition shadow cursor-pointer text-sm"
          >
            Explorar excursões
          </Link>
        </div>
      </main>
    </div>
  );
}
