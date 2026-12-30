'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import { supabase } from '@/lib/supabase';

export default function EditarDados() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [user, setUser] = useState(null);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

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

        // Load name from public.perfis
        const { data: profileData, error: profileError } = await supabase
          .from('perfis')
          .select('nome')
          .eq('id', currentUser.id)
          .maybeSingle();

        if (profileData && profileData.nome) {
          setNome(profileData.nome);
        } else if (currentUser.user_metadata?.full_name) {
          setNome(currentUser.user_metadata.full_name);
        }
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
          Atualize suas informações pessoais de identificação.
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

            <div>
              <label className="block text-xs font-bold text-gray-600 mb-2">
                E-mail (somente leitura)
              </label>
              <input
                type="email"
                disabled
                value={email}
                className="w-full border border-gray-200 bg-gray-100 rounded-xl px-4 py-3.5 text-sm text-gray-500 font-medium cursor-not-allowed"
              />
              <p className="text-[11px] text-gray-400 mt-1.5">
                O e-mail da conta está vinculado às suas credenciais de acesso e não pode ser alterado diretamente aqui.
              </p>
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
      </main>
    </div>
  );
}
