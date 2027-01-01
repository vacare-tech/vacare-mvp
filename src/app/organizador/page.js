'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import { supabase } from '@/lib/supabase';
import { buscarEstadoCpf } from '@/lib/cpfUsuario';

export default function Organizador() {
  const [mostrarForm, setMostrarForm] = useState(false);
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [organizadorRecord, setOrganizadorRecord] = useState(null);
  const [temCpf, setTemCpf] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  // Form fields
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [cidade, setCidade] = useState('');
  const [experiencia, setExperiencia] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [enviado, setEnviado] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    async function checkUserAndOrganizer() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const currentUser = session?.user ?? null;
        setUser(currentUser);
        if (currentUser) {
          if (currentUser.email) setEmail(currentUser.email);
          if (currentUser.user_metadata?.full_name) setNome(currentUser.user_metadata.full_name);
          const { data: adminData } = await supabase.rpc('is_admin');
          const admin = Boolean(adminData);
          setIsAdmin(admin);
          if (!admin) {
            const estadoCpf = await buscarEstadoCpf(
              supabase,
              currentUser.id,
              currentUser.user_metadata?.cpf
            );
            setTemCpf(estadoCpf.temCpf);
          }

          // Check if user already has a row in organizadores
          const { data: orgData, error: orgError } = await supabase
            .from('organizadores')
            .select('*')
            .eq('user_id', currentUser.id)
            .maybeSingle();

          if (orgData) {
            setOrganizadorRecord(orgData);
          }
        }
      } catch (err) {
        console.error("Error checking session in organizador:", err);
      } finally {
        setAuthLoading(false);
      }
    }
    checkUserAndOrganizer();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!nome || !email || !whatsapp) {
      setErrorMsg('Por favor, preencha os campos obrigatórios.');
      return;
    }

    if (!user) {
      if (password.length < 8) {
        setErrorMsg('A senha deve ter no mínimo 8 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('As senhas não coincidem.');
        return;
      }
    }

    setLoading(true);
    setErrorMsg('');

    try {
      // 1. When user is NOT logged in: call signUp only (trigger handles insert)
      if (!user) {
        const { error: authError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: nome.trim(),
              cadastro_organizador: "true",
              whatsapp,
              cidade,
              experiencia,
            },
          },
        });

        if (authError) {
          console.error('Auth signUp error:', authError.message);
        }

        // Maintain neutral success message (without revealing if email exists)
        setEnviado(true);
      } else {
        // 2. When user IS logged in: insert into organizadores table
        const { data: insertedOrg, error: dbError } = await supabase.from('organizadores').insert([
          {
            user_id: user.id,
            nome: nome.trim(),
            email: user.email || email,
            whatsapp,
            cidade,
            experiencia,
            status: 'pendente',
          }
        ]).select().maybeSingle();

        if (dbError) {
          console.error('Supabase DB error:', dbError.message);
          setErrorMsg('Ocorreu um erro ao enviar sua solicitação. Tente novamente.');
        } else {
          if (insertedOrg) {
            setOrganizadorRecord(insertedOrg);
          } else {
            setOrganizadorRecord({ status: 'pendente', nome: nome.trim() });
          }
          setEnviado(true);
        }
      }
    } catch (err) {
      console.error('Unexpected error:', err);
      setErrorMsg('Ocorreu um erro inesperado. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  const displayName = user?.user_metadata?.full_name || user?.email || "Usuário Conectado";

  return (
    <div className="min-h-screen bg-[#f7fafc] font-sans text-[#324855]">
      <Navbar />
      
      <main className="container mx-auto px-4 py-16 flex justify-center">
        <div className="bg-white p-10 rounded-3xl shadow-sm text-center max-w-2xl w-full border border-gray-100">
          
          <div className="text-5xl mb-6 text-[#FF7E70]">🚀</div>
          
          <h1 className="text-3xl md:text-4xl font-extrabold text-gray-900 mb-4">
            Tire sua excursão do WhatsApp
          </h1>
          
          <p className="text-lg text-gray-500 mb-8 font-medium leading-relaxed">
            Cadastre suas viagens, use nossa precificação automatizada por lotes, emita QR Codes para check-in e ofereça segurança de verdade para suas passageiras.
          </p>
          
          <div className="p-6 bg-gray-50 rounded-2xl mb-8 text-left border border-gray-100">
            <h6 className="font-bold text-gray-900 mb-3 flex items-center text-lg">
              <span className="text-green-500 mr-2 text-xl">✓</span> O que você ganha entrando para a plataforma:
            </h6>
            <ul className="text-sm md:text-base text-gray-600 space-y-3 font-medium ml-1">
              <li>• Sistema automático de cobrança via PIX e Cartão de Crédito.</li>
              <li>• Selo de Hotel Verificado pela nossa auditoria manual avançada.</li>
              <li>• Painel de bordo mobile com sistema integrado de leitura de QR Code.</li>
            </ul>
          </div>

          {authLoading ? (
            <div className="py-8 text-sm text-gray-500">Carregando informações da conta...</div>
          ) : organizadorRecord ? (
            <div className="p-6 bg-blue-50 border border-blue-200 rounded-2xl text-center">
              <h3 className="text-2xl font-bold text-[#324855] mb-2">Status da sua Solicitação</h3>
              <p className="text-sm text-gray-600 mb-4 leading-relaxed">
                Olá, <strong>{organizadorRecord.nome || displayName}</strong>! Você já possui um cadastro de organizador em nosso sistema.
              </p>
              <div className="inline-block px-4 py-2 rounded-full text-sm font-bold mb-6 capitalize bg-amber-100 text-amber-800 border border-amber-200">
                Status: {organizadorRecord.status}
              </div>
              {organizadorRecord.status === 'aprovado' && (
                <p className="text-xs text-green-700 mb-6 font-medium">
                  Seu perfil está aprovado! Você já pode gerenciar e publicar suas excursões.
                </p>
              )}
              {organizadorRecord.status === 'pendente' && (
                <p className="text-xs text-amber-700 mb-6 font-medium">
                  Sua solicitação está em análise manual pela nossa equipe. Entraremos em contato em breve.
                </p>
              )}
              {organizadorRecord.status === 'rejeitado' && (
                <p className="text-xs text-red-700 mb-6 font-medium">
                  Sua solicitação foi rejeitada. Entre em contato com o suporte para mais informações.
                </p>
              )}
              <div>
                <Link
                  href="/"
                  className="bg-[#E35336] text-white px-6 py-2.5 rounded-full font-bold text-sm hover:bg-[#c84126] transition inline-block"
                >
                  Voltar ao Início
                </Link>
              </div>
            </div>
          ) : enviado ? (
            <div className="p-6 bg-green-50 border border-green-200 rounded-2xl text-center">
              <h3 className="text-2xl font-bold text-green-800 mb-2">Solicitação Enviada com Sucesso!</h3>
              <p className="text-sm text-green-700 mb-6 leading-relaxed">
                Obrigada, <strong>{nome}</strong>! Seus dados foram enviados. {!user && "Caso tenha criado uma nova conta, verifique sua caixa de entrada para confirmar seu e-mail. "}Seu perfil de organizadora ficará pendente de verificação manual antes de publicar viagens.
              </p>
              <button
                onClick={() => {
                  setEnviado(false);
                  setMostrarForm(false);
                  if (!user) {
                    setNome('');
                    setEmail('');
                    setWhatsapp('');
                    setCidade('');
                    setExperiencia('');
                    setPassword('');
                    setConfirmPassword('');
                  }
                  setErrorMsg('');
                }}
                className="bg-[#E35336] text-white px-6 py-2.5 rounded-full font-bold text-sm hover:bg-[#c84126] transition cursor-pointer"
              >
                Voltar ao Início
              </button>
            </div>
          ) : !mostrarForm ? (
            <button 
              className="bg-[#E35336] text-white px-8 py-4 rounded-full font-bold text-lg hover:bg-[#c84126] transition shadow-lg w-full md:w-auto cursor-pointer"
              onClick={() => setMostrarForm(true)}
            >
              Quero me Cadastrar Gratuitamente
            </button>
          ) : (
            <form onSubmit={handleSubmit} className="text-left space-y-4 pt-4 border-t border-gray-100">
              <div className="flex justify-between items-center mb-2">
                <h3 className="text-xl font-bold text-[#324855]">Preencha seus dados de Organizadora</h3>
                {user && (
                  <span className="text-xs bg-emerald-50 text-emerald-700 font-semibold px-2.5 py-1 rounded-full border border-emerald-200">
                    Logada como: {displayName}
                  </span>
                )}
              </div>
              
              {user && (
                <p className="text-xs text-gray-500 mb-2 bg-blue-50 p-3 rounded-lg border border-blue-100">
                  Você está conectada. O envio abaixo solicitará o perfil de organizadora para análise manual utilizando seus dados atuais.
                </p>
              )}

              {errorMsg && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-xs font-semibold">
                  {errorMsg}
                </div>
              )}

              {!isAdmin && !temCpf && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 text-xs font-semibold">
                  Complete seu cadastro informando o CPF antes de enviar solicitação de organizador.
                  <Link href="/minha-conta#cpf" className="font-bold underline ml-1">
                    Completar cadastro
                  </Link>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Nome Completo *</label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex: Luana Lage"
                  className="w-full border border-gray-300 rounded-lg px-3.5 py-3 text-sm focus:outline-none focus:border-[#E35336]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">E-mail Profissional *</label>
                <input
                  type="email"
                  required
                  disabled={Boolean(user)}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="exemplo@viagens.com.br"
                  className="w-full border border-gray-300 rounded-lg px-3.5 py-3 text-sm focus:outline-none focus:border-[#E35336] disabled:bg-gray-100 disabled:text-gray-500"
                />
              </div>

              {!user && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-gray-600 mb-1">Senha (mínimo 8 caracteres) *</label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full border border-gray-300 rounded-lg px-3.5 py-3 text-sm focus:outline-none focus:border-[#E35336]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-600 mb-1">Confirmar Senha *</label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full border border-gray-300 rounded-lg px-3.5 py-3 text-sm focus:outline-none focus:border-[#E35336]"
                    />
                  </div>

                  <div className="text-xs text-gray-500 pt-1">
                    Já tem conta?{" "}
                    <Link href="/organizador/login" className="font-bold text-[#E35336] hover:underline">
                      Entrar
                    </Link>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">WhatsApp *</label>
                <input
                  type="text"
                  required
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="(31) 99999-9999"
                  className="w-full border border-gray-300 rounded-lg px-3.5 py-3 text-sm focus:outline-none focus:border-[#E35336]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Cidade / Estado de Atuação</label>
                <input
                  type="text"
                  value={cidade}
                  onChange={(e) => setCidade(e.target.value)}
                  placeholder="Ex: Belo Horizonte, MG"
                  className="w-full border border-gray-300 rounded-lg px-3.5 py-3 text-sm focus:outline-none focus:border-[#E35336]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Fale sobre suas excursões</label>
                <textarea
                  rows={3}
                  value={experiencia}
                  onChange={(e) => setExperiencia(e.target.value)}
                  placeholder="Quantas viagens você realiza por ano? Quais destinos?"
                  className="w-full border border-gray-300 rounded-lg px-3.5 py-3 text-sm focus:outline-none focus:border-[#E35336]"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setMostrarForm(false)}
                  className="flex-1 bg-gray-200 text-gray-700 font-bold py-3.5 rounded-lg hover:bg-gray-300 transition cursor-pointer text-sm"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading || (!isAdmin && !temCpf)}
                  className="flex-2 bg-[#E35336] hover:bg-[#c84126] text-white font-bold py-3.5 px-6 rounded-lg transition shadow cursor-pointer text-sm disabled:opacity-50"
                >
                  {loading ? "Enviando..." : "Concluir Cadastro"}
                </button>
              </div>
            </form>
          )}
          
        </div>
      </main>
    </div>
  );
}
