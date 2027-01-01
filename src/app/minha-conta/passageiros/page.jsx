'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import { supabase } from '@/lib/supabase';
import {
  calcularIdade,
  classificarFaixaEtaria,
  extrairNomeRealUsuario,
  formatarCPF,
  mascararCPF,
  formatarDataBR,
  formatarTelefone,
  limparDigitos,
  nomeCompletoValido,
  normalizarDocumento,
  OPCOES_PCD,
  telefoneValido,
  validarCPF,
  validarPassaporte,
} from '@/lib/validacoesViajante';
import { buscarEstadoCpf } from '@/lib/cpfUsuario';

const VAZIO = {
  nome_completo: '',
  documento: '',
  whatsapp: '',
  contato_emergencia_nome: '',
  contato_emergencia_telefone: '',
  data_nascimento: '',
  nacionalidade: '',
  tipo_documento: '',
  eh_pcd: false,
  pcd_tipos: [],
};

function dataLocalIso() {
  const hoje = new Date();
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(
    hoje.getDate()
  ).padStart(2, '0')}`;
}
export default function MeusPassageiros() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [user, setUser] = useState(null);
  const [nomeConta, setNomeConta] = useState('');
  const [telefoneConta, setTelefoneConta] = useState('');
  const [cpfConta, setCpfConta] = useState('');
  const [lista, setLista] = useState([]);
  const [form, setForm] = useState(VAZIO);
  const [editandoId, setEditandoId] = useState(null);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [temCpf, setTemCpf] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [toast, setToast] = useState(null);
  const [tooltipPcd, setTooltipPcd] = useState(false);
  const [pcdConsentimento, setPcdConsentimento] = useState(false);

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
        const estadoCpf = await buscarEstadoCpf(
          supabase,
          session.user.id,
          session.user.user_metadata?.cpf
        );
        setTemCpf(estadoCpf.temCpf);
        setCpfConta(estadoCpf.cpf || '');
        const { data: perfilContato } = await supabase
          .from('perfis')
          .select('whatsapp')
          .eq('id', session.user.id)
          .maybeSingle();
        setTelefoneConta(
          perfilContato?.whatsapp ||
            session.user.user_metadata?.phone ||
            ''
        );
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

  useEffect(() => {
    if (!modalAberto) return;
    function fecharComEscape(event) {
      if (event.key === 'Escape') setModalAberto(false);
    }
    document.addEventListener('keydown', fecharComEscape);
    return () => document.removeEventListener('keydown', fecharComEscape);
  }, [modalAberto]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  function atualizar(campo, valor) {
    setForm((prev) => ({ ...prev, [campo]: valor }));
  }

  function abrirNovo() {
    if (!temCpf) return;
    setForm(VAZIO);
    setPcdConsentimento(false);
    setEditandoId(null);
    setErro('');
    setSucesso('');
    setModalAberto(true);
  }

  function abrirEdicao(item) {
    if (!temCpf) return;
    setEditandoId(item.id);
    setPcdConsentimento(Boolean(item.pcd_consentimento_em));
    setForm({
      nome_completo: item.nome_completo || '',
      documento: item.documento || '',
      whatsapp: formatarTelefone(item.whatsapp),
      contato_emergencia_nome: item.contato_emergencia_nome || '',
      contato_emergencia_telefone: formatarTelefone(item.contato_emergencia_telefone),
      data_nascimento: item.data_nascimento || '',
      nacionalidade: item.nacionalidade || 'brasileiro',
      tipo_documento: item.tipo_documento || 'cpf',
      eh_pcd: Boolean(item.eh_pcd),
      pcd_tipos: item.pcd_tipos || [],
      pcd_consentimento_em: item.pcd_consentimento_em || '',
    });
    setErro('');
    setSucesso('');
    setModalAberto(true);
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
      setErro('Informe o documento.');
      return;
    }
    if (!form.nacionalidade) {
      setErro('Selecione a nacionalidade.');
      return;
    }
    const tipoDocumento = form.nacionalidade === 'brasileiro' ? 'cpf' : 'passaporte';
    const documentoNormalizado = normalizarDocumento(form.documento, tipoDocumento);
    if (tipoDocumento === 'cpf' && !validarCPF(documentoNormalizado)) {
      setErro('Informe um CPF válido com 11 dígitos.');
      return;
    }
    if (tipoDocumento === 'passaporte' && !validarPassaporte(documentoNormalizado)) {
      setErro('O passaporte deve ter entre 5 e 20 caracteres alfanuméricos.');
      return;
    }
    const cpfTitularNormalizado = normalizarDocumento(cpfConta, 'cpf');
    if (tipoDocumento === 'cpf' && documentoNormalizado === cpfTitularNormalizado) {
      setErro('Você já é o titular da conta e não precisa se cadastrar como acompanhante.');
      return;
    }
    const documentoDuplicado = lista.some((item) => {
      if (editandoId && item.id === editandoId) return false;
      const tipoItem = item.tipo_documento || 'cpf';
      return normalizarDocumento(item.documento, tipoItem) === documentoNormalizado;
    });
    if (documentoDuplicado) {
      setErro('Já existe um passageiro cadastrado com este documento.');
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
    if (!form.data_nascimento) {
      setErro('Informe a data de nascimento.');
      return;
    }
    const idade = calcularIdade(form.data_nascimento);
    if (idade === null || form.data_nascimento < '1900-01-01') {
      setErro('Informe uma data de nascimento válida, não futura e a partir de 1900.');
      return;
    }
    if (form.eh_pcd && form.pcd_tipos.length === 0) {
      setErro('Selecione pelo menos um tipo de deficiência para passageiro PcD.');
      return;
    }
    if (form.eh_pcd && !pcdConsentimento) {
      setErro('Autorize o uso destas informações de acessibilidade para continuar.');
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
        data_nascimento: form.data_nascimento,
        nacionalidade: form.nacionalidade,
        tipo_documento: tipoDocumento,
        eh_pcd: form.eh_pcd,
        pcd_tipos: form.eh_pcd ? form.pcd_tipos : [],
        pcd_consentimento_em: form.eh_pcd && pcdConsentimento ? new Date().toISOString() : null,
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
      setModalAberto(false);
      setSucesso('Passageiro salvo com sucesso!');
      setToast({ texto: 'Passageiro salvo com sucesso!' });
    } catch (err) {
      console.error('Erro ao salvar passageiro:', err);
      const mensagem = String(err?.message || '');
      if (mensagem.includes('titular da conta')) {
        setErro('Você já é o titular da conta e não precisa se cadastrar como acompanhante.');
      } else if (mensagem.includes('Já existe um passageiro')) {
        setErro('Já existe um passageiro cadastrado com este documento.');
      } else {
        setErro('Não foi possível salvar o passageiro.');
      }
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

  function documentoExibido(documento, tipo) {
    if (tipo === 'passaporte') {
      return normalizarDocumento(documento, 'passaporte') || 'Não informado';
    }
    return mascararCPF(documento) || 'Não informado';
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
        <Link href="/minha-conta" className="text-sm font-bold text-[#E35336] hover:text-[#c94429]">
          ← Voltar para Minha conta
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mt-5 mb-7">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#324855]">Passageiros</h1>
            <p className="text-sm text-gray-500 mt-2">
              Gerencie seus acompanhantes para preencher reservas mais rápido.
            </p>
          </div>
          <button
            type="button"
            onClick={abrirNovo}
            disabled={!temCpf}
            className="self-start sm:self-auto bg-[#E35336] hover:bg-[#c94429] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold px-5 py-3 rounded-xl"
          >
            + Adicionar passageiro
          </button>
        </div>

        {erro && <div className="bg-red-50 text-red-700 rounded-xl p-3 text-sm mb-4">{erro}</div>}
        {sucesso && <div className="bg-emerald-50 text-emerald-700 rounded-xl p-3 text-sm mb-4">{sucesso}</div>}

        {!temCpf && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-6">
            <p className="text-sm font-bold text-amber-900">
              Complete seu cadastro informando o CPF para salvar ou editar passageiros.
            </p>
            <Link href="/minha-conta#cpf" className="text-xs font-bold text-[#E35336] mt-2 inline-block">
              Completar cadastro
            </Link>
          </div>
        )}

        <section className="space-y-4">
          {nomeConta && (
            <article className="bg-white border border-[#FFD0C7] rounded-2xl p-5 sm:p-6 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-lg font-bold text-[#324855]">{nomeConta}</h2>
                <Link
                  href="/minha-conta"
                  title="Editar dados da conta"
                  aria-label="Editar dados da conta"
                  className="text-[#E35336] hover:bg-[#FFD0C7]/30 rounded-lg p-1.5"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                  </svg>
                </Link>
              </div>
              <span className="inline-block mt-2 bg-[#FFD0C7]/50 text-[#E35336] text-xs font-semibold px-2.5 py-1 rounded-full">
                Titular da conta
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                <div>
                  <p className="text-xs text-slate-500">Telefone</p>
                  <p className="text-sm font-medium text-[#324855] mt-1">
                    {telefoneConta ? formatarTelefone(telefoneConta) : 'Não informado'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">CPF</p>
                  <p className="text-sm font-medium text-[#324855] mt-1">
                    {cpfConta ? formatarCPF(cpfConta) : 'Pendente'}
                  </p>
                </div>
              </div>
            </article>
          )}

          {lista.map((item) => {
            const faixa = classificarFaixaEtaria(item.data_nascimento);
            return (
            <article key={item.id} className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm hover:border-[#FFD0C7] transition-colors">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-lg font-bold text-[#324855]">{item.nome_completo}</h2>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => abrirEdicao(item)}
                    disabled={!temCpf}
                    title="Editar passageiro"
                    aria-label={`Editar passageiro ${item.nome_completo}`}
                    className="text-[#E35336] hover:bg-[#FFD0C7]/30 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg p-1.5"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
                      <path d="M12 20h9" />
                      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    onClick={() => excluir(item.id)}
                    title="Excluir passageiro"
                    aria-label={`Excluir passageiro ${item.nome_completo}`}
                    className="text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg p-1.5"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
                      <path d="M3 6h18" />
                      <path d="M8 6V4h8v2" />
                      <path d="M19 6l-1 14H6L5 6" />
                      <path d="M10 11v5M14 11v5" />
                    </svg>
                  </button>
                </div>
              </div>
              {faixa.idade === null ? (
                <div className="flex flex-wrap items-center gap-2 mt-2">
                  <span className="inline-block mt-2 bg-[#324855]/10 text-[#324855] text-xs font-semibold px-2.5 py-1 rounded-full">
                    Acompanhante
                  </span>
                  {item.eh_pcd && (
                    <span className="bg-[#FFD0C7]/60 text-[#E35336] text-xs font-semibold px-2.5 py-1 rounded-full">
                      PcD
                    </span>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2 mt-2">
                  <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                    faixa.menorDe16
                      ? 'bg-[#FFD0C7]/60 text-[#E35336]'
                      : 'bg-[#324855]/10 text-[#324855]'
                  }`}>
                    {faixa.label}
                  </span>
                  {item.eh_pcd && (
                    <span className="bg-[#FFD0C7]/60 text-[#E35336] text-xs font-semibold px-2.5 py-1 rounded-full">
                      PcD
                    </span>
                  )}
                </div>
              )}
              {faixa.idade === null && (
                <p className="text-xs text-slate-500 mt-2">
                  Registro antigo: edite e informe a data de nascimento.
                </p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                <div>
                  <p className="text-xs text-slate-500">Telefone / WhatsApp</p>
                  <p className="text-sm font-medium text-[#324855] mt-1">
                    {formatarTelefone(item.whatsapp)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">
                    {item.tipo_documento === 'passaporte' ? 'Passaporte' : 'CPF'}
                  </p>
                  <p className="text-sm font-medium text-[#324855] mt-1">
                    {item.tipo_documento === 'passaporte'
                      ? documentoExibido(item.documento, item.tipo_documento)
                      : mascararCPF(item.documento)}
                  </p>
                </div>
              </div>
              <div className="mt-4">
                <p className="text-xs text-slate-500">Nascimento</p>
                <p className="text-sm font-medium text-[#324855] mt-1">
                  {item.data_nascimento
                    ? `${formatarDataBR(item.data_nascimento)} (${faixa.idade} anos)`
                    : 'Não informado'}
                </p>
              </div>
              <div className="border-t border-slate-100 mt-4 pt-3.5">
                <p className="text-xs text-slate-500">Contato de emergência</p>
                <p className="text-sm text-[#324855] mt-1">
                  {item.contato_emergencia_nome} • {formatarTelefone(item.contato_emergencia_telefone)}
                </p>
              </div>
              {item.eh_pcd && (
                <div className="border-t border-slate-100 mt-4 pt-3.5">
                  <p className="text-xs text-slate-500">Acessibilidade (PcD)</p>
                  <p className="text-sm text-[#324855] mt-1">
                    {OPCOES_PCD.filter((opcao) => (item.pcd_tipos || []).includes(opcao.id))
                      .map((opcao) => opcao.label)
                      .join(', ') || 'Tipo não informado'}
                  </p>
                </div>
              )}
            </article>
            );
          })}

          {lista.length === 0 && (
            <article className="bg-white border border-dashed border-slate-300 rounded-2xl p-8 text-center">
              <p className="text-base font-bold text-[#324855]">Nenhum acompanhante cadastrado ainda.</p>
              <p className="text-sm text-slate-500 mt-2">
                Adicione seu primeiro passageiro para preencher reservas mais rápido.
              </p>
              <button
                type="button"
                onClick={abrirNovo}
                disabled={!temCpf}
                className="mt-5 bg-[#E35336] hover:bg-[#c94429] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold px-5 py-3 rounded-xl"
              >
                Adicionar primeiro passageiro
              </button>
            </article>
          )}
        </section>
      </main>

      {modalAberto && (
        <div
          onClick={() => setModalAberto(false)}
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 sm:px-6 py-4">
              <h2 className="text-lg font-bold text-[#324855]">
                {editandoId ? 'Editar passageiro' : 'Novo passageiro'}
              </h2>
              <button
                type="button"
                onClick={() => setModalAberto(false)}
                title="Fechar"
                aria-label="Fechar modal"
                className="text-slate-400 hover:text-[#E35336] rounded-lg p-1.5"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleSalvar} className="p-5 sm:p-6">
              <div className="space-y-4">
                <div>
                  <label htmlFor="nome-passageiro" className="block text-sm font-semibold text-[#324855] mb-1.5">
                    Nome completo *
                  </label>
                  <input
                    id="nome-passageiro"
                    required
                    value={form.nome_completo}
                    onChange={(e) => atualizar('nome_completo', e.target.value)}
                    placeholder="Ex: Maria Silva"
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 focus:border-[#E35336] focus:ring-2 focus:ring-[#FFD0C7] outline-none"
                  />
                  {form.nome_completo && !nomeCompletoValido(form.nome_completo) && (
                    <p className="text-xs text-red-600 mt-1.5">
                      Digite o nome completo com pelo menos duas palavras.
                    </p>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="data-nascimento-passageiro" className="block text-sm font-semibold text-[#324855] mb-1.5">
                      Data de nascimento *
                    </label>
                    <input
                      id="data-nascimento-passageiro"
                      type="date"
                      required
                      min="1900-01-01"
                      max={dataLocalIso()}
                      value={form.data_nascimento}
                      onChange={(e) => atualizar('data_nascimento', e.target.value)}
                      className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 focus:border-[#E35336] focus:ring-2 focus:ring-[#FFD0C7] outline-none"
                    />
                    {form.data_nascimento && calcularIdade(form.data_nascimento) !== null && (
                      <p className="text-xs text-slate-500 mt-1.5">
                        {calcularIdade(form.data_nascimento)} anos •{' '}
                        {classificarFaixaEtaria(form.data_nascimento).label}
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="nacionalidade-passageiro" className="block text-sm font-semibold text-[#324855] mb-1.5">
                      Nacionalidade *
                    </label>
                    <select
                      id="nacionalidade-passageiro"
                      required
                      value={form.nacionalidade}
                      onChange={(e) => {
                        const nacionalidade = e.target.value;
                        setForm((prev) => ({
                          ...prev,
                          nacionalidade,
                          tipo_documento:
                            nacionalidade === 'brasileiro'
                              ? 'cpf'
                              : nacionalidade === 'estrangeiro'
                              ? 'passaporte'
                              : '',
                          documento: '',
                        }));
                      }}
                      className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 focus:border-[#E35336] focus:ring-2 focus:ring-[#FFD0C7] outline-none"
                    >
                      <option value="">Selecione</option>
                      <option value="brasileiro">Brasileiro</option>
                      <option value="estrangeiro">Estrangeiro</option>
                    </select>
                  </div>
                </div>
                {form.nacionalidade && (
                  <div>
                    <p className="text-xs text-slate-500 mb-1.5">Documento para embarque</p>
                    <label htmlFor="documento-passageiro" className="block text-sm font-semibold text-[#324855] mb-1.5">
                      {form.nacionalidade === 'brasileiro' ? 'CPF *' : 'Passaporte *'}
                    </label>
                    <input
                      id="documento-passageiro"
                      required
                      value={form.documento}
                      onChange={(e) =>
                        atualizar(
                          'documento',
                          form.nacionalidade === 'brasileiro'
                            ? formatarCPF(e.target.value)
                            : normalizarDocumento(e.target.value, 'passaporte')
                        )
                      }
                      inputMode={form.nacionalidade === 'brasileiro' ? 'numeric' : 'text'}
                      maxLength={form.nacionalidade === 'brasileiro' ? 14 : 20}
                      placeholder={
                        form.nacionalidade === 'brasileiro'
                          ? '000.000.000-00'
                          : 'Nº do passaporte'
                      }
                      className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 focus:border-[#E35336] focus:ring-2 focus:ring-[#FFD0C7] outline-none"
                    />
                  </div>
                )}
                <div>
                  <label htmlFor="whatsapp-passageiro" className="block text-sm font-semibold text-[#324855] mb-1.5">
                    WhatsApp com DDD *
                  </label>
                  <input
                    id="whatsapp-passageiro"
                    required
                    value={form.whatsapp}
                    onChange={(e) => atualizar('whatsapp', formatarTelefone(e.target.value))}
                    inputMode="tel"
                    maxLength={15}
                    placeholder="(00) 00000-0000"
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 focus:border-[#E35336] focus:ring-2 focus:ring-[#FFD0C7] outline-none"
                  />
                </div>
              </div>

              <div className="border-t border-slate-100 mt-6 pt-5">
                <h3 className="text-sm font-bold text-[#324855]">Contato de emergência</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                  <div>
                    <label htmlFor="nome-emergencia" className="block text-sm font-semibold text-[#324855] mb-1.5">
                      Nome do contato *
                    </label>
                    <input
                      id="nome-emergencia"
                      required
                      value={form.contato_emergencia_nome}
                      onChange={(e) => atualizar('contato_emergencia_nome', e.target.value)}
                      placeholder="Ex: João Silva"
                      className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 focus:border-[#E35336] focus:ring-2 focus:ring-[#FFD0C7] outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="telefone-emergencia" className="block text-sm font-semibold text-[#324855] mb-1.5">
                      Telefone do contato *
                    </label>
                    <input
                      id="telefone-emergencia"
                      required
                      value={form.contato_emergencia_telefone}
                      onChange={(e) =>
                        atualizar('contato_emergencia_telefone', formatarTelefone(e.target.value))
                      }
                      inputMode="tel"
                      maxLength={15}
                      placeholder="(00) 00000-0000"
                      className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 focus:border-[#E35336] focus:ring-2 focus:ring-[#FFD0C7] outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-100 mt-6 pt-5">
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-2 text-sm font-semibold text-[#324855]">
                    <input
                      type="checkbox"
                      checked={form.eh_pcd}
                      onChange={(e) => {
                        const ehPcd = e.target.checked;
                        if (!ehPcd) setPcdConsentimento(false);
                        setForm((prev) => ({
                          ...prev,
                          eh_pcd: ehPcd,
                          pcd_tipos: ehPcd ? prev.pcd_tipos : [],
                        }));
                      }}
                      className="accent-[#E35336]"
                    />
                    É passageiro PcD
                  </label>
                  <div className="relative">
                    <button
                      type="button"
                      onMouseEnter={() => setTooltipPcd(true)}
                      onMouseLeave={() => setTooltipPcd(false)}
                      onClick={() => setTooltipPcd((valor) => !valor)}
                      aria-label="Informações sobre passageiro PcD"
                      className="w-5 h-5 rounded-full border border-[#E35336] text-[#E35336] text-xs font-bold"
                    >
                      i
                    </button>
                    {tooltipPcd && (
                      <div className="absolute left-1/2 -translate-x-1/2 bottom-7 w-64 bg-[#324855] text-white text-xs rounded-xl p-3 shadow-lg z-10">
                        Informação usada para ajudar o organizador a planejar acessibilidade e apoio no embarque.
                      </div>
                    )}
                  </div>
                </div>
                {form.eh_pcd && (
                  <div className="rounded-xl border border-slate-200 bg-[#F8F8F8]/60 p-4 space-y-2.5 mt-4">
                    <p className="text-sm font-bold text-[#324855]">
                      Selecione as opções que se aplicam
                    </p>
                    {OPCOES_PCD.map((opcao) => (
                      <label key={opcao.id} className="flex items-center gap-2 text-sm text-[#324855]">
                        <input
                          type="checkbox"
                          checked={form.pcd_tipos.includes(opcao.id)}
                          onChange={(e) => {
                            setForm((prev) => ({
                              ...prev,
                              pcd_tipos: e.target.checked
                                ? [...prev.pcd_tipos, opcao.id]
                                : prev.pcd_tipos.filter((id) => id !== opcao.id),
                            }));
                          }}
                          className="accent-[#E35336]"
                        />
                        {opcao.label}
                      </label>
                    ))}
                    <label className="flex items-start gap-2 text-xs text-[#324855] pt-2">
                      <input
                        type="checkbox"
                        checked={pcdConsentimento}
                        onChange={(e) => setPcdConsentimento(e.target.checked)}
                        className="accent-[#E35336] mt-0.5"
                      />
                      Autorizo o uso destas informações de acessibilidade exclusivamente para apoio no embarque e seu compartilhamento apenas com o organizador das excursões reservadas.
                    </label>
                  </div>
                )}
              </div>

              {erro && (
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-3 text-sm mt-5">
                  {erro}
                </div>
              )}

              <div className="border-t border-slate-100 mt-6 pt-4 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalAberto(false)}
                  className="border border-slate-300 text-[#324855] font-semibold px-5 py-2.5 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvando}
                  className="bg-[#E35336] hover:bg-[#c94429] disabled:opacity-50 text-white font-semibold px-5 py-2.5 rounded-xl"
                >
                  {salvando ? 'Salvando...' : editandoId ? 'Salvar alterações' : 'Salvar passageiro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-[60] bg-emerald-600 text-white rounded-xl px-4 py-3 text-sm font-bold shadow-lg">
          {toast.texto}
          <button type="button" onClick={() => setToast(null)} className="ml-3">
            Fechar
          </button>
        </div>
      )}
    </div>
  );
}
