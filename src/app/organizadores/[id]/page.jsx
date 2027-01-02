'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import Navbar from '@/components/Navbar';
import AvatarUsuario from '@/components/AvatarUsuario';
import { supabase } from '@/lib/supabase';

const TAGS = ['Pontualidade','Prestativo','Organização','Segurança'];

export default function PerfilOrganizador() {
  const params=useParams();
  const id=Array.isArray(params?.id)?params.id[0]:params?.id;
  const [loading,setLoading]=useState(true);
  const [erro,setErro]=useState('');
  const [dados,setDados]=useState(null);
  const [sessao,setSessao]=useState(null);
  const [excursaoSelecionada,setExcursaoSelecionada]=useState('');
  const [nota,setNota]=useState(5);
  const [comentario,setComentario]=useState('');
  const [tags,setTags]=useState([]);
  const [enviando,setEnviando]=useState(false);
  const [feedback,setFeedback]=useState('');

  async function carregar() {
    setLoading(true);
    setErro('');
    try {
      const {data:{session}}=await supabase.auth.getSession();
      setSessao(session);
      const response=await fetch(`/api/organizadores/${id}/perfil`,{
        headers:session?.access_token?{Authorization:`Bearer ${session.access_token}`}:{},
      });
      const json=await response.json();
      if (!response.ok||!json.ok) throw new Error(json.erro||'Organizador não encontrado.');
      setDados(json);
      setExcursaoSelecionada(json.excursoesElegiveisParaAvaliar?.[0]?.id||'');
    } catch(error) {
      setErro(error.message||'Não foi possível carregar o perfil.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(()=>{ if(id) carregar(); },[id]);

  async function enviarAvaliacao(e) {
    e.preventDefault();
    setFeedback('');
    setEnviando(true);
    try {
      const response=await fetch(`/api/organizadores/${id}/avaliacoes`,{
        method:'POST',
        headers:{'Content-Type':'application/json',Authorization:`Bearer ${sessao?.access_token||''}`},
        body:JSON.stringify({excursao_id:excursaoSelecionada,nota,comentario,tags}),
      });
      const json=await response.json();
      if (!response.ok||!json.ok) throw new Error(json.erro||'Não foi possível enviar.');
      setFeedback('Avaliação enviada com sucesso!');
      setComentario('');
      setTags([]);
      await carregar();
    } catch(error) {
      setFeedback(error.message||'Não foi possível enviar.');
    } finally {
      setEnviando(false);
    }
  }

  if (loading) return <div className="min-h-screen bg-[#F8F8F8]"><Navbar/><p className="text-center py-24 text-sm text-gray-500">Carregando perfil...</p></div>;
  if (erro) return <div className="min-h-screen bg-[#F8F8F8]"><Navbar/><main className="max-w-xl mx-auto px-4 py-24 text-center"><p className="text-red-700 font-bold">{erro}</p><Link href="/" className="text-[#E35336] text-sm font-bold mt-4 inline-block">Voltar para a vitrine</Link></main></div>;
  const org=dados.organizador;
  const elegiveis=dados.excursoesElegiveisParaAvaliar||[];
  const podeAvaliar=Boolean(sessao?.user&&elegiveis.length);
  return (
    <div className="min-h-screen bg-[#F8F8F8] text-[#324855]">
      <Navbar/>
      <main className="max-w-5xl mx-auto px-4 py-10">
        <Link href="/" className="text-[#E35336] text-xs font-bold">← Voltar para a vitrine</Link>
        <section className="bg-white rounded-2xl border border-[#FFD0C7] shadow-sm p-6 sm:p-8 mt-5">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
            <AvatarUsuario fotoUrl={org.foto_url} nome={org.nome} tamanho={112}/>
            <div className="text-center sm:text-left">
              <h1 className="text-3xl font-extrabold text-[#324855]">{org.nome}</h1>
              <p className="text-sm text-gray-500 mt-1">{org.cidade||'Cidade não informada'}</p>
              <span className="inline-block bg-[#FFD0C7]/60 text-[#E35336] text-xs font-bold px-3 py-1 rounded-full mt-3">Organizador verificado</span>
              <p className="mt-3 text-sm font-bold">
                <span className="text-amber-500">★</span> {dados.resumo.media.toFixed(1)} / 5
                <span className="text-gray-500 font-medium ml-2">{dados.resumo.total} {dados.resumo.total===1?'avaliação':'avaliações'}</span>
              </p>
            </div>
          </div>
          <div className="border-t border-slate-100 mt-6 pt-5">
            <h2 className="font-bold text-[#324855]">Sobre o organizador</h2>
            <p className="text-sm text-gray-600 mt-2 whitespace-pre-line">{org.bio||'Este organizador ainda não adicionou uma bio pública.'}</p>
          </div>
        </section>

        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 mt-6">
          <h2 className="text-xl font-extrabold text-[#324855]">Conduta destacada pelas avaliações</h2>
          {dados.resumo.palavrasChave.length?<>
            <div className="flex flex-wrap gap-2 mt-4">{dados.resumo.palavrasChave.map((p)=>(
              <span key={p.palavra} className="bg-[#FFD0C7]/50 text-[#324855] text-xs font-bold px-3 py-1.5 rounded-full">{p.palavra} • {p.quantidade}</span>
            ))}</div>
            <p className="text-sm text-gray-600 mt-4">{dados.resumo.resumo}</p>
          </>:<p className="text-sm text-gray-500 mt-3">Ainda não há palavras-chave suficientes para resumir a conduta.</p>}
        </section>

        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 mt-6">
          <h2 className="text-xl font-extrabold text-[#324855]">Avaliar este organizador</h2>
          {!sessao?.user?<p className="text-sm text-gray-500 mt-3">Entre na sua conta para avaliar. Apenas viajantes com reserva cadastrada podem avaliar.</p>
          :!podeAvaliar?<p className="text-sm text-gray-500 mt-3">Apenas viajantes com reserva cadastrada em uma excursão deste organizador podem avaliar.</p>
          :<form onSubmit={enviarAvaliacao} className="mt-4 space-y-4">
            {elegiveis.length>1&&<select value={excursaoSelecionada} onChange={(e)=>setExcursaoSelecionada(e.target.value)} className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm">
              {elegiveis.map((e)=><option key={e.id} value={e.id}>{e.titulo}</option>)}
            </select>}
            <div><label className="text-xs font-bold">Nota de 0 a 5</label><div className="flex gap-2 mt-2">{[0,1,2,3,4,5].map((n)=><button type="button" key={n} onClick={()=>setNota(n)} className={`w-9 h-9 rounded-lg font-bold ${nota===n?'bg-[#E35336] text-white':'bg-[#FFD0C7]/40 text-[#324855]'}`}>{n}</button>)}</div></div>
            <div className="flex flex-wrap gap-2">{TAGS.map((tag)=><button type="button" key={tag} onClick={()=>setTags((v)=>v.includes(tag)?v.filter((x)=>x!==tag):[...v,tag])} className={`text-xs font-bold px-3 py-1.5 rounded-full ${tags.includes(tag)?'bg-[#324855] text-white':'bg-[#FFD0C7]/50 text-[#324855]'}`}>{tag}</button>)}</div>
            <textarea required minLength={10} maxLength={800} value={comentario} onChange={(e)=>setComentario(e.target.value)} placeholder="Conte como foi a experiência..." className="w-full border border-slate-300 rounded-xl px-3.5 py-3 text-sm min-h-28"/>
            <button disabled={enviando||!excursaoSelecionada} className="bg-[#E35336] hover:bg-[#c94429] disabled:opacity-50 text-white font-bold text-sm px-5 py-3 rounded-xl">{enviando?'Enviando...':'Enviar avaliação'}</button>
            {feedback&&<p className="text-xs font-bold text-[#324855]">{feedback}</p>}
          </form>}
        </section>

        <section className="mt-6">
          <h2 className="text-xl font-extrabold text-[#324855] mb-4">Avaliações dos viajantes</h2>
          <div className="space-y-4">{dados.avaliacoes.length?dados.avaliacoes.map((a)=>(
            <article key={a.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center gap-3"><AvatarUsuario fotoUrl={a.viajante_foto_url} nome={a.viajante_nome} tamanho={40}/><div><p className="font-bold text-sm">{a.viajante_nome}</p><p className="text-xs text-gray-500">{a.excursao_titulo} • {new Date(a.criado_em).toLocaleDateString('pt-BR')}</p></div></div>
              <p className="text-[#E35336] font-extrabold mt-3">{a.nota}/5 ★</p>
              <p className="text-sm text-gray-600 mt-2 whitespace-pre-line">{a.comentario}</p>
              {a.palavras_chave?.length>0&&<div className="flex flex-wrap gap-2 mt-3">{a.palavras_chave.map((p)=><span key={p} className="bg-[#FFD0C7]/40 text-[#324855] text-[11px] font-bold px-2.5 py-1 rounded-full">{p}</span>)}</div>}
            </article>
          )):<p className="text-sm text-gray-500">Ainda não há avaliações para este organizador.</p>}</div>
        </section>

        <section className="mt-8">
          <h2 className="text-xl font-extrabold text-[#324855] mb-4">Excursões disponíveis deste organizador</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{dados.excursoes.length?dados.excursoes.map((e)=>(
            <Link key={e.id} href={`/excursoes/${e.id}`} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:border-[#FFD0C7] transition">
              <p className="font-bold text-[#324855]">{e.titulo}</p><p className="text-xs text-gray-500 mt-1">{e.destino} • {e.data_ida}</p>
            </Link>
          )):<p className="text-sm text-gray-500">Nenhuma excursão disponível no momento.</p>}</div>
        </section>
      </main>
    </div>
  );
}
