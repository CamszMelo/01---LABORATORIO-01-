# Lab01 — Características de repositórios populares + Setup do Kanban

**Disciplina:** Laboratório de Experimentação de Software
**Sprint:** Lab01S01

Board (GitHub Projects v2): https://github.com/users/CamszMelo/projects/3
Repositório: https://github.com/CamszMelo/01---LABORATORIO-01-

## Parte 1 — Mineração de dados

### Metodologia de coleta

A coleta é feita em dois passos, em [`scripts/collect-data.mjs`](scripts/collect-data.mjs):

1. **REST Search API** (`GET /search/repositories?sort=stars&order=desc`) para obter os
   100 repositórios com maior número de estrelas, na ordem exata — a GraphQL Search API
   do GitHub não garante ordenação por estrelas (retorna por relevância), então essa etapa
   fica a cargo da REST API, que suporta `sort`/`order` nativamente.
2. **GraphQL API**, em lotes de 10 repositórios por requisição (uma consulta única de 100
   travava com `502` no servidor do GitHub), usando um alias por repositório para buscar,
   em uma única viagem por lote, todos os campos necessários às RQs:

   | Campo GraphQL | RQ | Métrica |
   |---|---|---|
   | `createdAt` | RQ01 | Idade do repositório |
   | `pullRequests(states: MERGED).totalCount` | RQ02 | Total de PRs aceitas |
   | `releases.totalCount` | RQ03 | Total de releases |
   | `updatedAt` | RQ04 | Tempo até a última atualização |
   | `primaryLanguage.name` | RQ05 | Linguagem primária |
   | `issues.totalCount` / `issues(states: CLOSED).totalCount` | RQ06 | Razão issues fechadas/total |

   *Fonte de referência para "linguagens mais populares" (RQ05): GitHub Octoverse* — a
   ser usada de forma consistente ao longo de todo o laboratório na comparação da RQ05.

Rodar a coleta:

```bash
GITHUB_TOKEN=xxxx node scripts/collect-data.mjs
```

Saída: [`data/top100_repositories.csv`](data/top100_repositories.csv), 100 linhas, uma por
repositório, com todas as colunas acima já calculadas (idade em dias, dias desde a última
atualização, razão de issues fechadas).

### Próximos passos (sprints seguintes)

A análise das RQs (medianas, contagens por categoria, discussão hipótese vs. resultado) e
o relatório final consolidado ficam para as próximas sprints — ver issues
[#4](https://github.com/CamszMelo/01---LABORATORIO-01-/issues/4) e
[#5](https://github.com/CamszMelo/01---LABORATORIO-01-/issues/5) no board.

## Parte 2 — Configuração do processo (GitHub Projects)

- **Board:** [Projects v2](https://github.com/users/CamszMelo/projects/3), vinculado ao
  repositório `CamszMelo/01---LABORATORIO-01-`.
- **Cartões:** cada cartão é uma Issue real do repositório (nunca draft issue solta),
  rastreável via API, com campo **Assignee** preenchido.
- **Colunas (campo Status):** `Back Log → To do → Doing → Review → Done`.
- **Limite de WIP (coluna Doing):** **1**. Justificativa: o grupo é composto por uma única
  integrante, então permitir mais de uma issue simultânea em "Doing" só geraria trabalho
  paralelo inacabado e contexto fragmentado sem nenhum ganho de paralelismo real — o
  limite força conclusão (ou explicitamente mover para Review) antes de iniciar a próxima
  tarefa.
- **Snapshot de fechamento de sprint:** [`scripts/export-sprint-snapshot.mjs`](scripts/export-sprint-snapshot.mjs)
  consulta os itens do Project via GraphQL (título, status, assignee, estado da issue) e
  exporta para `data/sprint-snapshots/<Sprint>.csv`. Roda-se ao final de cada sprint,
  acumulando um histórico que a API do Projects não guarda de outra forma:

  ```bash
  GITHUB_TOKEN=xxxx node scripts/export-sprint-snapshot.mjs Lab01S01
  ```

  Primeiro snapshot gerado: [`data/sprint-snapshots/Lab01S01.csv`](data/sprint-snapshots/Lab01S01.csv).

### Estado do board ao final do Lab01S01

| Issue | Título | Status |
|---|---|---|
| [#1](https://github.com/CamszMelo/01---LABORATORIO-01-/issues/1) | Implementar e rodar script de coleta de dados (GraphQL) para 100 repositórios | Done |
| [#2](https://github.com/CamszMelo/01---LABORATORIO-01-/issues/2) | Configurar GitHub Projects v2 (colunas Status, limite de WIP, vínculo com repositório) | Done |
| [#3](https://github.com/CamszMelo/01---LABORATORIO-01-/issues/3) | Implementar script de snapshot de sprint (export GraphQL → CSV) | Done |
| [#4](https://github.com/CamszMelo/01---LABORATORIO-01-/issues/4) | Escrever o relatório final do Lab01 | Back Log |
| [#5](https://github.com/CamszMelo/01---LABORATORIO-01-/issues/5) | Analisar resultados por RQ (RQ01-RQ07) | Back Log |

## Estrutura do repositório

```
scripts/
  collect-data.mjs            # Parte 1 — coleta REST + GraphQL dos 100 repositórios
  setup-project.mjs           # cria issues e as adiciona ao Project (referência; a
                               # criação real foi feita manualmente por limitação de
                               # escopo do token usado nesta sessão)
  export-sprint-snapshot.mjs  # Parte 2, item 6 — snapshot de fechamento de sprint
data/
  top100_repositories.csv     # dataset da Parte 1
  sprint-snapshots/
    Lab01S01.csv               # snapshot do board ao final desta sprint
```

Requer Node.js ≥ 18 (usa `fetch` nativo). Nenhuma dependência externa.
