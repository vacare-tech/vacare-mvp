'use client'; // Necessário pois usamos um onClick (interação no navegador)

import Navbar from '../../components/Navbar';

export default function Organizador() {
  return (
    <div className="min-h-screen bg-[#f7fafc] font-sans">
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
          
          <button 
            className="bg-[#E35336] text-white px-8 py-4 rounded-full font-bold text-lg hover:bg-[#c84126] transition shadow-lg w-full md:w-auto"
            onClick={() => alert('Inscrições para Organizadores serão integradas com o formulário do Edital Inova UFMG em breve!')}
          >
            Quero me Cadastrar Gratuitamente
          </button>
          
        </div>
      </main>
    </div>
  );
}

