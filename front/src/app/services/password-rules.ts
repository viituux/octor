/** Regras locais da nova senha; a validação definitiva (senhas comuns etc.) fica no Django. */

export function passwordStrength(password: string): number {
  if (password.length < 8) return 0;
  const varied = /[a-z]/.test(password) && /[A-Z0-9\W]/.test(password);
  if (password.length >= 12 && varied) return 3;
  if (varied || password.length >= 12) return 2;
  return 1;
}

export function newPasswordProblem(password: string, confirmation: string): string {
  if (!password || !confirmation) return '';
  if (password.length < 8) return 'Use pelo menos 8 caracteres.';
  if (password !== confirmation) return 'As senhas não são iguais.';
  return '';
}

export function isValidEmail(email: string): boolean {
  const value = (email || '').trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;
}
