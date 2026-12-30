/**
 * Biblioteca de cálculo financeiro e Magic Number para o Cockpit v2 da Vacare.
 * 
 * Exemplo de validação:
 * Custos fixos = R$ 4500, Custo por passageiro (variável) = R$ 250, Preço = R$ 470
 * Margem unitária = 470 - 250 = 220. 4500 / 220 = 20.45 -> Magic Number = 21 pagantes.
 */

/**
 * Calcula o custo total da excursão para uma determinada quantidade de pagantes.
 * Suporta custos fixos, variáveis por passageiro e custos por lote (ex: quarto duplo/triplo).
 */
export function calcularCustoTotal({ custos = [], pagantes = 0, custoFixoOverride = null }) {
  const p = Math.max(0, Number(pagantes || 0));

  // Soma custos fixos (ou usa override se informado para simulação de Plano B)
  const custoFixoTotal =
    custoFixoOverride !== null && Number.isFinite(Number(custoFixoOverride))
      ? Number(custoFixoOverride)
      : custos
          .filter((c) => c.tipo === 'fixo')
          .reduce((acc, c) => acc + Number(c.valor || 0), 0);

  // Soma custos variáveis multiplicados pelo número de pagantes
  const custoVariavelTotal = custos
    .filter((c) => c.tipo === 'variavel')
    .reduce((acc, c) => acc + Number(c.valor || 0) * p, 0);

  // Soma custos por lote (ex: a cada X pessoas, paga-se um valor Y)
  const custoLoteTotal = custos
    .filter((c) => c.tipo === 'lote')
    .reduce((acc, c) => {
      const tamanhoLote = Math.max(1, Number(c.tamanho_lote || 1));
      const quantidadeLotes = p === 0 ? 0 : Math.ceil(p / tamanhoLote);
      return acc + Number(c.valor || 0) * quantidadeLotes;
    }, 0);

  return custoFixoTotal + custoVariavelTotal + custoLoteTotal;
}

/**
 * Simula um cenário específico de pagantes para uma excursão.
 * Retorna receita bruta, custo total e resultado (lucro ou prejuízo).
 */
export function simularCenario({ custos = [], preco = 0, pagantes = 0, custoFixoOverride = null }) {
  const p = Math.max(0, Number(pagantes || 0));
  const pr = Number(preco || 0);
  const receitaBruta = p * pr;
  const custoTotal = calcularCustoTotal({ custos, pagantes: p, custoFixoOverride });
  const resultado = receitaBruta - custoTotal;

  return {
    pagantes: p,
    receitaBruta,
    custoTotal,
    resultado,
  };
}

/**
 * Calcula o resumo financeiro completo incluindo preço sugerido, Magic Number,
 * percentual de lotação e se está dentro da meta do organizador.
 */
export function calcularResumoFinanceiro({
  custos = [],
  preco = 0,
  vagasTotais = 40,
  metaMargemPct = 30,
  metaLotacaoPct = 60,
  custoFixoOverride = null,
}) {
  const vt = Math.max(1, Number(vagasTotais || 40));
  const pr = Number(preco || 0);
  const margemDesejadaPct = Number(metaMargemPct || 30);
  const lotacaoDesejadaPct = Number(metaLotacaoPct || 60);

  // Custo total considerando a lotação total da excursão
  const custoTotalLotado = calcularCustoTotal({
    custos,
    pagantes: vt,
    custoFixoOverride,
  });

  // Custo por cabeça no cenário de lotação total
  const custoPorCabecaLotado = custoTotalLotado / vt;

  // Preço sugerido com base na meta de margem do organizador
  const precoSugerido = custoPorCabecaLotado * (1 + margemDesejadaPct / 100);

  // Identificar custo variável total unitário (soma de todos os custos tipo 'variavel')
  const custoVariavelUnitario = custos
    .filter((c) => c.tipo === 'variavel')
    .reduce((acc, c) => acc + Number(c.valor || 0), 0);

  // Verificar se o preço é viável (maior que o custo variável por pessoa)
  // Nota: se houver custos por lote ou fixos, precisamos garantir que a receita cubra os custos.
  const custoFixoTotalRef =
    custoFixoOverride !== null && Number.isFinite(Number(custoFixoOverride))
      ? Number(custoFixoOverride)
      : custos.filter((c) => c.tipo === 'fixo').reduce((acc, c) => acc + Number(c.valor || 0), 0);

  const semCustos = custos.length === 0;

  // Encontrar o Magic Number (menor quantidade de pagantes n onde receita >= custo total)
  let magicNumber = null;
  if (!semCustos) {
    // Testamos de 1 até o dobro das vagas totais
    const limiteBusca = vt * 2;
    let encontrado = false;

    // Verificar se a receita cobriria os custos na lotação máxima (se nem lotado cobre, é inviável)
    const receitaTotalMax = vt * pr;
    if (receitaTotalMax >= calcularCustoTotal({ custos, pagantes: vt, custoFixoOverride }) && pr > 0) {
      for (let n = 1; n <= limiteBusca; n++) {
        const rec = n * pr;
        const cus = calcularCustoTotal({ custos, pagantes: n, custoFixoOverride });
        if (rec >= cus) {
          magicNumber = n;
          encontrado = true;
          break;
        }
      }
    }

    if (!encontrado && custoFixoTotalRef === 0 && pr > custoVariavelUnitario) {
      magicNumber = 0;
    }
  }

  const percentualMagicNumber = magicNumber !== null ? (magicNumber / vt) * 100 : null;
  const dentroDaMeta =
    percentualMagicNumber !== null ? percentualMagicNumber <= lotacaoDesejadaPct : false;

  return {
    custoTotalLotado,
    custoPorCabecaLotado,
    precoSugerido,
    magicNumber,
    percentualMagicNumber,
    dentroDaMeta,
    viagemInviavel: magicNumber === null && !semCustos,
  };
}
