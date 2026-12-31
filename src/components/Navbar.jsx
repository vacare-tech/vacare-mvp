"use client";

import { useState, useEffect } from 'react';
import Link from 'next/link';
import BotaoNotificacoes from '@/components/BotaoNotificacoes';
import { supabase } from '@/lib/supabase';

export default function Navbar() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dropdownOpen, setDropdownOpen] = useState(false);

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

  useEffect(() => {
    function handleClickOutside(event) {
      if (!event.target.closest('#user-menu-container')) {
        setDropdownOpen(false);
      }
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    window.location.href = "/";
  };

  const fullName = user?.user_metadata?.full_name || user?.email || "Usuário";
  const initial = fullName.charAt(0).toUpperCase();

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
      <nav className="shadow-sm px-6 py-4 flex justify-between items-center relative">
        <Link href="/" className="text-[28px] font-extrabold text-[#E35336] tracking-tight">
          Vacare
        </Link>
        
        <div className="flex items-center gap-4">
          {!loading && user ? (
            <>
            <BotaoNotificacoes userId={user.id} />
            <div id="user-menu-container" className="relative">
              <button
                onClick={() => setDropdownOpen(!dropdownOpen)}
                className="w-10 h-10 rounded-full bg-[#FFD0C7] text-[#E35336] font-extrabold flex items-center justify-center text-base shadow-sm focus:outline-none hover:ring-2 hover:ring-[#E35336] transition cursor-pointer"
                title={fullName}
              >
                {initial}
              </button>

              {dropdownOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-gray-100 py-3 z-50 text-left">
                  <div className="px-4 pb-3 border-b border-gray-100 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-[#FFD0C7] text-[#E35336] font-extrabold flex items-center justify-center text-base shrink-0">
                      {initial}
                    </div>
                    <div className="overflow-hidden">
                      <p className="font-bold text-sm text-[#324855] truncate" title={fullName}>{fullName}</p>
                      <p className="text-xs text-gray-500 truncate" title={user?.email}>{user?.email}</p>
                    </div>
                  </div>

                  <div className="pt-2">
                    <Link
                      href="/minha-conta"
                      onClick={() => setDropdownOpen(false)}
                      className="flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-[#324855] hover:bg-gray-50 transition"
                    >
                      <span className="text-[#E35336]">👤</span> Minha conta
                    </Link>
                    <Link
                      href="/minha-conta/viagens"
                      onClick={() => setDropdownOpen(false)}
                      className="flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-[#324855] hover:bg-gray-50 transition"
                    >
                      <span className="text-[#E35336]">✈️</span> Minhas viagens
                    </Link>
                    <Link
                      href="/contato"
                      onClick={() => setDropdownOpen(false)}
                      className="flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-[#324855] hover:bg-gray-50 transition"
                    >
                      <span className="text-[#E35336]">💬</span> Ajuda
                    </Link>
                    
                    <div className="my-2 border-t border-gray-100"></div>

                    <button
                      onClick={() => {
                        setDropdownOpen(false);
                        handleSignOut();
                      }}
                      className="w-full text-left flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50 transition cursor-pointer"
                    >
                      <span>🚪</span> Sair
                    </button>
                  </div>
                </div>
              )}
            </div>
            </>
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
