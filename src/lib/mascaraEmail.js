export function mascararEmail(email) {
  const texto = String(email || '').trim();
  if (!texto || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto)) return '';
  const [localPart, dominio] = texto.split('@');
  if (localPart.length <= 1) return `*@${dominio}`;
  if (localPart.length === 2) return `${localPart[0]}*@${dominio}`;
  return `${localPart[0]}${'*'.repeat(localPart.length - 2)}${localPart[localPart.length - 1]}@${dominio}`;
}
