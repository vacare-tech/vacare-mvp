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

// Alias simples para deixar o nome da máscara mais claro nas telas novas.
export function formatarTelefone(valor) {
  return formatarTelefoneBR(valor);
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

export function mascararCPF(cpf) {
  const digitos = limparCPF(cpf);
  if (digitos.length !== 11) return '';
  return `${digitos.slice(0, 3)}.***.***-${digitos.slice(9)}`;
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

export function normalizarDocumento(valor, tipo) {
  const texto = String(valor || '');
  if (tipo === 'cpf') return texto.replace(/\D/g, '');
  return texto.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

export function validarPassaporte(valor) {
  const passaporte = normalizarDocumento(valor, 'passaporte');
  return passaporte.length >= 5 && passaporte.length <= 20;
}

export const OPCOES_PCD = [
  { id: 'fisica_motora', label: 'Deficiência física/motora' },
  { id: 'intelectual', label: 'Deficiência intelectual' },
  { id: 'visual', label: 'Deficiência visual' },
  { id: 'auditiva', label: 'Deficiência auditiva' },
];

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

function dataValidaManual(valor) {
  const partes = String(valor || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!partes) return null;
  const ano = Number(partes[1]);
  const mes = Number(partes[2]);
  const dia = Number(partes[3]);
  if (ano < 1900 || mes < 1 || mes > 12 || dia < 1) return null;
  const diasNoMes = new Date(ano, mes, 0).getDate();
  if (dia > diasNoMes) return null;
  return { ano, mes, dia };
}

export function calcularIdade(dataNascimento) {
  const nascimento = dataValidaManual(dataNascimento);
  if (!nascimento) return null;
  const hoje = new Date();
  const anoAtual = hoje.getFullYear();
  const mesAtual = hoje.getMonth() + 1;
  const diaAtual = hoje.getDate();
  if (
    nascimento.ano > anoAtual ||
    (nascimento.ano === anoAtual &&
      (nascimento.mes > mesAtual ||
        (nascimento.mes === mesAtual && nascimento.dia > diaAtual)))
  ) {
    return null;
  }
  let idade = anoAtual - nascimento.ano;
  if (
    mesAtual < nascimento.mes ||
    (mesAtual === nascimento.mes && diaAtual < nascimento.dia)
  ) {
    idade -= 1;
  }
  return idade;
}

export function classificarFaixaEtaria(dataNascimento) {
  const idade = calcularIdade(dataNascimento);
  if (idade === null) {
    return { idade: null, categoria: null, label: 'Acompanhante', menorDe16: false };
  }
  if (idade >= 16) {
    return { idade, categoria: 'adulto', label: 'Adulto', menorDe16: false };
  }
  return { idade, categoria: 'menor_16', label: 'Menor de 16 anos', menorDe16: true };
}

export function formatarDataBR(dataNascimento) {
  const partes = dataValidaManual(dataNascimento);
  if (!partes) return '';
  return `${String(partes.dia).padStart(2, '0')}/${String(partes.mes).padStart(2, '0')}/${partes.ano}`;
}
