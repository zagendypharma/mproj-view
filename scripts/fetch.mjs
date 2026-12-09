// يجلب الإيشوز والتعليقات من مستودع Mproj الخاص ويحدّث data/council.json
// يحتاج متغير بيئة MPROJ_TOKEN (توكن وصول للمستودع الخاص، صلاحية Issues: read فقط).
// من غيره السكربت بيقف من غير ما يلمس الملف القديم.

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { shapeCouncil } from './shape.mjs';
import { redactDeep } from './redact.mjs';

const REPO = process.env.MPROJ_REPO || 'zagendypharma/Mproj';
const TOKEN = process.env.MPROJ_TOKEN || process.env.GH_TOKEN || '';
const OUT = 'data/council.json';

if (!TOKEN) {
  console.error('MPROJ_TOKEN غير موجود — لم يتم التحديث.');
  process.exit(1);
}

async function api(path) {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'mproj-view-builder',
    },
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} على ${path}`);
  return res.json();
}

async function paged(path) {
  const out = [];
  for (let page = 1; page <= 10; page++) {
    const sep = path.includes('?') ? '&' : '?';
    const items = await api(`${path}${sep}per_page=100&page=${page}`);
    out.push(...items);
    if (items.length < 100) break;
  }
  return out;
}

const rawIssues = (await paged(`/repos/${REPO}/issues?state=all`)).filter((i) => !i.pull_request);
const registryFile = await api(`/repos/${REPO}/contents/registry/projects.json`);
const registry = JSON.parse(Buffer.from(registryFile.content, 'base64').toString('utf8'));

const issues = [];
for (const iss of rawIssues) {
  const comments = (await paged(`/repos/${REPO}/issues/${iss.number}/comments`)).map((c) => ({
    author: c.user?.login || '',
    at: c.created_at || null,
    text: c.body || '',
  }));
  issues.push({
    number: iss.number,
    title: iss.title || '',
    state: iss.state || '',
    updatedAt: iss.updated_at || null,
    body: iss.body || '',
    comments,
  });
}

const council = redactDeep(
  shapeCouncil({
    registry,
    issues,
    sourceRepo: REPO,
    generatedAt: new Date().toISOString(),
  })
);

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(council, null, 1) + '\n', 'utf8');
console.log(`تم تحديث ${OUT}: ${council.projects.length} مشاريع، ` +
  `${council.projects.reduce((n, p) => n + p.topics.length, 0)} مشروعًا فرعيًا.`);
