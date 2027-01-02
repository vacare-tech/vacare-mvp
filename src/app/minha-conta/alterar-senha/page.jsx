'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import ModalConfirmarSenhaEmail from '@/components/ModalConfirmarSenhaEmail';
import { supabase } from '@/lib/supabase';
import { mascararEmail } from '@/lib/mascaraEmail';

export default function AlterarSenhaConta() {
  const router = useRouter();
  const [emailConta,setEmailConta]=useState('');
  const [emailRevelado,setEmailRevelado]=useState('');
  const [emailDigitado,setEmailDigitado]=useState('');
  const [modalEmail,setModalEmail]=useState(false);
  const [loading,setLoading]=useState(true);
  const [enviando,setEnviando]=useState(false);
  const [erro,setErro]=useState('');
  const [sucesso,setSucesso]=useState('');

  useEffect(()=>{
    async function carregar(){
      const {data:{session}}=await supabase.auth.getSession();
      if(!session?.user){ router.replace('/login'); return; }
      setEmailConta(session.user.email||'');
      setLoading(false);
    }
    carregar();
  },[router]);

  async function enviar(e){
    e.preventDefault();
    setErro('');
    setSucesso('');
    setEnviando(true);
    try{
      const {data:{session}}=await supabase.auth.getSession();
      const response=await fetch('/api/minha-conta/solicitar-alteracao-senha',{
        method:'POST',
        headers:{'Content-Type':'application/json',Authorization:`Bearer ${session?.access_token||''}`},
        body:JSON.stringify({email:emailDigitado}),
      });
      const data=await response.json();
      if(!response.ok||!data.ok) throw new Error(data.erro||'Não foi possível enviar.');
      setSucesso(data.mensagem||'Instruções enviadas.');
    }catch(error){
      setErro(error.message||'Não foi possível enviar.');
    }finally{
      setEnviando(false);
    }
  }

  if(loading) return <div className="min-h-screen bg-[#F8F8F8]"><Navbar/><p className="text-center py-24 text-sm text-gray-500">Carregando...</p></div>;
  const emailMascara=mascararEmail(emailConta);
  return (
    <div className="min-h-screen bg-[#F8F8F8] text-[#324855]">
      <Navbar/>
      <main className="max-w-xl mx-auto px-4 py-12">
        <Link href="/minha-conta" className="text-xs font-bold text-[#E35336]">← Voltar para Minha conta</Link>
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 mt-5">
          <h1 className="text-2xl font-extrabold text-[#324855]">Alterar senha</h1>
          <p className="text-sm text-gray-500 mt-2">
            Digite o e-mail vinculado à sua conta ({emailRevelado||emailMascara}) para receber as instruções.
          </p>
          <button type="button" onClick={()=>setModalEmail(true)} className="text-xs font-bold text-[#E35336] mt-2">
            Ver e-mail
          </button>
          {emailRevelado&&<button type="button" onClick={()=>setEmailRevelado('')} className="text-xs font-bold text-[#324855] mt-2 ml-3">Ocultar e-mail</button>}
          <form onSubmit={enviar} className="mt-5">
            <label htmlFor="email-alterar-senha" className="block text-sm font-semibold text-[#324855] mb-1.5">E-mail da conta</label>
            <input
              id="email-alterar-senha"
              type="email"
              required
              value={emailDigitado}
              onChange={(e)=>setEmailDigitado(e.target.value)}
              placeholder={emailMascara||'seu@email.com'}
              className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 focus:border-[#E35336] focus:ring-2 focus:ring-[#FFD0C7] outline-none"
            />
            {erro&&<p className="text-xs font-bold text-red-700 mt-3">{erro}</p>}
            {sucesso&&<p className="text-xs font-bold text-emerald-700 mt-3">{sucesso}</p>}
            <button disabled={enviando} className="bg-[#E35336] hover:bg-[#c94429] disabled:opacity-50 text-white font-bold text-sm px-5 py-3 rounded-xl mt-4">
              {enviando?'Enviando...':'Enviar instruções'}
            </button>
          </form>
        </section>
      </main>
      <ModalConfirmarSenhaEmail
        open={modalEmail}
        onClose={()=>setModalEmail(false)}
        onRevelado={(email)=>setEmailRevelado(email)}
      />
    </div>
  );
}
