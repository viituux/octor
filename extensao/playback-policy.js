/**
 * Política de destinos do Me guie.
 * O roteiro pode atravessar domínios de clientes, mas somente com consentimento explícito
 * que cubra exatamente as origens HTTP/HTTPS dos passos (e a origem de retorno, quando houver).
 */

/**
 * Origens que o consentimento precisa cobrir: todas as origens dos passos e, se existir,
 * a origem de retorno do treinamento. A lista é ordenada e sem repetições.
 * @param {Array<{url: string}>} steps passos do roteiro.
 * @param {string|null} completionOrigin origem de retorno (o URL de conclusão é validado à parte).
 * @returns {string[]} origens ordenadas.
 */
export function requiredConsentOrigins(steps, completionOrigin = null) {
  const origins = new Set();
  for (const step of steps || []) origins.add(new URL(step.url).origin);
  if (completionOrigin) origins.add(new URL(completionOrigin).origin);
  return [...origins].sort();
}

/**
 * Lê uma origem HTTP/HTTPS sem credenciais; devolve string vazia quando o valor não serve.
 * @param {unknown} value endereço informado no consentimento.
 * @returns {string} origem normalizada ou string vazia.
 */
function normalizedHttpOrigin(value) {
  try {
    const url = new URL(String(value));
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return '';
    return url.origin;
  } catch {
    return '';
  }
}

/**
 * Confere o consentimento enviado pela aplicação OCTOR contra os passos recebidos.
 * Rejeita consentimento ausente, não confirmado, sem data válida, com origem inválida
 * ou com conjunto de origens diferente do roteiro.
 * @param {Array<{url: string}>} steps passos do roteiro.
 * @param {string|null} completionOrigin origem de retorno, quando houver.
 * @param {{version?: number, confirmed?: boolean, grantedAt?: string, origins?: string[]}} consent consentimento do usuário.
 * @returns {string[]} origens autorizadas.
 * @throws {Error} quando o consentimento não corresponde ao roteiro.
 */
export function validatePlaybackConsent(steps, completionOrigin, consent) {
  const message = 'Confirme no OCTOR os domínios autorizados para este tutorial antes de iniciar o Me guie.';
  if (!consent || consent.version !== 1 || consent.confirmed !== true || !Array.isArray(consent.origins)
      || typeof consent.grantedAt !== 'string' || Number.isNaN(Date.parse(consent.grantedAt))) {
    throw new Error(message);
  }
  const given = [...new Set(consent.origins.map(normalizedHttpOrigin))].sort();
  const required = requiredConsentOrigins(steps, completionOrigin);
  if (given.length !== required.length || given.some((origin, index) => !origin || origin !== required[index])) {
    throw new Error(message);
  }
  return required;
}
