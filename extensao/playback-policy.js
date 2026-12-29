/**
 * Política de destinos do Me guie.
 * O roteiro pode atravessar domínios de clientes, mas somente com consentimento explícito
 * emitido pelo servidor OCTOR e cobrindo exatamente as origens HTTPS (ou locais) dos passos.
 */

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const CONSENT_MESSAGE = 'Confirme no OCTOR os domínios autorizados para este tutorial antes de iniciar o Me guie.';

/**
 * Normaliza uma origem permitida: HTTPS em qualquer host ou HTTP apenas em localhost/127.0.0.1/[::1].
 * Rejeita credenciais embutidas, protocolos não navegáveis e HTTP em host público.
 * @param {unknown} value origem ou URL informada.
 * @returns {string} origem normalizada ou string vazia quando o valor não é permitido.
 */
export function normalizePlaybackOrigin(value) {
  try {
    const url = new URL(String(value));
    if (url.username || url.password) return '';
    if (url.protocol === 'https:') return url.origin;
    if (url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname)) return url.origin;
    return '';
  } catch {
    return '';
  }
}

/**
 * Origens que o consentimento precisa cobrir: todas as origens dos passos e, se existir,
 * a origem de retorno do treinamento. A lista é ordenada e sem repetições.
 * @param {Array<{url: string}>} steps passos do roteiro.
 * @param {string|null} completionOrigin origem de retorno (o URL de conclusão é validado à parte).
 * @returns {string[]} origens ordenadas.
 * @throws {Error} quando algum passo usa endereço inválido ou HTTP fora do ambiente local.
 */
export function requiredConsentOrigins(steps, completionOrigin = null) {
  const origins = new Set();
  for (const step of steps || []) {
    const origin = normalizePlaybackOrigin(step?.url);
    if (!origin) throw new Error('Um dos passos usa um endereço não aceito pelo Me guie. Use HTTPS ou localhost.');
    origins.add(origin);
  }
  if (completionOrigin) {
    const origin = normalizePlaybackOrigin(completionOrigin);
    if (!origin) throw new Error('O retorno do treinamento usa um endereço não aceito pelo Me guie.');
    origins.add(origin);
  }
  return [...origins].sort();
}

/**
 * Confere a estrutura do consentimento e se as origens declaradas cobrem exatamente o roteiro.
 * A autoridade final é o comprovante do servidor: `validatePlaybackConsent` só prepara a
 * verificação local; `playback-background.js` revalida o token no backend antes de abrir a aba
 * e antes de cada passo, inclusive para detectar revogação.
 * @param {Array<{url: string}>} steps passos do roteiro.
 * @param {string|null} completionOrigin origem de retorno, quando houver.
 * @param {{version?: number, confirmed?: boolean, grantedAt?: string, origins?: string[], token?: string}} consent consentimento emitido pelo OCTOR.
 * @returns {string[]} origens autorizadas.
 * @throws {Error} quando o consentimento não corresponde ao roteiro ou não tem comprovante do servidor.
 */
export function validatePlaybackConsent(steps, completionOrigin, consent) {
  if (!consent || consent.version !== 1 || consent.confirmed !== true || !Array.isArray(consent.origins)
      || typeof consent.grantedAt !== 'string' || Number.isNaN(Date.parse(consent.grantedAt))
      || typeof consent.token !== 'string' || !/^[A-Za-z0-9_-]{20,200}$/.test(consent.token)) {
    throw new Error(CONSENT_MESSAGE);
  }
  const given = [...new Set(consent.origins.map(normalizePlaybackOrigin))].sort();
  if (given.some(origin => !origin)) throw new Error(CONSENT_MESSAGE);
  let required;
  try { required = requiredConsentOrigins(steps, completionOrigin); }
  catch (error) { throw new Error(error.message || CONSENT_MESSAGE); }
  if (given.length !== required.length || given.some((origin, index) => origin !== required[index])) {
    throw new Error(CONSENT_MESSAGE);
  }
  return required;
}
