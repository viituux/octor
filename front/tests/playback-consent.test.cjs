const { test } = require('node:test');
const assert = require('node:assert/strict');

const consent = import('../src/app/services/playback-consent.ts');

test('monta o consentimento com todas as origens dos passos e do retorno', async () => {
  const { buildPlaybackConsent } = await consent;
  const result = buildPlaybackConsent([
    { url: 'https://app.cliente.com.br/pedidos/novo' },
    { url: 'https://sso.cliente.com.br/login' },
    { url: 'https://app.cliente.com.br/pedidos/novo' },
  ], 'https://octor.app.br/trainings/7');
  assert.equal(result.version, 1);
  assert.equal(result.confirmed, true);
  assert.deepEqual(result.origins, ['https://app.cliente.com.br', 'https://octor.app.br', 'https://sso.cliente.com.br']);
  assert.ok(!Number.isNaN(Date.parse(result.grantedAt)));
});

test('recusa passo sem URL ou com protocolo não navegável', async () => {
  const { buildPlaybackConsent } = await consent;
  assert.throws(() => buildPlaybackConsent([{ url: '' }]), /endereço válido/);
  assert.throws(() => buildPlaybackConsent([{ url: 'javascript:alert(1)' }]), /endereço não aceito/);
  assert.throws(() => buildPlaybackConsent([{ url: 'https://user:pass@site.com' }]), /endereço não aceito/);
});

test('aceita HTTPS público e HTTP localhost com porta de desenvolvimento', async () => {
  const { buildPlaybackConsent } = await consent;
  assert.deepEqual(buildPlaybackConsent([{url:'https://cliente.example/path'}]).origins, ['https://cliente.example']);
  assert.deepEqual(buildPlaybackConsent([{url:'http://localhost/path'}]).origins, ['http://localhost']);
  assert.throws(() => buildPlaybackConsent([{url:'http://cliente.example/path'}]), /endereço não aceito/);
  assert.deepEqual(buildPlaybackConsent([{url:'http://localhost:4200/path'}]).origins, ['http://localhost:4200']);
});

test('os padrões da v1 mantêm Manual por URL e vídeo ocultos', async () => {
  const { readFileSync } = require('node:fs');
  const { join } = require('node:path');
  const source = readFileSync(join(__dirname, '..', 'src', 'app', 'features.ts'), 'utf8');
  assert.match(source, /manualByUrl:\s*false/);
  assert.match(source, /videoGeneration:\s*false/);
});
