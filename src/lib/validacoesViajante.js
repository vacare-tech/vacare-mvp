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

export function formatarTelefoneCadastro(valor) {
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

export function limparCPF(valor) {
  return String(valor || '').replace(/\D/g, '').slice(0, 11);
}

export function formatarCPF(valor) {
  const digitos = limparCPF(valor);
  if (digitos.length <= 3) return digitos;
  if (digitos.length <= 6) return `${digitos.slice(0, 3)}.${digitos.slice(3)}`;
  if (digitos.length <= 9) {
    return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6)}`;
  }
  return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9)}`;
}

export function validarCPF(valor) {
  const cpf = limparCPF(valor);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  let soma = 0;
  for (let i = 0; i < 9; i += 1) soma += Number(cpf[i]) * (10 - i);
  let digito = 11 - (soma % 11);
  if (digito >= 10) digito = 0;
  if (digito !== Number(cpf[9])) return false;
  soma = 0;
  for (let i = 0; i < 10; i += 1) soma += Number(cpf[i]) * (11 - i);
  digito = 11 - (soma % 11);
  if (digito >= 10) digito = 0;
  return digito === Number(cpf[10]);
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
