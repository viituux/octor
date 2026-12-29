/** Consentimento do Me guie: a pessoa autoriza, por roteiro, exatamente os domínios que a extensão poderá abrir. */
export interface PlaybackConsent {
  version: 1;
  confirmed: true;
  origins: string[];
  grantedAt: string;
  token?: string;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Lista as origens HTTP/HTTPS dos passos e, quando houver, a origem de retorno do treinamento.
 * Lança erro quando algum passo não tem uma URL válida, para nunca pedir consentimento de um roteiro quebrado.
 * @param steps passos com a propriedade url.
 * @param completionUrl URL de retorno do treinamento, quando existir.
 * @returns origens ordenadas e sem repetição.
 */
export function playbackOrigins(steps: Array<{ url?: string | null }>, completionUrl?: string | null): string[] {
  const origins = new Set<string>();
  const values = [...steps.map(step => step?.url), ...(completionUrl ? [completionUrl] : [])];
  for (const value of values) {
    let url: URL;
    try { url = new URL(value || ''); }
    catch { throw new Error('Um dos passos está sem um endereço válido. Revise as capturas antes de iniciar o Me guie.'); }
    const localHttp = url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname);
    if ((url.protocol !== 'https:' && !localHttp) || url.username || url.password) {
      throw new Error('Um dos passos usa um endereço não aceito pelo Me guie. Revise as capturas.');
    }
    origins.add(url.origin);
  }
  return [...origins].sort();
}

/**
 * Monta o consentimento enviado à extensão depois que a pessoa confirma a lista de domínios no diálogo.
 * @param steps passos do roteiro.
 * @param completionUrl URL de retorno do treinamento, quando existir.
 * @returns consentimento explícito daquela inicialização.
 */
export function buildPlaybackConsent(steps: Array<{ url?: string | null }>, completionUrl?: string | null): PlaybackConsent {
  return { version: 1, confirmed: true, origins: playbackOrigins(steps, completionUrl), grantedAt: new Date().toISOString() };
}
