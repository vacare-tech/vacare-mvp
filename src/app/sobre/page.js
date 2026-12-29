'use client';

import Navbar from '@/components/Navbar';
import Link from 'next/link';

export default function SobrePage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F8F8F8] text-[#324855] font-sans">
      <Navbar />

      <main className="flex-1 max-w-4xl mx-auto px-4 py-12 w-full">
        {/* Header */}
        <div className="text-center mb-12">
          <span className="bg-[#FFD0C7]/40 text-[#E35336] px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider">
            Nossa Missão & História
          </span>
          <h1 className="text-3xl md:text-5xl font-extrabold text-[#324855] mt-4 mb-4">
            Transformando o turismo feminino no Brasil
          </h1>
          <p className="text-lg text-gray-600 max-w-2xl mx-auto">
            A Vacare nasceu para conectar mulheres que amam viajar, garantindo segurança rigorosa, hotéis auditados e experiências inesquecíveis em grupo.
          </p>
        </div>

        {/* Content Cards */}
        <div className="space-y-8">
          <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-200">
            <h2 className="text-2xl font-bold text-[#E35336] mb-4">Por que a Vacare existe?</h2>
            <p className="text-gray-600 leading-relaxed mb-4">
              Viajar sozinhas ou em grupos desorganizados muitas vezes expõe mulheres a riscos desnecessários, falta de suporte e hospedagens sem verificação adequada. A Vacare resolve isso centralizando a curadoria de excursões femininas verificadas.
            </p>
            <p className="text-gray-600 leading-relaxed">
              Nossa plataforma garante que cada detalhe — desde o embarque até a pousada de destino — seja rigorosamente auditado, permitindo que você viaje com total tranquilidade e liberdade.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 text-center">
              <div className="text-3xl mb-3">🛡️</div>
              <h3 className="font-bold text-lg text-[#324855] mb-2">Segurança em Primeiro Lugar</h3>
              <p className="text-sm text-gray-600">Hotéis verificados in loco e guias credenciados pelo Ministério do Turismo.</p>
            </div>
            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 text-center">
              <div className="text-3xl mb-3">🤝</div>
              <h3 className="font-bold text-lg text-[#324855] mb-2">Comunidade e Conexão</h3>
              <p className="text-sm text-gray-600">Um ambiente acolhedor para formar amizades duradouras e viajar em grupo ("bando").</p>
            </div>
            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 text-center">
              <div className="text-3xl mb-3">✨</div>
              <h3 className="font-bold text-lg text-[#324855] mb-2">Praticidade Total</h3>
              <p className="text-sm text-gray-600">Pagamento seguro, lotes automatizados e check-in via QR Code direto no celular.</p>
            </div>
          </div>

          <div className="bg-gradient-to-r from-[#324855] to-[#22333b] text-white p-8 rounded-2xl shadow-md text-center">
            <h2 className="text-2xl font-bold mb-3">Pronta para embarcar com a gente?</h2>
            <p className="text-gray-300 mb-6 max-w-xl mx-auto">
              Explore nossos pacotes disponíveis na página inicial ou junte-se ao nosso time de organizadoras.
            </p>
            <div className="flex flex-wrap justify-center gap-4">
              <Link href="/" className="bg-[#E35336] hover:bg-[#c84126] text-white font-bold px-6 py-3 rounded-lg transition shadow">
                Ver Excursões
              </Link>
              <Link href="/contato" className="bg-white hover:bg-gray-100 text-[#324855] font-bold px-6 py-3 rounded-lg transition shadow">
                Fale Conosco
              </Link>
            </div>
          </div>
        </div>
      </main>

      <footer className="bg-white border-t border-gray-200 py-6 text-center text-xs text-gray-500 mt-12">
        <p>© 2026 Vacare • Plataforma de Excursões Femininas Verificadas. Todos os direitos reservados.</p>
      </footer>
    </div>
  );
}
