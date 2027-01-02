import { normalizarTextoBusca } from '@/lib/normalizarBusca';

export const ATRIBUTOS_CONDUTA = [
  { nome:'Pontualidade', termos:['pontual','horario','atraso zero','no tempo','prazo'] },
  { nome:'Prestativo', termos:['prestativ','atencios','solicita','ajudou','disposto','suporte'] },
  { nome:'Organização', termos:['organizad','organizacao','planejad','roteiro certinho','estruturad'] },
  { nome:'Segurança', termos:['segur','confiavel','confianca','tranquilo','protegido','cuidados'] },
  { nome:'Boa comunicação', termos:['comunicac','avisou','respondeu rapido','claro','transparente','explicou'] },
  { nome:'Simpatia', termos:['simpatic','educad','gentil','acolhedor','querido','amigavel'] },
  { nome:'Conforto', termos:['confort','onibus bom','van boa','pousada boa','limpo'] },
  { nome:'Custo-benefício', termos:['custo','preco justo','valeu a pena','barato','acessivel'] },
];

function normalizarTermo(valor) {
  return normalizarTextoBusca(valor).replace(/[^a-z0-9]+/g,' ').trim();
}

export function extrairPalavrasChave(comentario, tagsMarcadas = []) {
  const texto = normalizarTermo(comentario);
  const tags = (Array.isArray(tagsMarcadas) ? tagsMarcadas : []).map(normalizarTermo);
  const palavras = [];
  for (const atributo of ATRIBUTOS_CONDUTA) {
    const nomeNormalizado = normalizarTermo(atributo.nome);
    const marcado = tags.some((tag) => tag === nomeNormalizado || tag.includes(nomeNormalizado));
    const detectado = atributo.termos.some((termo) => texto.includes(normalizarTermo(termo)));
    if (marcado || detectado) palavras.push(atributo.nome);
  }
  return [...new Set(palavras)];
}

export function resumirCondutaOrganizador(avaliacoes = []) {
  const lista = Array.isArray(avaliacoes) ? avaliacoes : [];
  if (!lista.length) return { media:0, total:0, palavrasChave:[], resumo:'' };
  const notas = lista.map((a) => Number(a.nota || 0));
  const media = (notas.reduce((s,n)=>s+n,0) / notas.length).toFixed(1);
  const frequencias = {};
  for (const avaliacao of lista) {
    for (const palavra of (avaliacao.palavras_chave || [])) {
      frequencias[palavra] = (frequencias[palavra] || 0) + 1;
    }
  }
  const palavrasChave = Object.entries(frequencias)
    .map(([palavra, quantidade]) => ({ palavra, quantidade }))
    .sort((a,b) => b.quantidade - a.quantidade || a.palavra.localeCompare(b.palavra));
  const top = palavrasChave.slice(0,3).map((p) => p.palavra);
  const resumo = top.length
    ? `Os viajantes destacam frequentemente ${top.join(', ')} nas avaliações deste organizador.`
    : '';
  return { media:Number(media), total:lista.length, palavrasChave, resumo };
}
