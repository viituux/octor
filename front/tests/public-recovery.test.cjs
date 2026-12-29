const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const src = (...parts) => join(root, 'src', 'app', ...parts);
const read = (...parts) => readFileSync(src(...parts), 'utf8');

test('regras da nova senha: mínimo, confirmação igual e força', async () => {
  const { newPasswordProblem, passwordStrength } = await import('../src/app/services/password-rules.ts');
  assert.equal(newPasswordProblem('', ''), '');
  assert.equal(newPasswordProblem('curta', 'curta'), 'Use pelo menos 8 caracteres.');
  assert.equal(newPasswordProblem('Senha-forte-1', 'Senha-forte-2'), 'As senhas não são iguais.');
  assert.equal(newPasswordProblem('Senha-forte-1', 'Senha-forte-1'), '');
  assert.equal(passwordStrength('abc'), 0);
  assert.equal(passwordStrength('abcdefgh'), 1);
  assert.equal(passwordStrength('Abcdefgh'), 2);
  assert.equal(passwordStrength('Abcdefgh1234'), 3);
});

test('validação de e-mail da recuperação aceita formatos comuns e recusa vazios', async () => {
  const { isValidEmail } = await import('../src/app/services/password-rules.ts');
  assert.equal(isValidEmail('maria@exemplo.com'), true);
  assert.equal(isValidEmail(' maria@exemplo.com.br '), true);
  assert.equal(isValidEmail('maria@'), false);
  assert.equal(isValidEmail('maria'), false);
  assert.equal(isValidEmail(''), false);
});

test('plano padrão da landing usa os limites padrão e formata tokens em pt-BR', async () => {
  const { FALLBACK_PLAN, formatTokenLimit } = await import('../src/app/services/public-demo.ts');
  assert.deepEqual({ ...FALLBACK_PLAN }, { name: 'Free', max_guides: 3, daily_ai_tokens: 200000, price: 'Grátis', billing: false });
  assert.equal(formatTokenLimit(200000), '200.000 tokens de IA por dia');
  assert.equal(formatTokenLimit(0), 'cota diária de IA');
  assert.equal(formatTokenLimit(undefined), 'cota diária de IA');
});

test('rotas públicas: landing em /, demo, esqueci-senha e redefinir-senha sem guard', () => {
  const routes = read('app.routes.ts');
  for (const path of ['', 'demo', 'esqueci-senha', 'redefinir-senha', 'privacidade']) {
    assert.match(routes, new RegExp(`path:\\s*'${path}',\\s*loadComponent`), `rota pública ${path || '/'}`);
  }
  assert.doesNotMatch(routes, /path:\s*''\s*,\s*redirectTo/);
});

test('landing tem as seções, título e chamadas principais do spec sem checkout', () => {
  const landing = read('components', 'landing', 'landing.component.ts');
  const index = readFileSync(join(root, 'src', 'index.html'), 'utf8');
  assert.match(index, /<title>OCTOR · Transforme processos em guias passo a passo<\/title>/);
  for (const anchor of ['como-funciona', 'guia-demo', 'planos', 'perguntas']) {
    assert.ok(landing.includes(`id="${anchor}"`), `seção ${anchor}`);
  }
  for (const text of ['Como funciona', 'Guia de exemplo', 'Planos', 'Perguntas', 'Entrar', 'Criar conta grátis', 'Abrir meus guias',
    'Pilotos sob convite', 'app-demo-player', 'app-octor-logo']) {
    assert.ok(landing.includes(text), `texto ${text}`);
  }
  assert.doesNotMatch(landing, /<input[^>]+type="card"|pagar agora|R\$\s*\d|routerLink="\/checkout"/i);
});

test('player do guia demo é somente leitura, acessível e tem estado concluído', () => {
  const player = read('components', 'landing', 'demo-player.component.ts');
  assert.match(player, /aria-live="polite"/);
  assert.match(player, /role="progressbar"/);
  assert.match(player, /\[attr\.aria-valuenow\]/);
  assert.match(player, /Anterior/);
  assert.match(player, /Próximo/);
  assert.match(player, /Concluir/);
  assert.match(player, /\[alt\]="step\.image_alt"/);
  assert.doesNotMatch(player, /contenteditable|<textarea|<input/);
});

test('recuperação usa routerLink, mensagem genérica e remove o token da URL', () => {
  const login = read('components', 'login', 'login.component.html');
  assert.match(login, /routerLink="\/esqueci-senha"/);
  assert.doesNotMatch(login, /href="mailto:[^"]*Recuperacao/i);

  const forgot = read('components', 'account-recovery', 'forgot-password.component.ts');
  assert.match(forgot, /Se existir uma conta com este e-mail/);
  assert.match(forgot, /requestPasswordReset/);

  const reset = read('components', 'account-recovery', 'reset-password.component.ts');
  assert.match(reset, /queryParamMap\.get\('token'\)/);
  assert.match(reset, /location\.replaceState\('\/redefinir-senha'\)/);
  assert.match(reset, /confirmPasswordReset/);
  assert.match(reset, /clearSession\(\)/);
  const resetHtml = read('components', 'account-recovery', 'reset-password.component.html');
  assert.match(resetHtml, /Este link expirou ou já foi usado/);
  assert.match(resetHtml, /Pedir novo link/);
});

test('imagens do guia demo existem e batem com os passos servidos pelo backend', () => {
  const publicDir = join(root, 'public');
  const backend = readFileSync(join(root, '..', 'back', 'guides', 'public_demo.py'), 'utf8');
  const images = [...backend.matchAll(/'image':\s*'([^']+)'/g)].map(m => m[1]);
  assert.equal(images.length, 6);
  for (const image of images) {
    const file = join(publicDir, image);
    assert.ok(existsSync(file), `arquivo ${image}`);
    assert.match(readFileSync(file, 'utf8'), /^<svg[^>]+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  }
  assert.ok(existsSync(join(publicDir, 'demo', 'editor-preview.svg')));
});

test('interceptor não envia sessão para endpoints públicos nem de recuperação', () => {
  const interceptor = read('services', 'auth.interceptor.ts');
  assert.match(interceptor, /startsWith\('public\/'\)/);
  assert.match(interceptor, /startsWith\('auth\/password\/reset'\)/);
});
