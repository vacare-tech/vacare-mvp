'use client';

import Navbar from '@/components/Navbar';
import Link from 'next/link';

export default function TermosPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F8F8F8] text-[#324855] font-sans">
      <Navbar />

      <main className="flex-1 max-w-4xl mx-auto px-4 py-12 w-full">
        <div className="text-center mb-10">
          <span className="bg-[#FFD0C7]/40 text-[#E35336] px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider">
            Legal & Governança
          </span>
          <h1 className="text-3xl md:text-4xl font-extrabold text-[#324855] mt-3 mb-2">
            Termos de Uso e Política de Privacidade
          </h1>
          <p className="text-gray-600 text-sm">
            Última atualização: 28 de dezembro de 2026.
          </p>
        </div>

        <div className="bg-white p-8 md:p-12 rounded-2xl shadow-sm border border-gray-200 space-y-8 text-gray-700 leading-relaxed text-sm md:text-base">
          <section>
            <h2 className="text-xl font-bold text-[#E35336] mb-3">1. Aceitação dos Termos</h2>
            <p>
              Ao acessar e utilizar a plataforma Vacare, você concorda expressamente com os presentes Termos de Uso e com a nossa Política de Privacidade. Caso não concorde com qualquer disposição, recomendamos que não utilize nossos serviços.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-[#E35336] mb-3">2. Exclusividade e Elegibilidade</h2>
            <p>
              A Vacare é uma plataforma dedicada a excursões femininas verificadas. O cadastro e a participação nos pacotes de viagem são restritos a mulheres, visando a preservação da segurança, conforto e proposta comunitária da plataforma, salvo exceções expressamente autorizadas nos termos de pacotes específicos.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-[#E35336] mb-3">3. Reservas, Pagamentos e Cancelamentos</h2>
            <p>
              As reservas são efetivadas mediante confirmação de pagamento via PIX ou Cartão de Crédito. As políticas de cancelamento e reembolso integral ou parcial variam conforme a antecedência em relação à data da viagem, detalhadas no momento da compra de cada pacote.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-[#E35336] mb-3">4. Verificação de Hotéis e Parceiros</h2>
            <p>
              A Vacare emprega rigorosos padrões de auditoria para classificar hotéis, pousadas e organizadoras parceiras. No entanto, a responsabilidade direta pela execução dos serviços turísticos locais (como traslados, guias e hospedagem) é compartilhada com os prestadores credenciados, garantindo canal direto de suporte em caso de incidentes.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-[#E35336] mb-3">5. Privacidade e Proteção de Dados (LGPD)</h2>
            <p>
              Seus dados pessoais são tratados com total confidencialidade e utilizados estritamente para viabilizar reservas, emissão de QR Codes de check-in, suporte de emergência e comunicações institucionais da Vacare, em conformidade com a Lei Geral de Proteção de Dados (LGPD).
            </p>
          </section>

          <section className="pt-4 border-t border-gray-200">
            <p className="text-xs text-gray-500">
              Dúvidas sobre nossos termos? Entre em contato conosco através da nossa página de <Link href="/contato" className="text-[#E35336] font-bold underline">Contato</Link>.
            </p>
          </section>
        </div>
      </main>

      <footer className="bg-white border-t border-gray-200 py-6 text-center text-xs text-gray-500 mt-12">
        <p>© 2026 Vacare • Plataforma de Excursões Femininas Verificadas. Todos os direitos reservados.</p>
      </footer>
    </div>
  );
}
