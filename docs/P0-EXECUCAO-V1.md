# OCTOR Web v1 + Extensão 1.2.5: execução dos 6 P0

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
  - Backend: Python 3.13, `manage.py check`, `makemigrations --check --dry-run` e testes com `config.test_settings` (SQLite em memória, sem serviço externo). O comando inicial roda `manuals.tests videos.tests guides.tests_test_authorization`; `ai.tests` entra quando as 7 falhas conhecidas do item (d) forem corrigidas.
  - Frontend: Node 24, `npm ci`, `npm run build` e `node --test tests/*.test.cjs`.
  - Extensão: Node 24, `node --check *.js` e `node --test tests/*.test.cjs`.
- Testes novos: `extensao/tests/playback-policy.test.cjs` (7), `front/tests/playback-consent.test.cjs` (3), `back/manuals/tests.py` (3) e `back/videos/tests.py` (2).
- Comandos locais equivalentes:
  - `cd back; python manage.py test manuals.tests videos.tests --settings=config.test_settings --noinput`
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

## (c) Landing, guia demo aberto e recuperação de senha `[pendente]`

- Landing: hoje `/` redireciona para `/guides` (e daí para `/login`). Tarefa: componente público em `/` com proposta, botões "Criar conta", "Entrar" e "Ver guia de demonstração".
- Guia demo sem login: tarefa de backend com endpoint público somente leitura para um guia marcado como demo (flag no guia ou registro de configuração), servindo passos e imagens sem dados de clientes; alternativa de menor risco é um JSON estático versionado em `front/public/demo/` e uma rota pública `/demo`. Precisa de decisão de conteúdo e de um guia real de exemplo.
- Recuperação de senha: hoje "Esqueci minha senha" abre `mailto:suporte@octor.app.br`. Tarefa: endpoints `POST /api/auth/password-reset/` (sempre 202, sem revelar se o e-mail existe) e `POST /api/auth/password-reset/confirm/` (token de uso único com validade curta), templates de e-mail, páginas no front e throttle. O envio depende de conta Resend, chave de API e domínio verificado; até lá, o Django pode usar SMTP de teste em desenvolvimento.
- Critério de aceite: usuário anônimo vê a landing, abre o guia demo e conclui a leitura; pedido de recuperação chega por e-mail e troca a senha; link expirado mostra mensagem clara.

## (d) Lote de IA resiliente `[parcial, com falhas no master]`

- O master já recebeu fila de provedores e contingência Gemini/OpenAI (`0abeb853`, `e625d628`), além de circuito (`AI_CIRCUIT_FAILURES`, `AI_CIRCUIT_SECONDS`) e limites por política em `back/ai/usage.py`.
- Problema encontrado neste ramo: rodando `cd back; python manage.py test ai.tests --settings=config.test_settings --noinput`, 7 de 16 testes falham no HEAD `dbfb4fdc` (mensagens de erro diferentes das esperadas e respostas 503 em cenários que deveriam gerar ou retornar 409). As falhas não são causadas por este ramo; indicam que os commits recentes de IA não atualizaram testes e/ou contrato.
- Tarefas para fechar o P0:
  1. Corrigir os 7 testes ou o código que eles cobrem e incluí-los no CI (`ai.tests`).
  2. No lote, parar no primeiro 429/503 do provedor, preservar os textos já gerados e marcar o restante como pendente, sem repetir o lote inteiro.
  3. Confirmar o disjuntor por provedor e a retomada após `AI_CIRCUIT_SECONDS`.
  4. Teto de custo em BRL configurável por política, com mensagem pública neutra e sem vazar credenciais.
  5. Testes de integração simulando 429, 503, timeout e teto atingido.

## PR #1 (Manual por URL): avaliação

- Situação: rascunho aberto, ramo `codex/manual-url-reliability` em `fc188243`, base `b2f17daf`, 13 arquivos (+1044/−117). O documento do PR relata 15 testes de navegador e 17 testes PostgreSQL aprovados, sem execução real com Gemini em produção.
- Conflito com o produto v1: **não**. O PR não altera rotas, menu lateral, `manifest.json` nem `environment.js`; a exposição do Manual por URL continua controlada pelas chaves deste ramo. O PR pode ser aprovado e homologado sem reabrir o recurso na v1.
- Situação técnica: **não está pronto para mesclar como está**. `git merge-tree --write-tree master origin/codex/manual-url-reliability` aponta conflito de conteúdo em `extensao/manual-background.js` e `extensao/manual-observer.js`. `back/manuals/services.py` também mudou dos dois lados desde a base e faz merge automático, mas precisa de revalidação semântica. Oito commits entraram no master desde a base do PR, incluindo fila de provedores de IA e contingência; a garantia de "não repetir provedor" precisa ser revista contra o novo fluxo.
- Caminho recomendado: rebasear o PR sobre o master atual, resolver os dois conflitos preservando a sincronização do observador, rodar `manuals.reliability_tests` e o teste de navegador, revisar a interação com `ai.gateway`/`ai.usage` e só então aprovar. A migração `0003_manualobservation` continua necessária antes de atualizar a extensão.

## Checklist ponta a ponta antes de publicar `[pendente]`

- [ ] CI verde no PR, incluindo `ai.tests` após o item (d).
- [ ] Landing em `/` e guia demo abertos sem login.
- [ ] `/privacidade` acessível sem login e texto aprovado juridicamente; URL enviada à ficha da loja.
- [ ] Cadastro, login, convite e recuperação de senha por e-mail real (Resend) testados.
- [ ] Conta demo com dados fictícios e screenshots reais.
- [ ] Extensão empacotada na versão 1.2.5: gravar, finalizar e abrir o guia no editor.
- [ ] Me guie em domínio de cliente: diálogo lista os domínios, consentimento recusado bloqueia, consentimento aceito abre a aba e conclui o treinamento.
- [ ] Me guie bloqueia navegação de topo para domínio fora do consentimento, sem quebrar CDN/API do site guiado.
- [ ] Manual por URL oculto no menu, nas rotas, no tour e na API (404) com as chaves padrão.
- [ ] Geração de vídeo sem botão e com API 404.
- [ ] Lote de IA: 429/503 para o lote preservando textos já gerados, disjuntor atuando e teto em BRL respeitado.
- [ ] Conta de desenvolvedor da Chrome Web Store criada, taxa paga e ficha revisada contra `docs/CHROME-WEB-STORE-PUBLICACAO.md`.
- [ ] Nenhum dado real de cliente em demo, prints ou política.
