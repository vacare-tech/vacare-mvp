'use client';

import { useState } from 'react';
import Navbar from '@/components/Navbar';
import { supabase } from '@/lib/supabase';

export default function Organizador() {
  const [mostrarForm, setMostrarForm] = useState(false);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [cidade, setCidade] = useState('');
  const [experiencia, setExperiencia] = useState('');
  const [enviado, setEnviado] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!nome || !email || !whatsapp) {
      alert('Por favor, preencha os campos obrigatórios.');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    try {
      const { error } = await supabase.from('organizadores').insert([
        {
          nome,
          email,
          whatsapp,
          cidade,
          experiencia,
        }
      ]);

      if (error) {
        console.error('Erro Supabase:', error);
        setErrorMsg(error.message);
      } else {
        setEnviado(true);
      }
    } catch (err) {
      console.error('Erro:', err);
      setErrorMsg(err.message || 'Erro inesperado ao salvar.');
    } finally {
      setLoading(false);
    }
  };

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

          {enviado ? (
            <div className="p-6 bg-green-50 border border-green-200 rounded-2xl text-center">
              <h3 className="text-2xl font-bold text-green-800 mb-2">Cadastro Realizado com Sucesso!</h3>
              <p className="text-sm text-green-700 mb-6">
                Parabéns, <strong>{nome}</strong>! Seus dados foram salvos em nossa base de organizadoras parceiras. Entraremos em contato em breve.
              </p>
              <button
                onClick={() => {
                  setEnviado(false);
                  setMostrarForm(false);
                  setNome('');
                  setEmail('');
                  setWhatsapp('');
                  setCidade('');
                  setExperiencia('');
                  setErrorMsg('');
                }}
                className="bg-[#E35336] text-white px-6 py-2.5 rounded-full font-bold text-sm hover:bg-[#c84126] transition cursor-pointer"
              >
                Cadastrar Outro Perfil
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
              <h3 className="text-xl font-bold text-[#324855] mb-2">Preencha seus dados de Organizadora</h3>
              
              {errorMsg && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-xs font-semibold">
                  {errorMsg}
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
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="exemplo@viagens.com.br"
                  className="w-full border border-gray-300 rounded-lg px-3.5 py-3 text-sm focus:outline-none focus:border-[#E35336]"
                />
              </div>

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
                  disabled={loading}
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
