// Funções puras para validar e mascarar dados do viajante.

export function limparDigitos(valor) {
  return String(valor || '').replace(/\D/g, '');
}

export function formatarTelefoneBR(valor) {
  const digitos = limparDigitos(valor).slice(0, 11);
  if (digitos.length <= 2) return digitos ? `(${digitos}` : '';
  if (digitos.length <= 6) {
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`;
  }
  if (digitos.length <= 10) {
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
  }
  return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
}

export function telefoneValido(valor) {
  const digitos = limparDigitos(valor);
  return digitos.length === 10 || digitos.length === 11;
}

export function nomeCompletoValido(valor) {
  const nome = String(valor || '').trim().replace(/\s+/g, ' ');
  if (nome.length < 5 || nome.includes('@')) return false;
  return nome.split(' ').filter(Boolean).length >= 2;
}

export function extrairNomeRealUsuario(user) {
  if (!user) return '';
  const metadata = user.user_metadata || {};
  return (
    metadata.nome_completo ||
    metadata.full_name ||
    metadata.name ||
    user.nome ||
    ''
  );
}
