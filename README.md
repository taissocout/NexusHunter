# 🎯 Nexus Hunter

Bot de scraping de vagas + REST API + Dashboard tudo em um.

Busca vagas no LinkedIn e Google Dorking (57 fontes), filtra com IA (Claude) e exibe num dashboard web local.

---

## Stack

| Camada       | Tecnologia                          |
|---|---|
| API          | Node.js + Express + TypeScript      |
| Banco        | SQLite via Prisma                   |
| Scraping     | Puppeteer + Stealth + Google Dork   |
| IA           | Claude Haiku (Anthropic)            |
| Agendamento  | node-cron                           |
| Frontend     | HTML/CSS/JS puro (zero build step)  |

---

## Instalação

```bash
unzip nexus-hunter.zip -d ~/
cd ~/nexus-hunter
chmod +x install.sh && ./install.sh
```

O `install.sh` instala as dependências, cria o banco e pede as credenciais.

---

## Uso

```bash
npm start          # inicia API + agendador
npm run dev        # modo desenvolvimento com hot-reload
npm run db:studio  # abre Prisma Studio no browser
```

Abra `http://localhost:3000` para ver o dashboard.

---

## Configuração

Edite o `.env` — as variáveis mais importantes:

| Variável          | Descrição                                      |
|---|---|
| `ANTHROPIC_API_KEY` | Chave da API Anthropic (obrigatório)          |
| `LINKEDIN_EMAIL`    | Email do LinkedIn                             |
| `LINKEDIN_PASSWORD` | Senha do LinkedIn (para login automático)     |
| `TARGET_ROLES`      | Cargos separados por vírgula                  |
| `CRON_SCHEDULE`     | Horário do bot em cron (padrão: `0 8 * * *`)  |
| `HEADLESS`          | `true` = Chrome invisível, `false` = visível  |
| `COLLECT_ONLY`      | `true` = só coleta, não candidata             |

---

## API Endpoints

```
GET    /api/jobs                  lista vagas (filtros via query string)
GET    /api/jobs/:id              detalhes de uma vaga
PATCH  /api/jobs/:id/status       atualiza status pessoal
GET    /api/jobs/meta/stats       contadores do dashboard
GET    /api/jobs/meta/runs        histórico de varreduras
POST   /api/jobs/meta/scan        dispara o bot agora
GET    /api/jobs/meta/scan/status verifica se bot está rodando
GET    /api/jobs/meta/login-status verifica se precisa login manual
```

### Filtros disponíveis (GET /api/jobs)

```
?status=approved         filtra por status da IA (pending/approved/rejected)
?userStatus=aplicado     filtra por status pessoal
?workModel=remoto        filtra por modelo de trabalho
?source=gupy             filtra por fonte
?minScore=7              score mínimo da IA
?search=pentest          busca em título e empresa
?page=1&limit=20         paginação
```

---

## Fontes de busca

**LinkedIn** — busca direta com filtros de data, modelo e Easy Apply

**Google Dorking** — 57 alvos organizados em 4 grupos:
- Portais: Glassdoor, Nerdin, Catho, Indeed, Gupy, Greenhouse, Lever...
- Empresas BR de cyber: Tempest, ISH, Axur, Clavis, HackerSec, Redbelt...
- Consultorias: Stefanini, DXC, Accenture, IBM, TOTVS...
- Fintechs e vendors: Nubank, Stone, Itaú, Palo Alto Networks, CrowdStrike...

Fallback automático: Google → Bing → DuckDuckGo quando recebe 403.

---

## Login LinkedIn

O bot tenta na seguinte ordem:
1. **Sessão salva** — reusa cookies se ainda válidos
2. **Login automático** — usa `LINKEDIN_EMAIL` e `LINKEDIN_PASSWORD` do `.env`
3. **Login manual** — se `HEADLESS=false`, abre Chrome visível para login

Se estiver em modo headless e o login falhar, o dashboard exibe um aviso.
Dica: faça o primeiro login com `HEADLESS=false`, depois troque para `true`.

---

## Deploy (Railway — em breve)

```bash
# Variáveis de ambiente no Railway:
# ANTHROPIC_API_KEY, LINKEDIN_EMAIL, LINKEDIN_PASSWORD, TARGET_ROLES...
# DATABASE_URL não é necessário (SQLite local)
```

---

## Estrutura

```
src/
├── server.ts              entry point
├── app.ts                 Express + middlewares
├── config/                env + logger
├── db/                    Prisma client + queries
├── scraper/               LinkedIn + Google Dork
├── ai/                    avaliação com Claude
├── scheduler/             pipeline + cron
└── api/
    ├── controllers/
    ├── routes/
    └── middlewares/
public/
└── index.html             dashboard (zero build)
prisma/
└── schema.prisma
```
