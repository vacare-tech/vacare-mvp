'use client';

import { useState } from 'react';
import Navbar from '@/components/Navbar';

const FAQ_ITEMS = [
  {
    pergunta: "O que é a Vacare e como funcionam as excursões?",
    resposta: "A Vacare é uma plataforma que conecta mulheres a excursões turísticas verificadas. Todas as viagens são lideradas por organizadoras parceiras qualificadas e contam com hotéis auditados, cronograma transparente e pagamento seguro."
  },
  {
    pergunta: "Como a Vacare verifica os hotéis e pousadas?",
    resposta: "Nossa equipe realiza auditorias manuais e checagem in loco de quesitos como segurança noturna, higiene, avaliações de hospedes anteriores e adequação para grupos femininos."
  },
  {
    pergunta: "Apenas mulheres podem participar das excursões?",
    resposta: "Sim! A Vacare é um espaço exclusivo para o empoderamento, conforto e segurança de mulheres viajantes (o nosso 'bando'). Crianças de colo ou menores acompanhadas podem ter regras específicas conforme o pacote."
  },
  {
    pergunta: "Como faço para reservar meu lugar em uma viagem?",
    resposta: "Basta escolher o pacote desejado na página inicial, verificar a cidade de embarque e seguir para o pagamento seguro via PIX ou Cartão. Você receberá um QR Code exclusivo para o check-in no dia da viagem."
  },
  {
    pergunta: "Qual é a política de cancelamento e reembolso?",
    resposta: "Cancelamentos solicitados com até 15 dias de antecedência da data de embarque dão direito a reembolso integral. Para prazos menores, aplicam-se regras específicas de retenção de custos operacionais do lote."
  },
  {
    pergunta: "Como posso me tornar uma organizadora na Vacare?",
    resposta: "Se você organiza excursões e quer profissionalizar suas vendas, use a aba 'Seja um Organizador' no menu superior para conhecer nossos benefícios e solicitar seu cadastro."
  }
];

export default function FaqPage() {
  const [openIndex, setOpenIndex] = useState(null);

  const toggleAccordion = (index) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F8F8] text-[#324855] font-sans">
      <Navbar />

      <main className="flex-1 max-w-3xl mx-auto px-4 py-12 w-full">
        <div className="text-center mb-10">
          <span className="bg-[#FFD0C7]/40 text-[#E35336] px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider">
            Dúvidas Frequentes
          </span>
          <h1 className="text-3xl md:text-4xl font-extrabold text-[#324855] mt-3 mb-2">
            Perguntas Frequentes (FAQ)
          </h1>
          <p className="text-gray-600 text-sm">
            Tudo o que você precisa saber sobre viagens seguras, reservas e funcionamento da Vacare.
          </p>
        </div>

        <div className="space-y-4">
          {FAQ_ITEMS.map((item, index) => {
            const isOpen = openIndex === index;
            return (
              <div
                key={index}
                className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden transition"
              >
                <button
                  type="button"
                  onClick={() => toggleAccordion(index)}
                  className="w-full px-6 py-5 text-left font-bold text-base md:text-lg text-[#324855] flex justify-between items-center hover:bg-gray-50 transition cursor-pointer"
                >
                  <span className="pr-4">{item.pergunta}</span>
                  <span className={`text-[#E35336] text-xl font-bold transition-transform duration-200 ${isOpen ? 'rotate-45' : ''}`}>
                    +
                  </span>
                </button>

                {isOpen && (
                  <div className="px-6 pb-6 pt-2 text-gray-600 text-sm md:text-base leading-relaxed border-t border-gray-100 bg-[#fdfbf7]/50">
                    {item.resposta}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </main>

      <footer className="bg-white border-t border-gray-200 py-6 text-center text-xs text-gray-500 mt-12">
        <p>© 2026 Vacare • Plataforma de Excursões Femininas Verificadas. Todos os direitos reservados.</p>
      </footer>
    </div>
  );
}
