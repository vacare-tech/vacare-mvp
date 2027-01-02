"use client";

import { useState, useEffect } from 'react';
import Link from 'next/link';
import BotaoNotificacoes from '@/components/BotaoNotificacoes';
import { supabase } from '@/lib/supabase';
import AvatarUsuario from '@/components/AvatarUsuario';

export default function Navbar() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [orgRecord, setOrgRecord] = useState(null);
  const [orgLoaded, setOrgLoaded] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [fotoUrl, setFotoUrl] = useState('');

  useEffect(() => {
    async function carregarContexto(userId) {
      setOrgLoaded(false);
      setOrgRecord(null);
      setIsAdmin(false);
      if (!userId) {
        setFotoUrl('');
        setOrgLoaded(true);
        return;
      }

      // Consulta o cadastro de organizador sem quebrar quando não existir.
      const { data: orgData, error: orgError } = await supabase
        .from('organizadores')
        .select('status')
        .eq('user_id', userId)
        .maybeSingle();
      if (orgError) {
        console.error('Erro ao consultar cadastro de organizador:', orgError);
      } else {
        setOrgRecord(orgData || null);
      }

      const { data: adminData, error: adminError } = await supabase.rpc('is_admin');
      if (adminError) {
        console.error('Erro ao verificar administrador:', adminError);
      } else {
        setIsAdmin(Boolean(adminData));
      }
      setOrgLoaded(true);
      const { data: perfil } = await supabase
        .from('perfis')
        .select('foto_url')
        .eq('id', userId)
        .maybeSingle();
      setFotoUrl(perfil?.foto_url || '');
    }

    async function getAuthUser() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        setUser(session?.user ?? null);
        await carregarContexto(session?.user?.id);
      } catch (err) {
        console.error("Error getting session:", err);
      } finally {
        setLoading(false);
      }
    }

    getAuthUser();

    function atualizarFoto(event) {
      setFotoUrl(event?.detail?.foto_url || '');
    }
    window.addEventListener('vacare:perfil-atualizado', atualizarFoto);

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      setUser(session?.user ?? null);
      await carregarContexto(session?.user?.id);
    });

    return () => {
      subscription?.unsubscribe();
      window.removeEventListener('vacare:perfil-atualizado', atualizarFoto);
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
  const organizadorAprovado = orgRecord?.status === 'aprovado';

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
                className="w-10 h-10 rounded-full overflow-hidden shadow-sm focus:outline-none hover:ring-2 hover:ring-[#E35336] transition cursor-pointer"
                title={fullName}
              >
                <AvatarUsuario fotoUrl={fotoUrl} nome={fullName} tamanho={40} />
              </button>

              {dropdownOpen && (
                <div className="absolute right-0 mt-2 w-[min(22rem,calc(100vw-2rem))] max-h-[calc(100vh-6rem)] overflow-y-auto bg-white rounded-2xl shadow-xl border border-gray-100 py-3 z-50 text-left">
                  <div className="px-4 pb-3 border-b border-gray-100 flex items-center gap-3">
                    <AvatarUsuario fotoUrl={fotoUrl} nome={fullName} tamanho={40} />
                    <div className="overflow-hidden">
                      <p className="font-bold text-sm text-[#324855] truncate" title={fullName}>{fullName}</p>
                      <p className="text-xs text-gray-500 truncate" title={user?.email}>{user?.email}</p>
                    </div>
                  </div>

                  <div className="pt-2">
                    <p className="px-4 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                      Conta / Viajante
                    </p>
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
                      href="/minha-conta/passageiros"
                      onClick={() => setDropdownOpen(false)}
                      className="flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-[#324855] hover:bg-gray-50 transition"
                    >
                      <span className="text-[#E35336]">👥</span> Meus passageiros
                    </Link>
                    <Link
                      href="/minha-conta/notificacoes"
                      onClick={() => setDropdownOpen(false)}
                      className="flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-[#324855] hover:bg-gray-50 transition"
                    >
                      <span className="text-[#E35336]">🔔</span> Notificações
                    </Link>
                    <Link
                      href="/contato"
                      onClick={() => setDropdownOpen(false)}
                      className="flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-[#324855] hover:bg-gray-50 transition"
                    >
                      <span className="text-[#E35336]">💬</span> Ajuda
                    </Link>

                    {isAdmin && (
                      <Link
                        href="/admin"
                        onClick={() => setDropdownOpen(false)}
                        className="flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-[#324855] hover:bg-gray-50 transition"
                      >
                        <span className="text-[#E35336]">🛡️</span> Painel administrativo
                      </Link>
                    )}
                    
                    <div className="my-2 border-t border-gray-100"></div>
                    <p className="px-4 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                      Área do Organizador
                    </p>

                    {orgLoaded && !orgRecord && (
                      <Link
                        href="/organizador"
                        onClick={() => setDropdownOpen(false)}
                        className="flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-[#324855] hover:bg-gray-50 transition"
                      >
                        <span className="text-[#E35336]">＋</span> Quero organizar excursões
                      </Link>
                    )}

                    {orgLoaded && orgRecord && (
                      <>
                        {organizadorAprovado ? (
                          <>
                            <Link
                              href="/organizador/painel"
                              onClick={() => setDropdownOpen(false)}
                              className="flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-[#324855] hover:bg-gray-50 transition"
                            >
                              <span className="text-[#E35336]">📊</span> Painel do Organizador
                            </Link>
                            <Link
                              href="/organizador/excursoes/nova"
                              onClick={() => setDropdownOpen(false)}
                              className="flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-[#324855] hover:bg-gray-50 transition"
                            >
                              <span className="text-[#E35336]">＋</span> Criar nova excursão
                            </Link>
                          </>
                        ) : (
                          <Link
                            href="/organizador/painel"
                            onClick={() => setDropdownOpen(false)}
                            className="flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-[#324855] hover:bg-gray-50 transition"
                          >
                            <span className="text-[#E35336]">📝</span>
                            {orgRecord.status === 'pendente'
                              ? 'Painel — cadastro pendente'
                              : orgRecord.status === 'rejeitado'
                              ? 'Painel — cadastro rejeitado'
                              : `Painel — cadastro: ${orgRecord.status || 'sem status'}`}
                          </Link>
                        )}
                      </>
                    )}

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
