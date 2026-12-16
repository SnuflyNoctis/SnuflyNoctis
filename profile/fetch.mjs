import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const OUT_DIR = path.join(__dirname, 'data');
const OUT_PATH = path.join(OUT_DIR, 'github.json');

const token = process.env.GITHUB_TOKEN?.trim();
if (!token) {
  console.log('No GITHUB_TOKEN found; skipping GitHub fetch (renderer will use sample data).');
  process.exit(0);
}

const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
const username = config.username;

const QUERY = `
  query ProfileData($login: String!) {
    user(login: $login) {
      followers { totalCount }
      pullRequests { totalCount }
      issues { totalCount }
      contributionsCollection {
        totalCommitContributions
        restrictedContributionsCount
        totalPullRequestContributions
        totalIssueContributions
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
            }
          }
        }
      }
      repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC, orderBy: { field: UPDATED_AT, direction: DESC }) {
        totalCount
        nodes {
          name
          stargazerCount
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
                color
              }
            }
          }
        }
      }
    }
  }
`;

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json',
    'User-Agent': `${username}-profile-cards`,
  },
  body: JSON.stringify({ query: QUERY, variables: { login: username } }),
});

if (!res.ok) {
  const text = await res.text();
  throw new Error(`GitHub GraphQL error (${res.status}): ${text}`);
}

const payload = await res.json();
if (payload.errors?.length) {
  throw new Error(`GitHub GraphQL errors: ${JSON.stringify(payload.errors)}`);
}

const user = payload.data?.user;
if (!user) {
  throw new Error(`GitHub user "${username}" not found.`);
}

const repos = user.repositories?.nodes ?? [];
const stars = repos.reduce((sum, r) => sum + (r.stargazerCount ?? 0), 0);

const langMap = new Map();
for (const repo of repos) {
  for (const edge of repo.languages?.edges ?? []) {
    const name = edge.node?.name;
    if (!name) continue;
    const prev = langMap.get(name) ?? { name, size: 0, color: edge.node?.color ?? null };
    prev.size += edge.size ?? 0;
    langMap.set(name, prev);
  }
}

const languages = [...langMap.values()].sort((a, b) => b.size - a.size);
const contrib = user.contributionsCollection;
const calendar = contrib.contributionCalendar;

const output = {
  fetchedAt: new Date().toISOString(),
  username,
  stats: {
    commits: (contrib.totalCommitContributions ?? 0) + (contrib.restrictedContributionsCount ?? 0),
    prs: user.pullRequests?.totalCount ?? contrib.totalPullRequestContributions ?? 0,
    issues: user.issues?.totalCount ?? contrib.totalIssueContributions ?? 0,
    stars,
    repos: user.repositories?.totalCount ?? repos.length,
    followers: user.followers?.totalCount ?? 0,
  },
  languages,
  calendar: {
    totalContributions: calendar.totalContributions ?? 0,
    weeks: calendar.weeks ?? [],
  },
};

await fs.mkdir(OUT_DIR, { recursive: true });
await fs.writeFile(OUT_PATH, JSON.stringify(output, null, 2) + '\n', 'utf8');
console.log(`Saved GitHub data for ${username} to ${path.relative(ROOT, OUT_PATH)}`);
