export function normalizarTextoBusca(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function correspondeBusca(alvoTexto, termoBusca) {
  const titulo = normalizarTextoBusca(alvoTexto);
  const termo = normalizarTextoBusca(termoBusca);
  if (!termo) return true;
  const palavrasTitulo = titulo.split(/[^a-z0-9]+/).filter(Boolean);
  const palavrasBusca = termo.split(/[^a-z0-9]+/).filter(Boolean);
  return palavrasBusca.every((palavraBuscada) =>
    palavrasTitulo.some((palavraTitulo) =>
      palavraTitulo.startsWith(palavraBuscada)
    )
  );
}
