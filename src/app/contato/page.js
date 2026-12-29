'use client';

import { useState } from 'react';
import Navbar from '@/components/Navbar';
import { supabase } from '@/lib/supabase';

export default function ContatoPage() {
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [assunto, setAssunto] = useState('Dúvida sobre Pacote');
  const [mensagem, setMensagem] = useState('');
  const [enviado, setEnviado] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!nome || !email || !mensagem) {
      alert('Por favor, preencha todos os campos obrigatórios.');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    try {
      const mensagemCompleta = `[Assunto: ${assunto}] ${mensagem}`;
      const { error } = await supabase.from('mensagens_contato').insert([
        {
          nome,
          email,
          mensagem: mensagemCompleta,
        }
      ]);

      if (error) {
        console.error('Erro Supabase contato:', error);
        setErrorMsg(error.message);
      } else {
        setEnviado(true);
      }
    } catch (err) {
      console.error('Erro:', err);
      setErrorMsg(err.message || 'Erro inesperado ao enviar mensagem.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F8F8] text-[#324855] font-sans">
      <Navbar />

      <main className="flex-1 max-w-4xl mx-auto px-4 py-12 w-full">
        <div className="text-center mb-10">
          <span className="bg-[#FFD0C7]/40 text-[#E35336] px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider">
            Suporte & Atendimento
          </span>
          <h1 className="text-3xl md:text-4xl font-extrabold text-[#324855] mt-3 mb-2">
            Como podemos te ajudar?
          </h1>
          <p className="text-gray-600 max-w-lg mx-auto text-sm">
            Tem dúvidas sobre reservas, pagamentos ou quer ser uma organizadora parceira? Envie sua mensagem para nossa equipe.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Info Side */}
          <div className="md:col-span-1 space-y-6">
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
              <h3 className="font-bold text-[#E35336] text-lg mb-2">Canais Oficiais</h3>
              <p className="text-xs text-gray-500 mb-4">Atendimento de segunda a sexta, das 9h às 18h.</p>
              
              <div className="space-y-4 text-sm">
                <div>
                  <span className="block font-semibold text-[#324855]">E-mail:</span>
                  <span className="text-gray-600">suporte@vacare.com.br</span>
                </div>
                <div>
                  <span className="block font-semibold text-[#324855]">WhatsApp Suporte:</span>
                  <span className="text-gray-600">(31) 99888-7766</span>
                </div>
                <div>
                  <span className="block font-semibold text-[#324855]">Endereço:</span>
                  <span className="text-gray-600">Belo Horizonte, MG - Brasil</span>
                </div>
              </div>
            </div>

            <div className="bg-[#324855] text-white p-6 rounded-2xl shadow-sm">
              <h3 className="font-bold text-[#FF7E70] text-lg mb-2">Segurança Garantida</h3>
              <p className="text-xs text-gray-300 leading-relaxed">
                Todas as solicitações de suporte a viagens em andamento possuem prioridade máxima em nossa central de plantão.
              </p>
            </div>
          </div>

          {/* Form Side */}
          <div className="md:col-span-2 bg-white p-8 rounded-2xl shadow-sm border border-gray-200">
            {enviado ? (
              <div className="text-center py-12">
                <div className="text-5xl mb-4 text-[#E35336]">✨</div>
                <h3 className="text-2xl font-bold text-[#324855] mb-2">Mensagem Enviada com Sucesso!</h3>
                <p className="text-gray-600 text-sm mb-6">
                  Obrigada pelo contato, <strong>{nome}</strong>. Responderemos em breve no e-mail <strong>{email}</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setEnviado(false);
                    setNome('');
                    setEmail('');
                    setMensagem('');
                    setErrorMsg('');
                  }}
                  className="bg-[#E35336] text-white font-bold px-6 py-2.5 rounded-lg hover:bg-[#c84126] transition text-sm cursor-pointer"
                >
                  Enviar Nova Mensagem
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <h3 className="text-xl font-bold text-[#324855] mb-4">Envie sua mensagem</h3>

                {errorMsg && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-xs font-semibold">
                    {errorMsg}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Seu Nome Completo *</label>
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
                  <label className="block text-xs font-bold text-gray-600 mb-1">Seu E-mail *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="exemplo@email.com"
                    className="w-full border border-gray-300 rounded-lg px-3.5 py-3 text-sm focus:outline-none focus:border-[#E35336]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Assunto</label>
                  <select
                    value={assunto}
                    onChange={(e) => setAssunto(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3.5 py-3 text-sm focus:outline-none focus:border-[#E35336]"
                  >
                    <option value="Dúvida sobre Pacote">Dúvida sobre Pacote</option>
                    <option value="Problema com Pagamento">Problema com Pagamento / PIX</option>
                    <option value="Quero ser Organizadora">Quero ser Organizadora</option>
                    <option value="Outros Assuntos">Outros Assuntos</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Mensagem *</label>
                  <textarea
                    required
                    rows={4}
                    value={mensagem}
                    onChange={(e) => setMensagem(e.target.value)}
                    placeholder="Escreva sua dúvida ou comentário aqui..."
                    className="w-full border border-gray-300 rounded-lg px-3.5 py-3 text-sm focus:outline-none focus:border-[#E35336]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-[#E35336] hover:bg-[#c84126] text-white font-bold py-3.5 px-6 rounded-lg transition shadow cursor-pointer disabled:opacity-50"
                >
                  {loading ? "Enviando..." : "Enviar Mensagem"}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>

      <footer className="bg-white border-t border-gray-200 py-6 text-center text-xs text-gray-500 mt-12">
        <p>© 2026 Vacare • Plataforma de Excursões Femininas Verificadas. Todos os direitos reservados.</p>
      </footer>
    </div>
  );
}
