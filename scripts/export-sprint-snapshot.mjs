// #3 Exporta o estado atual do GitHub Projects v2 para um CSV de snapshot.
//
// O GitHub Projects não guarda histórico de mudança de coluna consultável via
// API — por isso, ao final de cada sprint, rodamos este script e acumulamos
// os snapshots em data/sprint-snapshots/. Essa série de arquivos serve de
// base de dados para os Labs 04 e 05.
//
// Uso:
//   GITHUB_TOKEN=xxxx node scripts/export-sprint-snapshot.mjs Lab01S01

import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const TOKEN = process.env.GITHUB_TOKEN;
if (!TOKEN) {
  console.error("Defina a variável de ambiente GITHUB_TOKEN antes de rodar.");
  process.exit(1);
}

const sprintLabel = process.argv[2];
if (!sprintLabel) {
  console.error("Uso: node scripts/export-sprint-snapshot.mjs <SprintLabel>  (ex: Lab01S01)");
  process.exit(1);
}

const OWNER_LOGIN = "CamszMelo";
const PROJECT_NUMBER = 3;

const HEADERS = {
  Authorization: `Bearer ${TOKEN}`,
  Accept: "application/vnd.github+json",
  "Content-Type": "application/json",
};

async function gql(query, variables = {}) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: HEADERS,
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) {
    throw new Error(`GraphQL falhou: ${res.status} ${await res.text()}`);
  }
  const json = await res.json();
  if (json.errors) {
    throw new Error(`GraphQL error: ${JSON.stringify(json.errors)}`);
  }
  return json.data;
}

async function fetchAllItems() {
  const items = [];
  let after = null;
  let hasNextPage = true;

  while (hasNextPage) {
    const data = await gql(
      `query($login: String!, $number: Int!, $after: String) {
        user(login: $login) {
          projectV2(number: $number) {
            title
            items(first: 50, after: $after) {
              pageInfo { hasNextPage endCursor }
              nodes {
                id
                fieldValueByName(name: "Status") {
                  ... on ProjectV2ItemFieldSingleSelectValue { name }
                }
                content {
                  ... on Issue {
                    number
                    title
                    state
                    url
                    assignees(first: 5) { nodes { login } }
                  }
                }
              }
            }
          }
        }
      }`,
      { login: OWNER_LOGIN, number: PROJECT_NUMBER, after }
    );

    const project = data.user.projectV2;
    for (const node of project.items.nodes) {
      if (!node.content) continue; // item sem Issue vinculada
      items.push({
        issueNumber: node.content.number,
        title: node.content.title,
        state: node.content.state,
        status: node.fieldValueByName ? node.fieldValueByName.name : "",
        assignees: node.content.assignees.nodes.map((a) => a.login).join(";"),
        url: node.content.url,
      });
    }

    hasNextPage = project.items.pageInfo.hasNextPage;
    after = project.items.pageInfo.endCursor;
  }

  return items;
}

function toCsvValue(v) {
  if (v === null || v === undefined) return "";
  const s = String(v);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

async function main() {
  console.log(`Exportando snapshot do Project (sprint: ${sprintLabel})...`);
  const items = await fetchAllItems();

  const snapshotDate = new Date().toISOString();
  const rows = items.map((item) => ({
    sprint: sprintLabel,
    snapshotDate,
    ...item,
  }));

  const headers = ["sprint", "snapshotDate", "issueNumber", "title", "state", "status", "assignees", "url"];
  const csvLines = [
    headers.join(","),
    ...rows.map((row) => headers.map((h) => toCsvValue(row[h])).join(",")),
  ];

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const outDir = path.join(__dirname, "..", "data", "sprint-snapshots");
  mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, `${sprintLabel}.csv`);
  writeFileSync(outPath, csvLines.join("\n") + "\n", "utf-8");

  console.log(`OK: ${rows.length} itens salvos em ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
