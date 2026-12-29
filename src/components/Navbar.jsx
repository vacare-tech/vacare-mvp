"use client";

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

export default function Navbar() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function getAuthUser() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        setUser(session?.user ?? null);
      } catch (err) {
        console.error("Error getting session:", err);
      } finally {
        setLoading(false);
      }
    }

    getAuthUser();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => {
      subscription?.unsubscribe();
    };
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    window.location.href = "/";
  };

  const displayName = user?.user_metadata?.full_name || user?.email || "Minha Conta";

  return (
    <header className="bg-white">
      {/* Top Utility Bar */}
      <div className="hidden md:flex justify-between items-center px-6 py-2 border-b border-gray-100 bg-[#F8F8F8] text-[13px] font-semibold">
        <span className="text-[#324855] text-xs">
          <span className="text-[#E35336] mr-1">✓</span> Sistema de Viagens Verificadas
        </span>
        <div className="flex items-center">
          <Link href="/sobre" className="text-[#324855] hover:text-[#E35336] transition ml-5">Sobre Nós</Link>
          <Link href="/contato" className="text-[#324855] hover:text-[#E35336] transition ml-5">Contato</Link>
        </div>
      </div>

      {/* Main Header */}
      <nav className="shadow-sm px-6 py-4 flex justify-between items-center">
        <Link href="/" className="text-[28px] font-extrabold text-[#E35336] tracking-tight">
          Vacare
        </Link>
        
        <div className="flex items-center gap-4">
          {!loading && user ? (
            <div className="flex items-center gap-3">
              <span className="text-sm font-bold text-[#324855] hidden sm:inline-block max-w-[180px] truncate" title={displayName}>
                {displayName}
              </span>
              <button
                onClick={handleSignOut}
                className="bg-gray-100 hover:bg-gray-200 text-[#324855] px-4 py-2 rounded-lg font-bold text-xs transition cursor-pointer"
              >
                Sair
              </button>
            </div>
          ) : !loading ? (
            <div className="flex items-center gap-2 sm:gap-3">
              <Link
                href="/login"
                className="text-[#324855] hover:text-[#E35336] px-3 py-2 rounded-lg font-bold text-sm transition"
              >
                Entrar
              </Link>
              <Link
                href="/cadastro"
                className="bg-[#E35336] hover:bg-[#c84126] text-white px-4 py-2 rounded-lg font-bold text-sm transition shadow-sm"
              >
                Criar conta
              </Link>
            </div>
          ) : null}
        </div>
      </nav>
    </header>
  );
}
