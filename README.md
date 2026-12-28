# OCTOR

> **Projeto principal do portfólio** · [Abrir aplicação](https://octor.app.br) · [Documentação](docs/README.md) · [Código-fonte](https://github.com/viituux/octor)

![Angular](https://img.shields.io/badge/Angular-19-DD0031?logo=angular&logoColor=white) ![Django](https://img.shields.io/badge/Django-DRF-092E20?logo=django&logoColor=white) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-DB-336791?logo=postgresql&logoColor=white) ![Chrome](https://img.shields.io/badge/Chrome-MV3-4285F4?logo=googlechrome&logoColor=white)

## Visão geral

O OCTOR transforma a execução de tarefas repetitivas em guias visuais reutilizáveis. A extensão do Chrome captura ações, seletores e capturas de tela; o backend organiza guias, equipes, treinamentos e avaliações; o frontend oferece o editor, a biblioteca e o acompanhamento dos resultados. A geração de instruções e o **Manual por URL** usam Gemini no backend.

## Destaques

- Gravação de passos com contexto, seletores e verificações de consistência.
- Editor de guias com instruções apoiadas por IA e narração.
- **Me guie:** destaca elementos da interface enquanto o usuário executa a tarefa.
- **Manual por URL:** gera um rascunho a partir de regiões de uma página para revisão.
- Treinamentos com quiz obrigatório, ranking, estrelas e comentários.
- Conta, sessões, notificações internas, favoritos, lixeira e equipes.

## Stack principal

| Camada | Tecnologia |
| --- | --- |
| Interface | Angular 19 |
| API | Django + Django REST Framework |
| Dados | PostgreSQL e Redis |
| Extensão | Chrome Manifest V3 |
| Infraestrutura | Docker Compose |
| IA | Gemini (no backend) |
## Documentação

- **[Continuidade para outro agente](docs/CONTINUIDADE-AGENTE.md)**: decisões recentes, publicação, validações e pendências.

Para reconstruir o projeto na mão, comece pelo [roteiro de reconstrução](docs/RECONSTRUCAO.md).

- **[Documentação técnica completa](docs/DOCUMENTACAO-TECNICA.md)**: arquitetura, instalação, ambiente, modelos, API, segurança e operação.
- **[Manual do usuário](docs/MANUAL-DO-USUARIO.md)**: conta, gravação, voz, editor, Manual por URL, Me guie e treinamentos.
- [Quiz obrigatório e ranking](docs/QUIZ-OBRIGATORIO.md).
- [Versionamento e auditoria](docs/VERSIONAMENTO-E-AUDITORIA.md).
- [Índice da documentação](docs/README.md).
- [Frontend](front/README.md), [backend](back/README.md), [extensão](extensao/README.md) e [stack](docs/STACK.md).

Base consolidada em **6 de novembro de 2026**, verificada nos fontes atuais. A documentação técnica consolidada substitui descrições históricas de recursos já alterados.

## Estrutura

```text
PROJETO OCTOR/
├── front/                # Angular 19: interface web
├── back/                 # Django/DRF: API, PostgreSQL e integrações
│   ├── accounts/         # Conta, Google, sessões e notificações
│   ├── guides/           # Guias, passos e equipes
│   ├── trainings/        # Treinamentos, quiz obrigatório e feedback
│   ├── manuals/          # Capturas privadas, Manual por URL e revisão
│   ├── ai/               # Instruções e narração
│   └── videos/           # Pipeline de vídeo ainda simulado
├── extensao/             # Chrome MV3: captura, voz e Me guie
├── docs/                 # Documentação
├── scripts/              # Ferramentas compartilhadas de tema
├── design-tokens.json    # Tema claro e acento azul
└── docker-compose.yml    # PostgreSQL e Redis; não executa a aplicação inteira
```

## Iniciar localmente

Pré-requisitos: Python, Node/npm, PostgreSQL e Chrome 116 ou superior. Execute na raiz local `D:\PROJETO OCTOR`:

```powershell
# Somente para uma instalação nova; preserve um ambiente existente funcional.
python -m venv back/venv
back/venv/Scripts/python.exe -m pip install -r back/requirements.txt
```

Se ainda não existir, copie `back/.env.example` para `back/.env`. Crie o banco PostgreSQL e configure a conexão antes das migrations. Não sobrescreva seu `.env` existente.

```powershell
back/venv/Scripts/python.exe back/manage.py migrate
back/venv/Scripts/python.exe back/manage.py seed_ai_defaults
back/venv/Scripts/python.exe back/manage.py createsuperuser
back/venv/Scripts/python.exe back/manage.py runserver 8000
```

`seed_ai_defaults` cria (ou atualiza) a política de sistema `AIPolicy(scope='system')` e os preços `AIPrice` de texto e narração a partir das variáveis `AI_*` de `back/.env`; pode ser repetido sem duplicar linhas. Os valores padrão são de homologação e o teto oficial do plano Free/Pro ainda depende de aprovação. Para redefinição de senha, configure `PUBLIC_APP_URL` e, quando houver domínio verificado, `RESEND_API_KEY`/`RESEND_FROM_EMAIL`; sem chave, o envio usa `EMAIL_HOST` ou `EMAIL_BACKEND` (para ver o e-mail no terminal local, use `django.core.mail.backends.console.EmailBackend`).

Em outro terminal, entre em `front/` e execute `npm ci` e `npm start`. Abra `http://localhost:4200`.

No Chrome, abra `chrome://extensions`, ative o modo do desenvolvedor e carregue sem compactação a pasta **`extensao`**. Conecte a conta no painel lateral. Recarregue extensão e páginas após atualizações.

O Compose mantém nomes legados de PostgreSQL e pode conflitar com o banco local na porta 5432. Consulte o guia técnico antes de utilizá-lo. SQLite não é uma alternativa configurada.

## Funcionalidades atuais

- Gravação de ações, contexto, seletores e capturas com verificações de consistência.
- Editor de passos, instruções por IA, narração e impressão para PDF pelo navegador.
- Biblioteca pessoal, favoritos, lixeira, compartilhamentos e equipes.
- Conta, perfil, senha, sessões e Google condicionado à configuração OAuth.
- Treinamentos com cinco perguntas obrigatórias nas novas versões, ranking por acertos/tempo, estrelas e comentários.
- Notificações internas com controle de leitura.
- **Me guie:** abre o sistema e destaca elementos; o usuário realiza as ações.
- **Manual por URL:** coleta até seis regiões de uma página e gera um rascunho para revisão com Gemini no backend (oculto na v1 pública).
- **Landing pública e guia demo:** `/` apresenta o produto e o guia "Como cadastrar um produto" (Loja Exemplo) aberto em `/demo`, sem login; recuperação de senha em `/esqueci-senha` e `/redefinir-senha`.

As demais funções de IA mantêm a configuração Gemini. Chaves pertencem somente ao backend. O Manual por URL não navega autonomamente entre páginas e seus passos de referência não habilitam Me guie. O pipeline de vídeo é simulado e não produz arquivo final real. Não há captura desktop ou mascote. Treinamentos antigos preservam seu fluxo original.

A configuração de desenvolvimento exige revisão de CORS, hosts, URLs, HTTPS e acesso à mídia antes de hospedar dados reais. Consulte as limitações na documentação técnica.

## Verificação

Na raiz:

```powershell
back/venv/Scripts/python.exe back/manage.py check
back/venv/Scripts/python.exe back/manage.py test manuals.tests videos.tests guides.tests_test_authorization guides.tests_public_demo accounts.tests ai.tests --settings=config.test_settings --noinput
node --test front/tests/*.test.cjs
node --test extensao/tests/*.test.cjs
```

Em `front/`, execute `npm run build`. O CI equivalente está em `.github/workflows/ci.yml`. Na v1 pública, `MANUAL_BY_URL_ENABLED` e `VIDEO_GENERATION_ENABLED` ficam `false` por padrão; o Me guie aceita domínios de clientes somente com consentimento explícito no roteiro. Detalhes em `docs/P0-EXECUCAO-V1.md`. O guia técnico inclui os demais testes, dados de demonstração e roteiro de aceitação.

Repositório: [viituux/octor](https://github.com/viituux/octor).

### Gemini no Manual por URL

Instale as dependências com `python -m pip install -r back/requirements.txt`.
Configure `GEMINI_API_KEY` e `GEMINI_MODEL` em `back/.env`. Use um modelo Gemini
com entrada de imagem e saída JSON e reinicie a API e o worker do manual.
Carregue a extensão atualizada, abra Manual por URL e informe um objetivo.
Para validar a troca de conta, use um perfil de teste no YouTube, confira o
menu e a lista de contas capturados e revise o rascunho antes de criar o guia.

---

## Autor

**João Victor Marques de Lima da Luz** - Desenvolvedor de Software | Full Stack - Manaus, AM

[Portfólio](https://joao-victor-marques-full-stack-developer-prv548ur7x.openbot.site) · [LinkedIn](https://linkedin.com/in/joao-victor-marques) · [GitHub](https://github.com/viituux) · joaomarques210103@gmail.com