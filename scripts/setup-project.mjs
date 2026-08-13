// Lab01S01 — Cria as Issues iniciais do repositório, adiciona ao GitHub
// Projects v2 já existente e define o Status inicial de cada uma.
//
// Uso:
//   GITHUB_TOKEN=xxxx node scripts/setup-project.mjs

const TOKEN = process.env.GITHUB_TOKEN;
if (!TOKEN) {
  console.error("Defina a variável de ambiente GITHUB_TOKEN antes de rodar.");
  process.exit(1);
}

const OWNER = "CamszMelo";
const REPO = "01---LABORATORIO-01-";
const REPO_ID = "R_kgDOT3tYxA";
const PROJECT_ID = "PVT_kwHOA9Fowc4BgTIG";
const STATUS_FIELD_ID = "PVTSSF_lAHOA9Fowc4BgTIGzhaf1VQ";
const STATUS_OPTIONS = {
  "Back Log": "f75ad846",
  "To do": "47fc9ee4",
  Doing: "b54ee4bc",
  Review: "98236657",
  Done: "57fab982",
};

const REST_HEADERS = {
  Authorization: `Bearer ${TOKEN}`,
  Accept: "application/vnd.github+json",
  "Content-Type": "application/json",
};

async function gql(query, variables = {}) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: REST_HEADERS,
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors) {
    throw new Error(`GraphQL error: ${JSON.stringify(json.errors)}`);
  }
  return json.data;
}

async function createIssue(title, body) {
  const res = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/issues`, {
    method: "POST",
    headers: REST_HEADERS,
    body: JSON.stringify({ title, body, assignees: [OWNER] }),
  });
  if (!res.ok) {
    throw new Error(`createIssue falhou: ${res.status} ${await res.text()}`);
  }
  return res.json();
}

async function addIssueToProject(issueNodeId) {
  const data = await gql(
    `mutation($projectId: ID!, $contentId: ID!) {
      addProjectV2ItemById(input: { projectId: $projectId, contentId: $contentId }) {
        item { id }
      }
    }`,
    { projectId: PROJECT_ID, contentId: issueNodeId }
  );
  return data.addProjectV2ItemById.item.id;
}

async function setStatus(itemId, statusName) {
  const optionId = STATUS_OPTIONS[statusName];
  if (!optionId) throw new Error(`Status desconhecido: ${statusName}`);
  await gql(
    `mutation($projectId: ID!, $itemId: ID!, $fieldId: ID!, $optionId: String!) {
      updateProjectV2ItemFieldValue(input: {
        projectId: $projectId,
        itemId: $itemId,
        fieldId: $fieldId,
        value: { singleSelectOptionId: $optionId }
      }) { projectV2Item { id } }
    }`,
    { projectId: PROJECT_ID, itemId, fieldId: STATUS_FIELD_ID, optionId }
  );
}

const ISSUES = [
  {
    title: "Implementar e rodar script de coleta de dados (GraphQL) para 100 repositórios",
    body:
      "Consultar a API do GitHub (REST para ranking exato por estrelas + GraphQL para as métricas) " +
      "e gerar data/top100_repositories.csv com os campos necessários às RQ01-RQ06: idade, PRs " +
      "aceitas, releases, última atualização, linguagem primária, razão de issues fechadas.\n\n" +
      "Script: scripts/collect-data.mjs",
    status: "Done",
  },
  {
    title: "Configurar GitHub Projects v2 (colunas Status, limite de WIP, vínculo com repositório)",
    body:
      "Criar o board Kanban do grupo, vincular ao repositório, configurar o campo Status com as " +
      "colunas Backlog → To Do → Doing → Review → Done, e definir/documentar o limite de WIP da " +
      "coluna Doing.",
    status: "Doing",
  },
  {
    title: "Implementar script de snapshot de sprint (export GraphQL → CSV)",
    body:
      "Script que consulta os itens do Project via GraphQL e exporta título, status e responsável " +
      "para um CSV, para servir de base de dados histórica dos Labs 04 e 05 (o Projects não guarda " +
      "histórico de mudança de coluna consultável via API).",
    status: "To do",
  },
  {
    title: "Analisar resultados por RQ (RQ01-RQ07) e escrever a discussão",
    body:
      "Calcular medianos/contagens por RQ a partir de data/top100_repositories.csv, comparar com as " +
      "hipóteses informais, e responder a RQ07 (comparação de RQ02/03/04 por linguagem).",
    status: "Back Log",
  },
  {
    title: "Escrever o relatório final do Lab01 (introdução, metodologia, resultados, discussão)",
    body:
      "Consolidar introdução com hipóteses, metodologia de coleta, resultados por RQ, discussão e a " +
      "seção 'Configuração do processo' (estrutura do board + política de WIP), com print do board.",
    status: "Back Log",
  },
];

async function main() {
  for (const issueSpec of ISSUES) {
    console.log(`Criando issue: ${issueSpec.title}`);
    const issue = await createIssue(issueSpec.title, issueSpec.body);
    console.log(`  -> #${issue.number} (${issue.node_id})`);

    const itemId = await addIssueToProject(issue.node_id);
    await setStatus(itemId, issueSpec.status);
    console.log(`  -> adicionada ao Project, status = ${issueSpec.status}`);
  }
  console.log("Concluído.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
