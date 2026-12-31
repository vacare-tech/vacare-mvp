'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import { supabase } from '@/lib/supabase';

export default function MinhaConta() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function checkAuthAndOrg() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.user) {
          router.push('/login');
          return;
        }
      } catch (err) {
        console.error('Erro ao carregar dados da conta:', err);
      } finally {
        setLoading(false);
      }
    }
    checkAuthAndOrg();
  }, [router]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8F8F8] font-sans text-[#324855]">
        <Navbar />
        <div className="flex justify-center items-center py-24">
          <p className="text-sm font-semibold text-gray-500">Carregando...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F8F8] font-sans text-[#324855]">
      <Navbar />

      <main className="max-w-xl mx-auto px-4 py-12">
        <h1 className="text-3xl font-extrabold text-[#324855] mb-8 text-center md:text-left">
          Minha conta
        </h1>

        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm divide-y divide-gray-100 overflow-hidden">
          {/* Editar dados da conta */}
          <Link
            href="/minha-conta/dados"
            className="flex items-center justify-between p-6 hover:bg-gray-50 transition group"
          >
            <div>
              <h2 className="font-bold text-base text-[#324855] group-hover:text-[#E35336] transition">
                Editar dados da conta
              </h2>
              <p className="text-xs text-gray-500 mt-1 font-medium">
                Nome completo e informações do seu perfil
              </p>
            </div>
            <span className="text-[#E35336] text-xl font-bold group-hover:translate-x-1 transition-transform">
              →
            </span>
          </Link>

          {/* Minhas viagens */}
          <Link
            href="/minha-conta/viagens"
            className="flex items-center justify-between p-6 hover:bg-gray-50 transition group"
          >
            <div>
              <h2 className="font-bold text-base text-[#324855] group-hover:text-[#E35336] transition">
                Minhas viagens
              </h2>
              <p className="text-xs text-gray-500 mt-1 font-medium">
                Acompanhe suas excursões reservadas
              </p>
            </div>
            <span className="text-[#E35336] text-xl font-bold group-hover:translate-x-1 transition-transform">
              →
            </span>
          </Link>

          {/* Meus passageiros */}
          <Link
            href="/minha-conta/passageiros"
            className="flex items-center justify-between p-6 hover:bg-gray-50 transition group"
          >
            <div>
              <h2 className="font-bold text-base text-[#324855] group-hover:text-[#E35336] transition">
                Meus passageiros
              </h2>
              <p className="text-xs text-gray-500 mt-1 font-medium">
                Cadastre acompanhantes para reservar mais rápido
              </p>
            </div>
            <span className="text-[#E35336] text-xl font-bold group-hover:translate-x-1 transition-transform">
              →
            </span>
          </Link>

          {/* Notificações */}
          <Link
            href="/minha-conta/notificacoes"
            className="flex items-center justify-between p-6 hover:bg-gray-50 transition group"
          >
            <div>
              <h2 className="font-bold text-base text-[#324855] group-hover:text-[#E35336] transition">
                Notificações
              </h2>
              <p className="text-xs text-gray-500 mt-1 font-medium">
                Veja avisos de aprovações, reservas e pagamentos
              </p>
            </div>
            <span className="text-[#E35336] text-xl font-bold group-hover:translate-x-1 transition-transform">
              →
            </span>
          </Link>

          {/* Alterar senha */}
          <Link
            href="/esqueci-senha"
            className="flex items-center justify-between p-6 hover:bg-gray-50 transition group"
          >
            <div>
              <h2 className="font-bold text-base text-[#324855] group-hover:text-[#E35336] transition">
                Alterar senha
              </h2>
              <p className="text-xs text-gray-500 mt-1 font-medium">
                Envie um link de redefinição para o seu e-mail
              </p>
            </div>
            <span className="text-[#E35336] text-xl font-bold group-hover:translate-x-1 transition-transform">
              →
            </span>
          </Link>
        </div>

      </main>
    </div>
  );
}