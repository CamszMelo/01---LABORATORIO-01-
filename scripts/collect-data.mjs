// Lab01S01 — Coleta de dados dos 100 repositórios mais populares do GitHub.
//
// Passo 1: REST Search API (garante ordenação exata por estrelas, algo que a
//   GraphQL search API não oferece de forma confiável).
// Passo 2: uma única requisição GraphQL, com um alias por repositório, para
//   coletar todas as métricas necessárias às RQ01-RQ06 de uma vez.
//
// Uso:
//   GITHUB_TOKEN=xxxx node scripts/collect-data.mjs

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const TOKEN = process.env.GITHUB_TOKEN;
if (!TOKEN) {
  console.error("Defina a variável de ambiente GITHUB_TOKEN antes de rodar.");
  process.exit(1);
}

const TOTAL_REPOS = 100;
const HEADERS = {
  Authorization: `Bearer ${TOKEN}`,
  Accept: "application/vnd.github+json",
  "Content-Type": "application/json",
};

async function fetchTopRepoNames(count) {
  const perPage = 100;
  const names = [];
  let page = 1;
  while (names.length < count) {
    const url = `https://api.github.com/search/repositories?q=stars:%3E1&sort=stars&order=desc&per_page=${perPage}&page=${page}`;
    const res = await fetch(url, { headers: HEADERS });
    if (!res.ok) {
      throw new Error(`REST search falhou: ${res.status} ${await res.text()}`);
    }
    const json = await res.json();
    for (const item of json.items) {
      names.push({ owner: item.owner.login, name: item.name });
      if (names.length >= count) break;
    }
    if (json.items.length < perPage) break;
    page += 1;
  }
  return names.slice(0, count);
}

function buildGraphQLQuery(repos) {
  const fields = `
    nameWithOwner
    url
    stargazerCount
    forkCount
    createdAt
    updatedAt
    pushedAt
    primaryLanguage { name }
    licenseInfo { name }
    issues { totalCount }
    closedIssues: issues(states: CLOSED) { totalCount }
    pullRequests(states: MERGED) { totalCount }
    releases { totalCount }
  `;
  const parts = repos.map(
    (r, i) => `r${i}: repository(owner: ${JSON.stringify(r.owner)}, name: ${JSON.stringify(r.name)}) { ${fields} }`
  );
  return `query { ${parts.join("\n")} }`;
}

const BATCH_SIZE = 10;
const MAX_RETRIES = 4;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchMetricsBatch(repos, offset) {
  const query = buildGraphQLQuery(repos);
  let lastErr;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res = await fetch("https://api.github.com/graphql", {
        method: "POST",
        headers: HEADERS,
        body: JSON.stringify({ query }),
      });
      if (!res.ok) {
        throw new Error(`GraphQL falhou: ${res.status} ${(await res.text()).slice(0, 200)}`);
      }
      const json = await res.json();
      if (json.errors) {
        console.error("GraphQL retornou erros parciais:", JSON.stringify(json.errors, null, 2));
      }
      // Re-key from r0..rN (local to batch) back to the global index (offset+i)
      const remapped = {};
      for (const [key, value] of Object.entries(json.data || {})) {
        const localIndex = Number(key.slice(1));
        remapped[`r${offset + localIndex}`] = value;
      }
      return remapped;
    } catch (err) {
      lastErr = err;
      const wait = attempt * 2000;
      console.warn(`  tentativa ${attempt} falhou (${err.message.slice(0, 80)}), retry em ${wait}ms...`);
      await sleep(wait);
    }
  }
  throw lastErr;
}

async function fetchMetrics(repos) {
  let data = {};
  for (let i = 0; i < repos.length; i += BATCH_SIZE) {
    const batch = repos.slice(i, i + BATCH_SIZE);
    console.log(`  lote ${i / BATCH_SIZE + 1}: repositórios ${i + 1}-${i + batch.length}`);
    const batchData = await fetchMetricsBatch(batch, i);
    data = { ...data, ...batchData };
  }
  return data;
}

function daysBetween(a, b) {
  return Math.round((a - b) / (1000 * 60 * 60 * 24));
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
  console.log(`Buscando os top ${TOTAL_REPOS} repositórios por estrelas (REST search)...`);
  const repoNames = await fetchTopRepoNames(TOTAL_REPOS);
  console.log(`Encontrados ${repoNames.length} repositórios. Consultando métricas via GraphQL...`);

  const data = await fetchMetrics(repoNames);
  const now = new Date();

  const rows = repoNames.map((r, i) => {
    const repo = data[`r${i}`];
    if (!repo) return null;

    const createdAt = new Date(repo.createdAt);
    const updatedAt = new Date(repo.updatedAt);
    const totalIssues = repo.issues.totalCount;
    const closedIssues = repo.closedIssues.totalCount;

    return {
      rank: i + 1,
      nameWithOwner: repo.nameWithOwner,
      url: repo.url,
      stars: repo.stargazerCount,
      forks: repo.forkCount,
      primaryLanguage: repo.primaryLanguage ? repo.primaryLanguage.name : "",
      license: repo.licenseInfo ? repo.licenseInfo.name : "",
      createdAt: repo.createdAt,
      ageDays: daysBetween(now, createdAt),
      updatedAt: repo.updatedAt,
      daysSinceLastUpdate: daysBetween(now, updatedAt),
      pushedAt: repo.pushedAt,
      mergedPullRequests: repo.pullRequests.totalCount,
      releasesCount: repo.releases.totalCount,
      totalIssues,
      closedIssues,
      closedIssuesRatio: totalIssues > 0 ? (closedIssues / totalIssues).toFixed(4) : "",
    };
  }).filter(Boolean);

  const headers = Object.keys(rows[0]);
  const csvLines = [
    headers.join(","),
    ...rows.map((row) => headers.map((h) => toCsvValue(row[h])).join(",")),
  ];

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const outPath = path.join(__dirname, "..", "data", "top100_repositories.csv");
  writeFileSync(outPath, csvLines.join("\n") + "\n", "utf-8");

  console.log(`OK: ${rows.length} repositórios salvos em ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
