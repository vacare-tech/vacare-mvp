'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import { supabase } from '@/lib/supabase';
import { formatarTelefone, limparDigitos, telefoneValido } from '@/lib/validacoesViajante';
import { mascararEmail } from '@/lib/mascaraEmail';
import ModalConfirmarSenhaEmail from '@/components/ModalConfirmarSenhaEmail';

export default function EditarDados() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [user, setUser] = useState(null);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [emailOriginal, setEmailOriginal] = useState('');
  const [telefone, setTelefone] = useState('');
  const [telefoneOriginal, setTelefoneOriginal] = useState('');
  const [senhaAtual, setSenhaAtual] = useState('');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [modalContato, setModalContato] = useState(false);
  const [feedbackContato, setFeedbackContato] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [emailRevelado, setEmailRevelado] = useState(false);
  const [modalEmail, setModalEmail] = useState(false);

  useEffect(() => {
    async function loadUserData() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.user) {
          router.push('/login');
          return;
        }
        const currentUser = session.user;
        setUser(currentUser);
        setEmail(currentUser.email || '');
        setEmailOriginal(currentUser.email || '');

        // Load name from public.perfis
        const { data: profileData, error: profileError } = await supabase
          .from('perfis')
          .select('nome,whatsapp,telefone')
          .eq('id', currentUser.id)
          .maybeSingle();

        if (profileData && profileData.nome) {
          setNome(profileData.nome);
        } else if (currentUser.user_metadata?.full_name) {
          setNome(currentUser.user_metadata.full_name);
        }
        const telefoneAtual = String(
          profileData?.whatsapp || profileData?.telefone || currentUser.user_metadata?.phone || ''
        ).replace(/\D/g,'');
        setTelefone(formatarTelefone(telefoneAtual));
        setTelefoneOriginal(telefoneAtual);
      } catch (err) {
        console.error("Erro ao carregar perfil:", err);
        setErrorMsg('Não foi possível carregar os dados do perfil.');
      } finally {
        setLoading(false);
      }
    }
    loadUserData();
  }, [router]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!nome.trim()) {
      setErrorMsg('O nome completo não pode estar vazio.');
      return;
    }

    setSaving(true);
    setSuccessMsg('');
    setErrorMsg('');

    try {
      // 1. Update public.perfis (ONLY nome column, per RLS and rules)
      const { error: perfilError } = await supabase
        .from('perfis')
        .update({ nome: nome.trim() })
        .eq('id', user.id);

      if (perfilError) {
        console.error('Erro ao atualizar perfil:', perfilError);
        setErrorMsg('Erro ao atualizar o perfil. Tente novamente.');
        setSaving(false);
        return;
      }

      // 2. Update user metadata for Navbar synchronization
      const { error: authError } = await supabase.auth.updateUser({
        data: { full_name: nome.trim() },
      });

      if (authError) {
        console.error('Erro ao atualizar dados de autenticação:', authError);
      }

      setSuccessMsg('Dados atualizados com sucesso!');
    } catch (err) {
      console.error('Erro inesperado:', err);
      setErrorMsg('Ocorreu um erro inesperado. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  async function abrirModalContato() {
    setFeedbackContato('');
    setSenhaAtual('');
    setModalContato(true);
  }

  async function salvarContato() {
    setFeedbackContato('');
    const novoTelefone = limparDigitos(telefone);
    const telefoneMudou = novoTelefone !== telefoneOriginal;
    const emailMudou =
      email.trim().toLowerCase() !== emailOriginal.trim().toLowerCase();
    if (!telefoneMudou && !emailMudou) {
      setFeedbackContato('Nenhuma alteração de e-mail ou telefone informada.');
      return;
    }
    if (novoTelefone && !telefoneValido(novoTelefone)) {
      setFeedbackContato('Telefone deve ter 10 ou 11 dígitos.');
      return;
    }
    if (!senhaAtual) {
      setFeedbackContato('Informe a senha atual.');
      return;
    }
    const { data:{session} } = await supabase.auth.getSession();
    const response = await fetch('/api/minha-conta/atualizar-contato',{
      method:'POST',
      headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${session?.access_token || ''}` },
      body:JSON.stringify({
        senhaAtual,
        novoEmail:emailMudou ? email : '',
        novoTelefone,
      }),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      setFeedbackContato(data.erro || 'Não foi possível atualizar.');
      return;
    }
    await supabase.auth.refreshSession();
    setModalContato(false);
    setSenhaAtual('');
    setTelefoneOriginal(novoTelefone);
    setEmailOriginal(email.trim().toLowerCase());
    const mensagem = telefoneMudou && emailMudou
      ? 'E-mail e telefone atualizados com sucesso!'
      : telefoneMudou
      ? 'Telefone atualizado com sucesso!'
      : 'E-mail atualizado com sucesso!';
    setSuccessMsg(mensagem);
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8F8F8] font-sans text-[#324855]">
        <Navbar />
        <div className="flex justify-center items-center py-24">
          <p className="text-sm font-semibold text-gray-500">Carregando dados...</p>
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

        <h1 className="text-3xl font-extrabold text-[#324855] mb-2">
          Editar dados da conta
        </h1>
        <p className="text-sm text-gray-500 mb-8 font-medium">
          Atualize seu nome, e-mail, telefone e informações do perfil.
        </p>

        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8">
          {successMsg && (
            <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-xl text-green-800 text-sm font-semibold">
              {successMsg}
            </div>
          )}

          {errorMsg && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm font-semibold">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-2">
                Nome Completo *
              </label>
              <input
                type="text"
                required
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Seu nome completo"
                className="w-full border border-gray-300 rounded-xl px-4 py-3.5 text-sm focus:outline-none focus:border-[#E35336] font-medium text-[#324855]"
              />
            </div>

            <div className="pt-4 flex gap-3">
              <Link
                href="/minha-conta"
                className="flex-1 bg-gray-100 hover:bg-gray-200 text-[#324855] text-center font-bold py-3.5 rounded-xl transition text-sm flex items-center justify-center"
              >
                Cancelar
              </Link>
              <button
                type="submit"
                disabled={saving}
                className="flex-2 bg-[#E35336] hover:bg-[#c84126] text-white font-bold py-3.5 px-6 rounded-xl transition shadow cursor-pointer text-sm disabled:opacity-50"
              >
                {saving ? "Salvando..." : "Salvar Alterações"}
              </button>
            </div>
          </form>
        </div>

        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 mt-6">
          <h2 className="font-extrabold text-lg text-[#324855]">E-mail e telefone</h2>
          <p className="text-sm text-slate-500 mt-1">
            Mantenha seus dados de contato atualizados. Por segurança, pediremos sua senha atual ao salvar.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
            <div>
              <label htmlFor="email-acesso" className="block text-sm font-semibold text-[#324855] mb-1.5">E-mail de acesso</label>
              <div className="flex gap-2">
                <input
                  id="email-acesso"
                  value={emailRevelado ? email : mascararEmail(emailOriginal)}
                  onChange={(e)=>setEmail(e.target.value)}
                  readOnly={!emailRevelado}
                  type="email"
                  placeholder="seuemail@exemplo.com"
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 focus:border-[#E35336] focus:ring-2 focus:ring-[#FFD0C7] outline-none"
                />
                <button
                  type="button"
                  onClick={()=>emailRevelado ? setEmailRevelado(false) : setModalEmail(true)}
                  className="shrink-0 text-xs font-bold text-[#E35336] px-2"
                >
                  {emailRevelado?'Ocultar e-mail':'Ver e-mail'}
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="telefone-contato" className="block text-sm font-semibold text-[#324855] mb-1.5">Telefone de contato</label>
              <input
                id="telefone-contato"
                value={telefone}
                onChange={(e)=>setTelefone(formatarTelefone(e.target.value))}
                inputMode="tel"
                maxLength={15}
                placeholder="(00) 00000-0000"
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 focus:border-[#E35336] focus:ring-2 focus:ring-[#FFD0C7] outline-none"
              />
            </div>
          </div>
          <div className="border-t border-slate-100 pt-4 mt-5">
            <button
              type="button"
              onClick={abrirModalContato}
              className="bg-[#324855] hover:bg-[#263842] text-white text-sm font-bold px-5 py-2.5 rounded-xl"
            >
              Salvar alterações
            </button>
          </div>
        </section>
      </main>

      {modalContato && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full">
            <h2 className="font-extrabold text-lg">Confirme sua senha atual</h2>
            <div className="relative mt-4">
              <input
                required
                type={mostrarSenha?'text':'password'}
                value={senhaAtual}
                onChange={(e)=>setSenhaAtual(e.target.value)}
                className="w-full border rounded-xl px-3 py-3 pr-12"
              />
              <button
                type="button"
                aria-label={mostrarSenha?'Ocultar senha':'Mostrar senha'}
                onClick={()=>setMostrarSenha((v)=>!v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#E35336]"
              >
                {mostrarSenha?'◉':'◎'}
              </button>
            </div>
            {feedbackContato && <p className="text-xs font-bold text-red-700 mt-3">{feedbackContato}</p>}
            <div className="flex gap-2 justify-end mt-5">
              <button type="button" onClick={()=>setModalContato(false)} className="border px-4 py-2 rounded-lg text-xs font-bold">Cancelar</button>
              <button type="button" onClick={salvarContato} className="bg-[#E35336] text-white px-4 py-2 rounded-lg text-xs font-bold">Confirmar</button>
            </div>
          </div>
        </div>
      )}
      <ModalConfirmarSenhaEmail
        open={modalEmail}
        onClose={()=>setModalEmail(false)}
        onRevelado={(emailReal)=>{
          setEmail(emailReal);
          setEmailOriginal(emailReal);
          setEmailRevelado(true);
        }}
      />
    </div>
  );
}
