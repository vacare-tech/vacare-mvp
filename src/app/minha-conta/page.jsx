'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import { supabase } from '@/lib/supabase';
import { formatarCPF, limparCPF, validarCPF, formatarTelefone, limparDigitos, telefoneValido } from '@/lib/validacoesViajante';
import { buscarEstadoCpf } from '@/lib/cpfUsuario';

export default function MinhaConta() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [perfil, setPerfil] = useState(null);
  const [cpf, setCpf] = useState('');
  const [email, setEmail] = useState('');
  const [telefone, setTelefone] = useState('');
  const [senhaAtual, setSenhaAtual] = useState('');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [modalContato, setModalContato] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [tipoFeedback, setTipoFeedback] = useState('sucesso');
  const [feedbackContato, setFeedbackContato] = useState('');
  const [toast, setToast] = useState(null);

  useEffect(() => {
    async function checkAuthAndOrg() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.user) {
          router.push('/login');
          return;
        }
        const { data } = await supabase.from('perfis').select('*').eq('id',session.user.id).maybeSingle();
        const estadoCpf = await buscarEstadoCpf(
          supabase,
          session.user.id,
          session.user.user_metadata?.cpf
        );
        setPerfil(data || null);
        setPerfil((perfilAtual) => ({
          ...(perfilAtual || data || {}),
          cpf: estadoCpf.cpf || data?.cpf || '',
        }));
        setCpf(formatarCPF(estadoCpf.cpf || data?.cpf || ''));
        setEmail(session.user.email || '');
        setTelefone(formatarTelefone(data?.whatsapp || data?.telefone || session.user.user_metadata?.phone || ''));
      } catch (err) {
        console.error('Erro ao carregar dados da conta:', err);
      } finally {
        setLoading(false);
      }
    }
    checkAuthAndOrg();
  }, [router]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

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

  async function salvarCPF() {
    setFeedback('');
    setTipoFeedback('erro');
    if (!validarCPF(cpf)) {
      setFeedback('Informe um CPF válido com 11 dígitos.');
      return;
    }
    const cpfLimpo = limparCPF(cpf);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
      setFeedback('Sessão inválida. Entre novamente.');
      return;
    }
    const response = await fetch('/api/minha-conta/cpf', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ cpf: cpfLimpo }),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      setFeedback(data.erro || 'Não foi possível salvar o CPF.');
      return;
    }
    setPerfil((p) => ({ ...(p || {}), cpf: data.cpf }));
    setCpf(formatarCPF(data.cpf));
    window.dispatchEvent(new Event('vacare:perfil-atualizado'));
    setTipoFeedback('sucesso');
    setFeedback('CPF salvo com sucesso!');
    setToast({ tipo:'sucesso', texto:'CPF salvo com sucesso!' });
  }

  async function salvarContato() {
    setFeedbackContato('');
    const novoTelefone = limparDigitos(telefone);
    if (novoTelefone && !telefoneValido(novoTelefone)) {
      setFeedbackContato('Telefone deve ter 10 ou 11 dígitos.');
      return;
    }
    const { data:{session} } = await supabase.auth.getSession();
    const response = await fetch('/api/minha-conta/atualizar-contato',{
      method:'POST',
      headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${session.access_token}` },
      body:JSON.stringify({ senhaAtual, novoEmail:email, novoTelefone }),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      setFeedbackContato(data.erro || 'Não foi possível atualizar.');
      return;
    }
    await supabase.auth.refreshSession();
    setModalContato(false);
    setSenhaAtual('');
    setFeedback('Dados de contato atualizados com sucesso!');
    setFeedbackContato('Dados de contato atualizados com sucesso!');
    setToast({ tipo:'sucesso', texto:'Dados de contato atualizados!' });
  }

  return (
    <div className="min-h-screen bg-[#F8F8F8] font-sans text-[#324855]">
      <Navbar />

      <main className="max-w-xl mx-auto px-4 py-12">
        <h1 className="text-3xl font-extrabold text-[#324855] mb-8 text-center md:text-left">
          Minha conta
        </h1>

        {feedback && (
          <div className={`rounded-xl p-3 text-sm mb-5 border ${
            tipoFeedback === 'sucesso'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}>
            {feedback}
          </div>
        )}

        <section id="cpf" className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 mb-6">
          <h2 className="font-extrabold text-lg text-[#324855]">CPF do cadastro</h2>
          {perfil?.cpf ? (
            <p className="text-sm text-gray-600 mt-2">CPF cadastrado: <strong>{formatarCPF(perfil.cpf)}</strong></p>
          ) : (
            <>
              <p className="text-xs text-amber-800 mt-2">Conta antiga sem CPF. Informe para liberar reservas e organização.</p>
              <label htmlFor="cpf-cadastro" className="block text-sm font-semibold text-[#324855] mt-4 mb-1.5">CPF</label>
              <input id="cpf-cadastro" value={cpf} onChange={(e)=>setCpf(formatarCPF(e.target.value))} inputMode="numeric" maxLength={14} placeholder="000.000.000-00" className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 focus:border-[#E35336] focus:ring-2 focus:ring-[#FFD0C7] outline-none" />
              <button type="button" onClick={salvarCPF} className="mt-3 bg-[#E35336] text-white text-xs font-bold px-4 py-2 rounded-lg">Salvar CPF</button>
            </>
          )}
        </section>

        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 mb-6">
          <h2 className="font-extrabold text-lg text-[#324855]">E-mail e telefone</h2>
          <p className="text-sm text-slate-500 mt-1">
            Mantenha seus dados de contato atualizados. Por segurança, pediremos sua senha atual ao salvar.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
            <div>
              <label htmlFor="email-acesso" className="block text-sm font-semibold text-[#324855] mb-1.5">E-mail de acesso</label>
              <input id="email-acesso" value={email} onChange={(e)=>setEmail(e.target.value)} type="email" placeholder="seuemail@exemplo.com" className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 focus:border-[#E35336] focus:ring-2 focus:ring-[#FFD0C7] outline-none" />
            </div>
            <div>
              <label htmlFor="telefone-contato" className="block text-sm font-semibold text-[#324855] mb-1.5">Telefone / WhatsApp</label>
              <input id="telefone-contato" value={telefone} onChange={(e)=>setTelefone(formatarTelefone(e.target.value))} inputMode="tel" maxLength={15} placeholder="(00) 00000-0000" className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 focus:border-[#E35336] focus:ring-2 focus:ring-[#FFD0C7] outline-none" />
            </div>
          </div>
          <div className="border-t border-slate-100 pt-4 mt-5 flex flex-col sm:flex-row sm:items-center gap-3">
            <button type="button" onClick={()=>{setFeedbackContato(''); setModalContato(true);}} className="bg-[#324855] hover:bg-[#263842] text-white text-sm font-bold px-5 py-2.5 rounded-xl">Salvar alterações</button>
            {feedbackContato && <p className={`text-xs font-bold ${feedbackContato.includes('sucesso') ? 'text-emerald-700' : 'text-red-700'}`}>{feedbackContato}</p>}
          </div>
        </section>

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
      {modalContato && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full">
            <h2 className="font-extrabold text-lg">Confirme sua senha atual</h2>
            <div className="relative mt-4">
              <input type={mostrarSenha?'text':'password'} value={senhaAtual} onChange={(e)=>setSenhaAtual(e.target.value)} className="w-full border rounded-xl px-3 py-3 pr-12" />
              <button type="button" aria-label={mostrarSenha?'Ocultar senha':'Mostrar senha'} onClick={()=>setMostrarSenha((v)=>!v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#E35336]">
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
      {toast && (
        <div className={`fixed bottom-5 right-5 z-50 rounded-xl px-4 py-3 text-sm font-bold text-white shadow-lg ${toast.tipo==='sucesso'?'bg-emerald-600':'bg-red-600'}`}>
          {toast.texto}
          <button type="button" onClick={()=>setToast(null)} className="ml-3">Fechar</button>
        </div>
      )}
    </div>
  );
}