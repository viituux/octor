# OCTOR Web v1 + Extensão 1.2.6: execução dos 6 P0

Atualizado em 28/12/2026. Ramo de trabalho: `codex/p0-fundacao-v1`, a partir de `master` (`dbfb4fdc`). Nada foi enviado à Chrome Web Store, nenhuma alteração foi feita em produção e o PR #1 não foi mesclado.

Legenda: `[feito]` já está no ramo e passa nas verificações locais; `[pendente]` exige código adicional ou conta/decisão externa.

## Ordem de execução (do menor esforço para o que desbloqueia a loja primeiro)

| Ordem | Item | Por que nesta posição |
| --- | --- | --- |
| 0 | (f) Testes versionados + CI | Base de verificação para todo o resto; risco quase zero. |
| 1 | (e) Ocultar Manual por URL e vídeo simulado | Uma chave em cada camada; reduz escopo da loja e elimina recurso incompleto. |
| 2 | (a) Me guie com consentimento por domínio | Independe de contas externas e remove o bloqueio de domínios de clientes. |
| 3 | (b) Política de Privacidade pública + auditoria de permissões | A página pública e a remoção de permissão ociosa são código; texto final, CNPJ e screenshots dependem de decisão externa. |
| 4 | (c) Landing + guia demo aberto + recuperação de senha | Landing e guia demo são código e conteúdo; o envio de e-mail depende do Resend e da verificação de domínio. |
| 5 | (d) Lote de IA resiliente | Parte já existe no master (fila de provedores e circuito), mas há 7 testes quebrados e falta confirmar parada em 429/503, teto em BRL e preservação dos textos. Precisa de revisão cuidadosa do fluxo. |
| 6 | Publicação | Conta de desenvolvedor (US$ 5), dados da loja, screenshots, política final e checklist ponta a ponta. |

## (f) Testes de versão e CI `[feito]`

- `.gitignore` deixou de ignorar `/front/tests/`, `/extensao/tests/`, `/back/**/test_*.py` e `/back/**/tests.py`. Testes passam a ser versionados.
- `.github/workflows/ci.yml` com três jobs em `ubuntu-latest`:
  - Backend: Python 3.13, `manage.py check`, `makemigrations --check --dry-run` e testes com `config.test_settings` (SQLite em memória, sem serviço externo). O comando roda `manuals.tests videos.tests guides.tests_test_authorization guides.tests_public_demo accounts.tests ai.tests`; as 7 falhas conhecidas de `ai.tests` foram corrigidas no item (d).
  - Frontend: Node 24, `npm ci`, `npm run build` e `node --test tests/*.test.cjs`.
  - Extensão: Node 24, `node --check *.js` e `node --test tests/*.test.cjs`.
- Testes novos: `extensao/tests/playback-policy.test.cjs` (7), `front/tests/playback-consent.test.cjs` (3), `front/tests/public-recovery.test.cjs` (9), `back/manuals/tests.py` (3), `back/videos/tests.py` (2), `back/guides/tests_public_demo.py` (6), `back/accounts/tests.py` (22) e `back/ai/tests.py` (28).
- Comandos locais equivalentes:
  - `cd back; python manage.py test manuals.tests videos.tests guides.tests_test_authorization guides.tests_public_demo accounts.tests ai.tests --settings=config.test_settings --noinput`
  - `cd front; npm run build; node --test tests/*.test.cjs`
  - `cd extensao; node --test tests/*.test.cjs`
- O teste do front importa `playback-consent.ts` direto no Node 24 (remoção de tipos nativa). Por isso o CI usa Node 24.

## (e) Ocultar Manual por URL e vídeo simulado `[feito]`

- Frontend: `front/src/app/features.ts` define `manualByUrl: false` e `videoGeneration: false`.
  - Rotas `/manuals` e `/manuals/:id` ganharam `manualByUrlGuard` (`services/feature.guard.ts`) e redirecionam para `/guides`.
  - Links do menu lateral, do diálogo de criação e o passo do tour que apontava para `[data-tour="manual-url"]` só aparecem com a chave ligada.
  - Editor de guia: removidos os botões/estado/métodos de geração de vídeo (`triggerVideoJob`, `pollVideoJob`).
- Backend: `MANUAL_BY_URL_ENABLED` e `VIDEO_GENERATION_ENABLED` em `back/config/settings.py`, ambas `false` por padrão e documentadas em `back/.env.example`.
  - `manuals.views.Base.initial` responde 404 quando o Manual está desligado (autenticação continua sendo exigida antes).
  - `videos.views.VideoFeatureMixin` responde 404 em criação e consulta de vídeo quando desligado; nenhuma tarefa é enfileirada.
- Extensão: removida a permissão opcional `downloads` do `manifest.json`. Ela só era pedida pelo depuração do Manual por URL, oculto na v1. O código que baixa evidências continua inativo porque o recurso está desligado no backend e no frontend.
- Validação: testes de backend cobrem 404 por padrão e funcionamento com a chave ligada; teste do front confere os padrões das chaves.
- Pendente: decidir se o código do pipeline simulado (`back/videos/tasks.py`) será removido de vez ou substituído por render real em versão futura.

## (a) Me guie fora dos domínios fixos `[feito]`

- `extensao/playback-policy.js`: valida o consentimento enviado no `START_PLAYBACK` (`version: 1`, `confirmed: true`, `grantedAt` válido e `origins` HTTP/HTTPS sem credenciais). As origens precisam ser exatamente as dos passos mais a origem de retorno do treinamento, sem faltar nem sobrar domínio.
- `extensao/playback-background.js`: removidos `isTestDestination`, `PLAYBACK_TEST_ORIGINS` e a lista fixa; a aba só é aberta depois da validação do consentimento.
- `extensao/environment.js`: removido `playbackTestOrigins`.
- Regra DNR da aba guiada: passou a bloquear apenas navegação de topo (`main_frame`). Antes bloqueava todos os tipos de recurso fora do roteiro, o que quebraria CDN, fontes, APIs e login federado de sistemas reais de clientes. A regra de permissão usa âncora de origem exata (`(/|$)`).
- Frontend: `services/playback-consent.ts` monta o consentimento e valida URLs. Editor (`guide-editor.component.ts`) e player de treinamento (`training-player.component.ts`) mostram os domínios antes de iniciar e enviam `consent` no `START_PLAYBACK`.
- Validação: 7 testes de política da extensão e 3 testes do consentimento no front; `node --check` e build Angular.
- Pendente fora do código: testar o fluxo com a extensão carregada em um domínio real de cliente e confirmar o texto do diálogo com o fundador.

## (b) Política pública, permissões, demo e screenshots `[parcial]`

- Feito: rota pública `/privacidade` (`components/privacy/privacy.component.ts`), fora do `authGuard`, acessível sem login. O texto foi escrito a partir do comportamento atual e traz aviso de revisão jurídica; a página não deve ser enviada à loja como versão final enquanto razão social, prazos de retenção, operadores e data de vigência não forem confirmados.
- Feito: auditoria de permissões no código:
  - `activeTab`, `tabs`: abrir e controlar a aba de gravação/Me guie.
  - `storage`: sessão e progresso.
  - `scripting`: injetar `targets.js`/`content.js` e rolar a página durante a coleta.
  - `declarativeNetRequestWithHostAccess`: bloquear navegação de topo fora dos domínios consentidos no Me guie.
  - `sidePanel`: painel nativo.
  - `downloads` (opcional): removida, uso restrito ao debug do Manual por URL.
  - `<all_urls>` em `host_permissions` e `content_scripts`: necessária para gravar e orientar em sistemas variados de clientes; justificar na ficha da loja como "sites escolhidos pelo usuário durante gravação/treinamento".
- `docs/POLITICA-DE-PRIVACIDADE-EXTENSAO-RASCUNHO.md` continua como rascunho separado; a versão pública está no componente.
- Pendente externo: dados jurídicos, conta de desenvolvedor (US$ 5), conta demo com dados fictícios, screenshots e preenchimento da ficha da loja. `docs/CHROME-WEB-STORE-PUBLICACAO.md` foi atualizado com o status das permissões.

## (c) Landing, guia demo aberto e recuperação de senha `[feito no código; envio real e conteúdo final pendentes de conta/decisão]`

- Landing em `/` (`front/src/app/components/landing/landing.component.ts`): cabeçalho com logo, "Como funciona", "Guia de exemplo" (`/demo`), "Planos", "Perguntas", "Entrar"/"Criar conta grátis" (logado vê "Abrir meus guias"); seções hero, player do guia demo, como funciona (gravar, ficar pronto, compartilhar), ilustração do editor, para quem é, planos (Free + Pilotos sob convite, sem checkout ou cobrança), FAQ em acordeão com `aria-expanded`/`aria-controls`, CTA final e rodapé com privacidade e contato. Layout responsivo a partir de 360 px, link "Pular para o conteúdo", `prefers-reduced-motion`. Título e metadados em `front/src/index.html`.
- Guia demo sem login: `GET /api/public/demo/` (`back/guides/public_demo.py`) é somente leitura, sem autenticação, sem consulta ao banco e com throttle `PUBLIC_DEMO_THROTTLE` (60/min). Serve o conteúdo fixo "Como cadastrar um produto" (Loja Exemplo, 6 passos com texto, descrição de imagem e `/demo/passo-N.svg`), além dos limites do plano Free; não expõe id, dono, e-mail ou status. `GET /api/public/plan/` devolve os mesmos limites para a landing não divergir do servidor (`FREE_PLAN_MAX_GUIDES`, `FREE_PLAN_DAILY_AI_TOKENS`). As ilustrações SVG ficam em `front/public/demo/` (passos 1 a 6 e `editor-preview.svg`). A página `/demo` e o player embutido na landing (`demo-page.component.ts`, `demo-player.component.ts`) têm estado de carregamento, erro com "Tentar novamente", navegação Anterior/Próximo/Concluir e contador anunciado.
- Recuperação de senha:
  - Backend: `POST /api/auth/password/reset/` e `POST /api/auth/password/reset/confirm/` (`back/accounts/password_reset.py`, rotas em `accounts/urls.py`). O pedido responde sempre 202 com a mesma mensagem genérica para e-mail existente, inexistente, inativo ou só-Google; limite por IP (`PASSWORD_RESET_IP_THROTTLE`, padrão 10/min) e por e-mail (`PASSWORD_RESET_EMAIL_THROTTLE`, padrão 3/15m, chave de cache com hash do e-mail). Tokens de 32 bytes aleatórios, persistidos só como SHA-256 em `PasswordResetToken` (migração `accounts/0009_passwordresettoken.py`), validade `PASSWORD_RESET_TTL_MINUTES` (padrão 30), uso único, novos pedidos invalidam os anteriores.
  - Confirmação: valida a senha pelos validadores do Django, marca o token como usado, troca a senha, invalida os demais tokens da conta e incrementa `UserSettings.session_version` (revoga sessões web e da extensão). Conta só-Google recebe e-mail com instrução de entrar pelo Google e não ganha senha local. Respostas com `Cache-Control: no-store`, `Pragma: no-cache` e `Referrer-Policy: no-referrer`.
  - E-mail: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `RESEND_REPLY_TO` e `RESEND_API_URL` (padrão `https://api.resend.com/emails`) por ambiente; o link usa `PUBLIC_APP_URL`, nunca o cabeçalho Host. Sem chave Resend, usa o backend de e-mail do Django (`EMAIL_HOST`/`EMAIL_BACKEND`); sem nenhum dos dois, o backend padrão é `dummy` para não gravar token em log. Falha do provedor é registrada sem token nem corpo e o visitante continua vendo a resposta genérica. Nenhuma chave real está no repositório.
  - Frontend: `/esqueci-senha` e `/redefinir-senha` públicas, "Esqueci minha senha" no login aponta para `/esqueci-senha`; o token é lido da query, removido da URL com `location.replaceState('/redefinir-senha')`, fica só em memória, e o interceptor não envia sessão a endpoints `public/` nem `auth/password/reset*`; sucesso limpa a sessão local e leva ao login com a mensagem de senha alterada; link inválido/expirado mostra "Este link expirou ou já foi usado. Peça um novo link.".
- Validação local: `accounts.tests` (22), `guides.tests_public_demo` (6) e `front/tests/public-recovery.test.cjs` (9), além de `npm run build`.
- Pendente externo: conta Resend, domínio verificado com SPF/DKIM/DMARC e chave no servidor para o teste ponta a ponta com e-mail real; aprovação final do conteúdo da landing e do guia demo; valores definitivos do plano Free.

## (d) Lote de IA resiliente `[feito; teto oficial de Free/Pro pendente de aprovação]`

- O lote (`back/ai/tasks.py`, `generate_steps`) usa somente o primeiro provedor configurado (sem troca automática de provedor no meio do lote) e grava cada passo com transação curta antes de chamar o provedor de novo; nenhuma transação fica aberta durante a chamada de rede.
  - Para no primeiro 429, 503, 401, 402, 403, timeout/erro de rede, conflito de edição ou bloqueio de política/orçamento/circuito, sem repetir o lote nem o passo que falhou. O gateway não repete 429/503 (só conexão que nem chegou ao servidor); 429 abre o circuito na hora.
  - Respostas de erro do lote trazem `detail` neutro com "N de M passos" e os campos `updated_steps`, `preserved_steps`, `total_steps` e `reason`; conflito responde 409 (passos anteriores preservados), limite/orçamento responde 429 e os demais 503. Erros de configuração/limite em passo único continuam com o contrato anterior.
  - `configured_providers` volta a aceitar `LLM_API_KEY`/`LLM_PROVIDER`/`LLM_MODEL` quando não há opções de provedor cadastradas, o que corrigiu boa parte das falhas antigas.
- Seed idempotente: `python manage.py seed_ai_defaults` (`back/ai/management/commands/seed_ai_defaults.py`; aceita `--dry-run`) cria/atualiza `AIPolicy(scope='system', scope_key='system')` e os `AIPrice` de texto Gemini/OpenAI e de narração Gemini a partir de `AI_SYSTEM_*`, `*_MODEL` e `AI_PRICE_*` de `back/.env`. Os padrões (`AI_SYSTEM_DAILY_TOKENS=200000`, `AI_SYSTEM_MONTHLY_TOKENS=3000000`, `AI_SYSTEM_MONTHLY_BUDGET_BRL=100.00`, `AI_SYSTEM_ALERT_PERCENT=80` e preços por milhão) são placeholders de homologação documentados em `back/.env.example`; o teto oficial de Free/Pro e a tabela oficial de preços dependem do Fundador/CFO.
- Testes (`back/ai/tests.py`, 28 no total, todos no CI): atualizados os 7 que falhavam para o contrato novo e adicionados cenários de lote com 429 no 3º de 5 passos (2 salvos, 3 preservados, 3 chamadas), 503 no primeiro/meio/último passo sem retry, 401/402/403, orçamento estourado, conflito no 2º passo mantendo o 1º, passo confirmado no banco antes da chamada seguinte, `seed_ai_defaults` (política, preços, idempotência, orçamento negativo).
- Pendente externo: aprovar teto oficial e preços; rodar o seed no banco de homologação/produção quando o teto for definido.

## PR #1 (Manual por URL): avaliação

- Situação: rascunho aberto, ramo `codex/manual-url-reliability` em `fc188243`, base `b2f17daf`, 13 arquivos (+1044/−117). O documento do PR relata 15 testes de navegador e 17 testes PostgreSQL aprovados, sem execução real com Gemini em produção.
- Conflito com o produto v1: **não**. O PR não altera rotas, menu lateral, `manifest.json` nem `environment.js`; a exposição do Manual por URL continua controlada pelas chaves deste ramo. O PR pode ser aprovado e homologado sem reabrir o recurso na v1.
- Situação técnica: **não está pronto para mesclar como está**. `git merge-tree --write-tree master origin/codex/manual-url-reliability` aponta conflito de conteúdo em `extensao/manual-background.js` e `extensao/manual-observer.js`. `back/manuals/services.py` também mudou dos dois lados desde a base e faz merge automático, mas precisa de revalidação semântica. Oito commits entraram no master desde a base do PR, incluindo fila de provedores de IA e contingência; a garantia de "não repetir provedor" precisa ser revista contra o novo fluxo.
- Caminho recomendado: rebasear o PR sobre o master atual, resolver os dois conflitos preservando a sincronização do observador, rodar `manuals.reliability_tests` e o teste de navegador, revisar a interação com `ai.gateway`/`ai.usage` e só então aprovar. A migração `0003_manualobservation` continua necessária antes de atualizar a extensão.

## Checklist ponta a ponta antes de publicar `[pendente]`

- [ ] CI verde no PR, incluindo `ai.tests` e `accounts.tests` (validado localmente; rodar no PR).
- [x] Landing em `/` e guia demo abertos sem login (validado por testes e build local; conteúdo depende de aprovação).
- [ ] `/privacidade` acessível sem login e texto aprovado juridicamente; URL enviada à ficha da loja.
- [ ] Cadastro, login, convite e recuperação de senha por e-mail real (Resend) testados (código e envio simulados validados localmente; falta conta/domínio Resend).
- [ ] Conta demo com dados fictícios e screenshots reais (ilustrações SVG do demo criadas; screenshots da extensão ainda não).
- [ ] Extensão empacotada na versão 1.2.6: gravar, finalizar e abrir o guia no editor.
- [ ] Me guie em domínio de cliente: diálogo lista os domínios, consentimento recusado bloqueia, consentimento aceito abre a aba e conclui o treinamento.
- [ ] Me guie bloqueia navegação de topo para domínio fora do consentimento, sem quebrar CDN/API do site guiado.
- [ ] Manual por URL oculto no menu, nas rotas, no tour e na API (404) com as chaves padrão.
- [ ] Geração de vídeo sem botão e com API 404.
- [x] Lote de IA: 429/503/401/402/403 param o lote preservando textos já gerados, disjuntor atuando e teto em BRL respeitado (testes automatizados; falta validar com chave real em homologação).
- [ ] `seed_ai_defaults` executado no banco de homologação/produção com o teto oficial aprovado pelo Fundador/CFO.
- [ ] Conta de desenvolvedor da Chrome Web Store criada, taxa paga e ficha revisada contra `docs/CHROME-WEB-STORE-PUBLICACAO.md`.
- [ ] Nenhum dado real de cliente em demo, prints ou política.
