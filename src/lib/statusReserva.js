export function obterStatusReserva(reserva) {
  const pagamento = String(reserva?.status_pagamento || 'pendente');
  const aprovacao = String(reserva?.status_aprovacao || 'aprovado');
  const pago = Number(reserva?.valor_pago || 0);
  const total = Number(reserva?.valor_total || 0);

  if (pagamento === 'cancelado') {
    return {
      badges:[{ label:'Reserva cancelada', classe:'bg-gray-100 text-gray-600 border-gray-200' }],
    };
  }
  if (aprovacao === 'recusado') {
    return {
      badges:[{ label:'Reserva recusada', classe:'bg-red-50 text-red-700 border-red-200' }],
    };
  }
  if (aprovacao === 'pendente') {
    return {
      badges:[{ label:'Aguardando aprovação', classe:'bg-amber-100 text-amber-800 border-amber-200' }],
    };
  }

  let pagamentoLabel = 'Pagamento pendente';
  let pagamentoClasse = 'bg-amber-50 text-amber-800 border-amber-200';
  if (
    pagamento === 'quitado' ||
    (total > 0 && pago >= total)
  ) {
    pagamentoLabel = 'Pago';
    pagamentoClasse = 'bg-emerald-50 text-emerald-700 border-emerald-200';
  } else if (pagamento === 'sinal' || pago > 0) {
    pagamentoLabel = 'Pagamento parcial';
    pagamentoClasse = 'bg-sky-50 text-sky-700 border-sky-200';
  }

  return {
    badges:[
      { label:'Vaga aprovada', classe:'bg-emerald-100 text-emerald-700 border-emerald-200' },
      { label:pagamentoLabel, classe:pagamentoClasse },
    ],
  };
}
