const { test } = require('node:test');
const assert = require('node:assert/strict');

const policy = import('../playback-policy.js');
const steps = [
  { url: 'https://app.cliente.com.br/pedidos/novo' },
  { url: 'https://app.cliente.com.br/pedidos/novo' },
  { url: 'https://sso.cliente.com.br/login' },
];
const consent = (overrides = {}) => ({
  version: 1,
  confirmed: true,
  grantedAt: '2026-12-28T12:00:00.000Z',
  token: 'server-issued-receipt-token-12345',
  origins: ['https://sso.cliente.com.br', 'https://app.cliente.com.br'],
  ...overrides,
});

test('exige as origens dos passos e a origem de retorno, ordenadas e sem repetição', async () => {
  const { requiredConsentOrigins } = await policy;
  assert.deepEqual(requiredConsentOrigins(steps, 'https://octor.app.br/trainings/7'), [
    'https://app.cliente.com.br',
    'https://octor.app.br',
    'https://sso.cliente.com.br',
  ]);
});

test('aceita consentimento que cobre exatamente os domínios do roteiro', async () => {
  const { validatePlaybackConsent } = await policy;
  assert.deepEqual(validatePlaybackConsent(steps, null, consent()), [
    'https://app.cliente.com.br',
    'https://sso.cliente.com.br',
  ]);
});

test('rejeita consentimento ausente, não confirmado ou sem data válida', async () => {
  const { validatePlaybackConsent } = await policy;
  for (const invalid of [undefined, null, {}, consent({ confirmed: false }), consent({ grantedAt: 'agora' }), consent({ version: 2 })]) {
    assert.throws(() => validatePlaybackConsent(steps, null, invalid), /Confirme no OCTOR/);
  }
});

test('rejeita consentimento que não cobre todos os domínios do roteiro', async () => {
  const { validatePlaybackConsent } = await policy;
  assert.throws(
    () => validatePlaybackConsent(steps, null, consent({ origins: ['https://app.cliente.com.br'] })),
    /Confirme no OCTOR/,
  );
});

test('rejeita consentimento com domínio extra, protocolo inválido ou credenciais embutidas', async () => {
  const { validatePlaybackConsent } = await policy;
  const extras = [
    ['https://app.cliente.com.br', 'https://sso.cliente.com.br', 'https://outro.site.com'],
  ];
  for (const origins of [...extras, [...consent().origins, 'javascript:alert(1)'], ['https://user:pass@app.cliente.com.br', 'https://sso.cliente.com.br']]) {
    assert.throws(() => validatePlaybackConsent(steps, null, consent({ origins })), /Confirme no OCTOR/);
  }
});

test('exige consentimento também para a origem de retorno do treinamento', async () => {
  const { validatePlaybackConsent } = await policy;
  assert.throws(() => validatePlaybackConsent(steps, 'https://octor.app.br', consent()), /Confirme no OCTOR/);
  assert.deepEqual(
    validatePlaybackConsent(steps, 'https://octor.app.br', consent({ origins: [...consent().origins, 'https://octor.app.br'] })),
    ['https://app.cliente.com.br', 'https://octor.app.br', 'https://sso.cliente.com.br'],
  );
});

test('a extensão distribuiída não mantém lista fixa de domínios de teste', async () => {
  const { readFileSync } = require('node:fs');
  const { join } = require('node:path');
  const root = join(__dirname, '..');
  const environment = readFileSync(join(root, 'environment.js'), 'utf8');
  const background = readFileSync(join(root, 'playback-background.js'), 'utf8');
  assert.doesNotMatch(environment, /playbackTestOrigins/);
  assert.doesNotMatch(background, /PLAYBACK_TEST_ORIGINS|isTestDestination/);
});
