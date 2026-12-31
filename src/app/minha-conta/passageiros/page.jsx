'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import { supabase } from '@/lib/supabase';
import {
  extrairNomeRealUsuario,
  formatarTelefoneBR,
  limparDigitos,
  nomeCompletoValido,
  telefoneValido,
} from '@/lib/validacoesViajante';

const VAZIO = {
  nome_completo: '',
  documento: '',
  whatsapp: '',
  contato_emergencia_nome: '',
  contato_emergencia_telefone: '',
};

export default function MeusPassageiros() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [user, setUser] = useState(null);
  const [nomeConta, setNomeConta] = useState('');
  const [lista, setLista] = useState([]);
  const [form, setForm] = useState(VAZIO);
  const [editandoId, setEditandoId] = useState(null);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [temCpf, setTemCpf] = useState(true);

  useEffect(() => {
    async function carregar() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.user) {
          router.replace('/login');
          return;
        }
        setUser(session.user);
        const { data: perfilCpf } = await supabase
          .from('perfis')
          .select('cpf')
          .eq('id', session.user.id)
          .maybeSingle();
        setTemCpf(Boolean(perfilCpf?.cpf));
        setNomeConta(extrairNomeRealUsuario(session.user));

        const { data: perfil } = await supabase
          .from('perfis')
          .select('nome')
          .eq('id', session.user.id)
          .maybeSingle();
        if (perfil?.nome) setNomeConta(perfil.nome);

        const { data, error } = await supabase
          .from('viajante_passageiros_salvos')
          .select('*')
          .eq('user_id', session.user.id)
          .order('created_at', { ascending: true });
        if (error) throw error;
        setLista(data || []);
      } catch (err) {
        console.error('Erro ao carregar passageiros salvos:', err);
        setErro('Não foi possível carregar seus passageiros.');
      } finally {
        setLoading(false);
      }
    }
    carregar();
  }, [router]);

  function atualizar(campo, valor) {
    setForm((prev) => ({ ...prev, [campo]: valor }));
  }

  async function handleSalvar(e) {
    e.preventDefault();
    setErro('');
    setSucesso('');

    if (!nomeCompletoValido(form.nome_completo)) {
      setErro('Digite o nome completo com pelo menos duas palavras.');
      return;
    }
    if (!form.documento.trim()) {
      setErro('Informe o documento RG/CPF.');
      return;
    }
    if (!telefoneValido(form.whatsapp)) {
      setErro('WhatsApp deve ter 10 ou 11 dígitos.');
      return;
    }
    if (!form.contato_emergencia_nome.trim()) {
      setErro('Informe o nome do contato de emergência.');
      return;
    }
    if (!telefoneValido(form.contato_emergencia_telefone)) {
      setErro('Telefone de emergência deve ter 10 ou 11 dígitos.');
      return;
    }

    setSalvando(true);
    try {
      const payload = {
        nome_completo: form.nome_completo.trim(),
        documento: form.documento.trim(),
        whatsapp: limparDigitos(form.whatsapp),
        contato_emergencia_nome: form.contato_emergencia_nome.trim(),
        contato_emergencia_telefone: limparDigitos(form.contato_emergencia_telefone),
      };
      let data;
      if (editandoId) {
        const resposta = await supabase
          .from('viajante_passageiros_salvos')
          .update(payload)
          .eq('id', editandoId)
          .eq('user_id', user.id)
          .select('*')
          .single();
        if (resposta.error) throw resposta.error;
        data = resposta.data;
        setLista((prev) => prev.map((x) => (x.id === editandoId ? data : x)));
      } else {
        const resposta = await supabase
          .from('viajante_passageiros_salvos')
          .insert([{ ...payload, user_id: user.id, eh_titular: false }])
          .select('*')
          .single();
        if (resposta.error) throw resposta.error;
        data = resposta.data;
        setLista((prev) => [...prev, data]);
      }
      setForm(VAZIO);
      setEditandoId(null);
      setSucesso('Passageiro salvo com sucesso!');
    } catch (err) {
      console.error('Erro ao salvar passageiro:', err);
      setErro('Não foi possível salvar o passageiro.');
    } finally {
      setSalvando(false);
    }
  }

  async function excluir(id) {
    if (!window.confirm('Excluir este passageiro salvo?')) return;
    try {
      const { error } = await supabase
        .from('viajante_passageiros_salvos')
        .delete()
        .eq('id', id)
        .eq('user_id', user.id);
      if (error) throw error;
      setLista((prev) => prev.filter((x) => x.id !== id));
    } catch (err) {
      console.error('Erro ao excluir passageiro:', err);
      setErro('Não foi possível excluir o passageiro.');
    }
  }

  function editar(item) {
    setEditandoId(item.id);
    setForm({
      nome_completo: item.nome_completo || '',
      documento: item.documento || '',
      whatsapp: formatarTelefoneBR(item.whatsapp),
      contato_emergencia_nome: item.contato_emergencia_nome || '',
      contato_emergencia_telefone: formatarTelefoneBR(item.contato_emergencia_telefone),
    });
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8F8F8]">
        <Navbar />
        <p className="text-center py-24 text-sm text-gray-500">Carregando passageiros...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F8F8] text-[#324855]">
      <Navbar />
      <main className="max-w-3xl mx-auto px-4 py-12">
        <Link href="/minha-conta" className="text-xs font-bold text-[#E35336]">
          ← Voltar para Minha conta
        </Link>
        <h1 className="text-3xl font-extrabold mt-5">Meus passageiros</h1>
        <p className="text-sm text-gray-500 mt-2 mb-7">
          Cadastre acompanhantes para preencher reservas mais rápido.
        </p>

        {nomeConta && (
          <div className="bg-[#FFD0C7]/35 border border-[#E35336]/30 rounded-2xl p-4 mb-6">
            <p className="text-xs font-bold uppercase tracking-wider text-[#E35336]">
              Eu mesmo
            </p>
            <p className="text-sm font-extrabold mt-1">{nomeConta}</p>
            <p className="text-xs text-gray-500 mt-1">
              Seu nome real da conta será usado como titular quando disponível.
            </p>
          </div>
        )}

        {erro && <div className="bg-red-50 text-red-700 rounded-xl p-3 text-sm mb-4">{erro}</div>}
        {sucesso && <div className="bg-emerald-50 text-emerald-700 rounded-xl p-3 text-sm mb-4">{sucesso}</div>}

        {!temCpf && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-6">
            <p className="text-sm font-bold text-amber-900">Complete seu cadastro informando o CPF para salvar ou editar passageiros.</p>
            <Link href="/minha-conta#cpf" className="text-xs font-bold text-[#E35336] mt-2 inline-block">
              Completar cadastro
            </Link>
          </div>
        )}
        <form onSubmit={handleSalvar} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-4">
          <h2 className="text-lg font-extrabold">
            {editandoId ? 'Editar passageiro' : 'Novo passageiro'}
          </h2>
          <input
            required
            value={form.nome_completo}
            onChange={(e) => atualizar('nome_completo', e.target.value)}
            placeholder="Nome completo"
            className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm"
          />
          <input
            required
            value={form.documento}
            onChange={(e) => atualizar('documento', e.target.value)}
            placeholder="Documento RG/CPF"
            className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm"
          />
          <input
            required
            value={form.whatsapp}
            onChange={(e) => atualizar('whatsapp', formatarTelefoneBR(e.target.value))}
            placeholder="WhatsApp com DDD"
            className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm"
          />
          <input
            required
            value={form.contato_emergencia_nome}
            onChange={(e) => atualizar('contato_emergencia_nome', e.target.value)}
            placeholder="Contato de emergência - nome"
            className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm"
          />
          <input
            required
            value={form.contato_emergencia_telefone}
            onChange={(e) =>
              atualizar('contato_emergencia_telefone', formatarTelefoneBR(e.target.value))
            }
            placeholder="Contato de emergência - telefone"
            className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm"
          />
          <button
            type="submit"
            disabled={salvando || !temCpf}
            className="bg-[#E35336] disabled:opacity-50 text-white font-bold text-sm px-5 py-3 rounded-xl"
          >
            {salvando ? 'Salvando...' : editandoId ? 'Salvar edição' : 'Salvar passageiro'}
          </button>
        </form>

        <section className="mt-8 space-y-3">
          {lista.map((item) => (
            <article key={item.id} className="bg-white rounded-2xl border border-gray-100 p-5">
              <h3 className="font-extrabold">{item.nome_completo}</h3>
              <p className="text-xs text-gray-500 mt-1">
                Documento: {item.documento} • WhatsApp: {formatarTelefoneBR(item.whatsapp)}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Emergência: {item.contato_emergencia_nome} ({formatarTelefoneBR(item.contato_emergencia_telefone)})
              </p>
              <div className="flex gap-3 mt-3">
                <button onClick={() => editar(item)} className="text-xs font-bold text-[#324855]">
                  Editar
                </button>
                <button onClick={() => excluir(item.id)} className="text-xs font-bold text-red-600">
                  Excluir
                </button>
              </div>
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}
