/** Sessão Me guie: centraliza as mensagens em uma fila, limita o controle à aba vinculada e navega para as URLs registradas; não executa botões do site. */
import { validatePlaybackConsent } from './playback-policy.js';

// O tutorial pertence a uma aba e seu progresso persiste durante mudanças de página.
let /* Promise: fila central das alterações da sessão de tutorial entre mensagens concorrentes. */ playbackQueue = Promise.resolve();
const PLAYBACK_RULE_IDS = [7101, 7102];
// A navegação de topo fica restrita aos domínios consentidos. Sub-recursos e iframes do próprio site
// (CDN, fontes, APIs, login federado) não são bloqueados: em um sistema real de cliente eles são necessários e não recebem dados do OCTOR.
const PLAYBACK_NAVIGATION_TYPES = ['main_frame'];
const CONSENT_MESSAGE = 'Confirme no OCTOR os domínios autorizados para este tutorial antes de iniciar o Me guie.';
const REVOKED_MESSAGE = 'O consentimento deste tutorial foi revogado ou expirou. Autorize os domínios novamente no OCTOR.';

function apiBase() {
  return String(globalThis.OctorEnvironment?.apiBase || 'https://octor.app.br/api').replace(/\/$/, '');
}

async function requestConsentValidation(token, authToken) {
  return fetch(apiBase() + '/playback-consents/validate/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(authToken ? { Authorization: 'Bearer ' + authToken } : {}) },
    body: JSON.stringify({ token }),
  });
}

async function refreshAccessToken() {
  const { refreshToken } = await chrome.storage.local.get('refreshToken');
  if (!refreshToken) return '';
  try {
    const response = await fetch(apiBase() + '/auth/refresh/', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh: refreshToken }),
    });
    if (!response.ok) return '';
    const session = await response.json();
    if (typeof session.access !== 'string' || !session.access) return '';
    const update = { authToken: session.access };
    if (typeof session.refresh === 'string' && session.refresh) update.refreshToken = session.refresh;
    await chrome.storage.local.set(update);
    return session.access;
  } catch {
    return '';
  }
}

/**
 * Revalida no backend o comprovante emitido pelo OCTOR. A extensão não confia apenas no objeto
 * montado pela página: token, autor, escopo e revogação são conferidos no servidor.
 * @param {string} token comprovante opaco emitido por POST /api/playback-consents/.
 * @returns {Promise<{origins: string[]}>} consentimento válido devolvido pelo servidor.
 */
async function validateConsentWithServer(token) {
  if (typeof token !== 'string' || !token) throw new Error(CONSENT_MESSAGE);
  const { authToken } = await chrome.storage.local.get('authToken');
  let response;
  try {
    response = await requestConsentValidation(token, authToken || '');
    if (response.status === 401) {
      const renewed = await refreshAccessToken();
      if (renewed) response = await requestConsentValidation(token, renewed);
    }
  } catch {
    throw new Error('Não foi possível confirmar o consentimento com o OCTOR. Verifique a conexão e tente novamente.');
  }
  if (response.status === 401) throw new Error('Entre na sua conta no OCTOR para confirmar o consentimento do Me guie.');
  if (response.status === 403 || response.status === 404) throw new Error(REVOKED_MESSAGE);
  if (!response.ok) throw new Error('Não foi possível confirmar o consentimento com o OCTOR. Tente novamente.');
  let body;
  try { body = await response.json(); } catch { throw new Error('Não foi possível confirmar o consentimento com o OCTOR. Tente novamente.'); }
  if (!body?.valid || !Array.isArray(body.origins)) throw new Error(CONSENT_MESSAGE);
  return body;
}

function sameOrigins(left, right) {
  const a = [...new Set(left)].sort();
  const b = [...new Set(right)].sort();
  return a.length === b.length && a.every((origin, index) => origin === b[index]);
}

async function revokeConsent(token) {
  if (!token) return;
  const { authToken } = await chrome.storage.local.get('authToken');
  let response = await fetch(apiBase() + '/playback-consents/revoke/', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(authToken ? { Authorization: 'Bearer ' + authToken } : {}) },
    body: JSON.stringify({ token }),
  }).catch(() => null);
  if (response?.status === 401) {
    const renewed = await refreshAccessToken();
    if (renewed) await fetch(apiBase() + '/playback-consents/revoke/', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + renewed },
      body: JSON.stringify({ token }),
    }).catch(() => null);
  }
}

async function endPlaybackSession(playback) {
  await clearPlaybackSession();
  await revokeConsent(playback?.consentToken).catch(console.error);
}

async function clearPlaybackSession() {
  await chrome.storage.local.remove('playback');
  await clearPlaybackProtection().catch(console.error);
}

/** Revalida a sessão aberta; revogação ou divergência de escopo encerra e limpa as regras. */
async function revalidatePlayback(playback) {
  let serverConsent;
  try {
    serverConsent = await validateConsentWithServer(playback.consentToken);
  } catch (error) {
    await clearPlaybackSession();
    throw error;
  }
  if (!sameOrigins(serverConsent.origins, playback.allowedOrigins || [])) {
    await clearPlaybackSession();
    throw new Error(CONSENT_MESSAGE);
  }
  if (playback.guideId && Number(serverConsent.guide_id) !== Number(playback.guideId)) {
    await clearPlaybackSession();
    throw new Error(CONSENT_MESSAGE);
  }
  return [...new Set(serverConsent.origins)];
}

function trainingNarration(narration, sourcePath) {
  const training = /^\/trainings\/(\d+)\/?$/.exec(sourcePath);
  const path = narration?.path;
  if (/^\/guides\/\d+\/?$/.test(sourcePath) && typeof path === 'string'
      && /^\/api\/guides\/media\/(?:narrations|capture_audio)\/[a-z0-9_./%-]+$/i.test(path)
      && !path.includes('..')) {
    const {start, end} = narration.range || {};
    const range = Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end > start ? {start, end} : null;
    return narration.range && !range ? null : {path, range};
  }
  if (!training || typeof path !== 'string') return null;
  const prefix = '/api/trainings/' + training[1] + '/versions/';
  if (!path.startsWith(prefix) || !/^\d+\/(?:assets\/[a-f0-9-]+|legacy-media\/\d+\/(?:narration_url|live_narration_url))\/$/.test(path.slice(prefix.length))) return null;
  const {start, end} = narration.range || {};
  const range = Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end > start ? {start, end} : null;
  if (narration.range && !range) return null;
  return {path, range};
}

async function protectPlaybackTab(tabId, origins) {
  const escaped = origins.map(origin => origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const scope = { tabIds: [tabId], resourceTypes: PLAYBACK_NAVIGATION_TYPES };
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: PLAYBACK_RULE_IDS,
    addRules: [
      { id: PLAYBACK_RULE_IDS[0], priority: 1, action: { type: 'block' }, condition: { ...scope, urlFilter: '*' } },
      { id: PLAYBACK_RULE_IDS[1], priority: 2, action: { type: 'allow' },
        condition: { ...scope, regexFilter: '^(' + escaped.join('|') + ')(/|$)', isUrlFilterCaseSensitive: true } },
    ],
  });
}

async function clearPlaybackProtection() {
  await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: PLAYBACK_RULE_IDS });
}

/**
 * Aceita somente URLs HTTPS, ou HTTP em localhost/127.0.0.1/[::1], sem credenciais embutidas.
 * @param value - valor recebido pelo controle ou transformação.
 * @returns url.href.
 */
function safePlaybackUrl(value) {
  const url = new URL(value);
  const local = ['localhost', '127.0.0.1', '[::1]', '::1'].includes(url.hostname);
  if (!((url.protocol === 'https:') || (url.protocol === 'http:' && local)) || url.username || url.password) {
    throw new Error('URL de tutorial inválida.');
  }
  return url.href;
}
/**
 * Valida a origem/aba e processa início, consulta, avanço e encerramento da sessão de tutorial.
 * @param message - mensagem recebida entre os contextos da extensão.
 * @param sender - contexto remetente da mensagem Chrome.
 * @returns objeto com success; objeto com playback; objeto com completed.
 */
async function handlePlayback(message, sender) {
  if (!sender.tab) throw new Error('Aba não identificada.');
  if (message.action === 'START_PLAYBACK') {
    const source = new URL(sender.url || sender.tab.url);
    const origin = source.origin;
    if (!(globalThis.OctorEnvironment?.appOrigins ?? ['http://localhost:4200', 'http://127.0.0.1:4200']).includes(origin)) {
      throw new Error('Inicie o tutorial pelo editor OCTOR.');
    }
    const state = await chrome.storage.local.get(['isRecording', 'playback', 'manualCapture']);
    if (state.manualCapture?.active) throw new Error('Interrompa a coleta do manual antes de iniciar o tutorial.');
    if (state.isRecording) throw new Error('Finalize a gravação antes de iniciar um tutorial.');
    let existingTab = null;
    if (state.playback?.tabId) {
      try { existingTab = await chrome.tabs.get(state.playback.tabId); } catch {
        await chrome.storage.local.remove('playback');
      }
    }
    if (!Array.isArray(message.steps) || !message.steps.length || message.steps.length > 1000) {
      throw new Error('Este guia não possui passos válidos.');
    }
    const steps = message.steps.map((step, index) => {
      let url; try { url = safePlaybackUrl(step.url); } catch { throw new Error('O passo ' + (index+1) + ' tem uma URL inválida. Grave esse passo novamente.'); }
      return {
      url, selector: String(step.selector || '').slice(0, 4000),
      element_text: String(step.element_text || '').slice(0, 200),
      target: step.target && typeof step.target === 'object' ? Object.fromEntries(['tag','label','role','name','test_id'].map(key => [key, String(step.target[key] || '').slice(0, 200)])) : null,
      text: String(step.text || step.element_text || 'Siga a instrução deste passo.').slice(0, 10000),
      narration: trainingNarration(step.narration, source.pathname),
    }; });
    let completionUrl=null;
    if(message.completionUrl){const candidate=new URL(message.completionUrl);if(candidate.origin!==origin || !/^\/trainings\/\d+$/.test(candidate.pathname))throw new Error('Destino de treinamento inválido.');completionUrl=candidate.href;}
    // Sem consentimento explícito do usuário que cubra exatamente os domínios do roteiro, nenhuma aba é aberta.
    const requiredOrigins = validatePlaybackConsent(steps, completionUrl ? origin : null, message.consent);
    // O comprovante é conferido no servidor OCTOR antes de qualquer aba ou regra ser criada.
    const serverConsent = await validateConsentWithServer(message.consent.token);
    if (!sameOrigins(serverConsent.origins, requiredOrigins)) throw new Error(CONSENT_MESSAGE);
    if (message.guideId && Number(serverConsent.guide_id) !== Number(message.guideId)) throw new Error(CONSENT_MESSAGE);
    const tab = existingTab || await chrome.tabs.create({ url: 'about:blank' });
    // A referência fica na aplicação autenticada. O site orientado recebe somente as instruções do tutorial.
    const referenceUrl = /^\/(guides|trainings)\/\d+\/?$/.test(source.pathname) ? origin + source.pathname : null;
    try {
      // A regra é aplicada antes de abrir o primeiro endereço e cobre redirecionamentos de navegação da aba.
      await protectPlaybackTab(tab.id, requiredOrigins);
      await chrome.storage.local.set({ playback: { tabId: tab.id, title: String(message.title || 'Tutorial'), steps, index: 0, referenceUrl, protectedSession: true, consentToken: message.consent.token, guideId: serverConsent.guide_id, allowedOrigins: requiredOrigins, ...(completionUrl?{completionUrl}:{}) } });
      await chrome.tabs.update(tab.id, { url: steps[0].url, active: true });
      if (chrome.windows?.update && tab.windowId) await chrome.windows.update(tab.windowId, { focused: true });
    }
    catch {
      await clearPlaybackSession();
      throw new Error('Não foi possível iniciar o Me guie com a proteção de navegação. Use as capturas no OCTOR.');
    }
    return { success: true };
  }
  const { playback } = await chrome.storage.local.get('playback');
  if (!playback || playback.tabId !== sender.tab.id) return { playback: null };
  if (message.action === 'STOP_PLAYBACK') {
    await endPlaybackSession(playback);
    return { success: true };
  }
  if (message.action === 'REVOKE_PLAYBACK_ORIGIN') {
    const origin = new URL(message.origin).origin;
    const { authToken } = await chrome.storage.local.get('authToken');
    let response = await fetch(apiBase() + '/playback-consents/revoke-origin/', {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(authToken ? { Authorization: 'Bearer ' + authToken } : {}) },
      body: JSON.stringify({ origin }),
    }).catch(() => null);
    if (response?.status === 401) {
      const renewed = await refreshAccessToken();
      if (renewed) response = await fetch(apiBase() + '/playback-consents/revoke-origin/', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + renewed },
        body: JSON.stringify({ origin }),
      }).catch(() => null);
    }
    if (!response?.ok) throw new Error('Não foi possível revogar o domínio no OCTOR.');
    return { success: true };
  }
  // Regras de sessão sobrevivem à suspensão do worker, mas não ao fechamento do navegador.
  const rules = playback.protectedSession ? await chrome.declarativeNetRequest.getSessionRules() : [];
  const protectedTab = PLAYBACK_RULE_IDS.every(id => rules.some(rule => rule.id === id && rule.condition.tabIds?.includes(playback.tabId)));
  if (!protectedTab) {
    await clearPlaybackSession();
    return { playback: null };
  }
  // Cada leitura ou avanço revalida o consentimento no servidor; revogação encerra a sessão aberta.
  const authorizedOrigins = await revalidatePlayback(playback);
  const currentOrigin = new URL(sender.url || sender.tab.url).origin;
  if (!authorizedOrigins.includes(currentOrigin) || !playback.steps.some(step => new URL(step.url).origin === currentOrigin)) return { playback: null };
  if (message.action === 'GET_PLAYBACK') return { playback };
  if (message.action === 'OPEN_PLAYBACK_PAGE') {
    if (message.index !== playback.index) return { playback };
    await chrome.tabs.update(playback.tabId, { url: playback.steps[playback.index].url, active: true });
    return { success: true };
  }
  if (message.action === 'OPEN_PLAYBACK_REFERENCE') {
    if (!playback.referenceUrl || message.index !== playback.index) throw new Error('A referência deste passo está indisponível.');
    const url = new URL(playback.referenceUrl);
    url.searchParams.set('referenceStep', String(playback.index + 1));
    await chrome.tabs.create({ url: url.href, active: true });
    return { success: true };
  }
  if (message.action === 'MOVE_PLAYBACK') {
    if (message.index !== playback.index) return { playback };
    const next = playback.index + (message.direction === -1 ? -1 : 1);
    if (next >= playback.steps.length) {
      if(playback.completionUrl)await chrome.tabs.update(playback.tabId,{url:playback.completionUrl,active:true});
      await endPlaybackSession(playback);
      return { completed: true };
    }
    const nextIndex = Math.max(0, next);
    const nextUrl = playback.steps[nextIndex].url;
    const nextOrigin = new URL(nextUrl).origin;
    if (!authorizedOrigins.includes(nextOrigin)) throw new Error(REVOKED_MESSAGE);
    playback.index = nextIndex;
    await chrome.storage.local.set({ playback });
    try {
      if (safePlaybackUrl(sender.url || sender.tab.url) !== nextUrl) await chrome.tabs.update(playback.tabId, { url: nextUrl, active: true });
    } catch (error) {
      playback.index = Math.max(0, next - (message.direction === -1 ? -1 : 1));
      await chrome.storage.local.set({ playback });
      throw new Error('Não foi possível abrir a página do passo. Tente Próximo novamente.');
    }
    return { playback };
  }
}
chrome.runtime.onMessage.addListener(/* Recebe o evento do navegador/Chrome e delega ao fluxo registrado neste contexto. | @param message - mensagem recebida entre os contextos da extensão. | @param sender - contexto remetente da mensagem Chrome. | @param sendResponse - callback Chrome para confirmar a mensagem mantendo o canal aberto quando necessário. | @returns boolean. */ (message, sender, sendResponse) => {
  if (!['START_PLAYBACK','GET_PLAYBACK','MOVE_PLAYBACK','STOP_PLAYBACK','REVOKE_PLAYBACK_ORIGIN','OPEN_PLAYBACK_REFERENCE','OPEN_PLAYBACK_PAGE'].includes(message.action)) return false;
  const operation = playbackQueue.then(() => handlePlayback(message, sender));
  playbackQueue = operation.catch(() => {});
  operation.then(sendResponse, error => sendResponse({ success: false, error: error.message }));
  return true;
});
chrome.tabs.onRemoved.addListener(/* Recebe o evento do navegador/Chrome e delega ao fluxo registrado neste contexto. | @param tabId - valor recebido do contexto chamador. | @returns void/undefined; efeitos nas operações do corpo. */ tabId => {
  playbackQueue = playbackQueue.then(async () => {
    const { playback } = await chrome.storage.local.get('playback');
    if (playback?.tabId === tabId) await endPlaybackSession(playback);
  }).catch(console.error);
});

// Child tabs escape tabId-scoped navigation rules, so close only popups opened by the guided tab.
chrome.tabs.onCreated.addListener(tab => {
  playbackQueue = playbackQueue.then(async () => {
    const { playback } = await chrome.storage.local.get('playback');
    if (playback?.protectedSession && tab.openerTabId === playback.tabId && tab.id !== playback.tabId) {
      await chrome.tabs.remove(tab.id).catch(() => {});
    }
  }).catch(console.error);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes.playback?.oldValue || changes.playback.newValue) return;
  playbackQueue = playbackQueue.then(async () => {
    const { playback } = await chrome.storage.local.get('playback');
    if (!playback) await clearPlaybackProtection();
  }).catch(console.error);
});

// A mensagem externa permite iniciar pela aplicação pareada após expirar um contexto antigo de content script.
chrome.runtime.onMessageExternal?.addListener(/* Recebe o evento do navegador/Chrome e delega ao fluxo registrado neste contexto. | @param message - mensagem recebida entre os contextos da extensão. | @param sender - contexto remetente da mensagem Chrome. | @param respond - valor recebido do contexto chamador. | @returns boolean. */ (message, sender, respond) => {
  if (message.action !== 'START_PLAYBACK') return false;
  const operation = playbackQueue.then(() => handlePlayback(message, sender));
  playbackQueue = operation.catch(() => {});
  operation.then(respond, error => respond({ success: false, error: error.message }));
  return true;
});
