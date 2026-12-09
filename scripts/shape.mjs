// يحوّل إيشوز مستودع Mproj + سجل التصنيف (registry/projects.json) لملف بيانات واحد
// بشكل data/council.json اللي build.mjs بيقراه.
//
// المستخدم في مكانين: fetch.mjs (من GitHub API) و سكربت التحديث المحلي.

export const STATUS_LABELS = {
  active: 'شغال',
  done: 'خلص',
  paused: 'متوقف',
  blocked: 'محظور',
  cancelled: 'ملغي',
};

const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();

export function shapeCouncil({ registry, issues, sourceRepo, generatedAt }) {
  const byNumber = new Map(issues.map((i) => [i.number, i]));
  const byTitle = new Map(issues.map((i) => [norm(i.title), i]));

  const projects = registry.map((entry) => {
    const parent = byNumber.get(entry.issue_number) || byTitle.get(norm(entry.name_ar)) || null;

    const topics = (entry.subprojects || []).map((sub) => {
      const issue = byTitle.get(norm(sub.name)) || null;
      return {
        name: norm(sub.name),
        status: sub.status || 'unknown',
        statusLabel: STATUS_LABELS[sub.status] || 'غير معروف',
        issue: issue ? issue.number : null,
        updatedAt: issue ? issue.updatedAt || null : null,
        body: issue ? issue.body || '' : '',
        comments: issue ? issue.comments || [] : [],
      };
    });

    return {
      key: entry.id,
      issue: parent ? parent.number : entry.issue_number || null,
      name: norm(entry.name_ar),
      nameEn: norm(entry.name_en),
      purpose: norm(entry.purpose),
      updatedAt: parent ? parent.updatedAt || null : null,
      body: parent ? parent.body || '' : '',
      comments: parent ? parent.comments || [] : [],
      topics,
    };
  });

  return {
    generatedAt: generatedAt || new Date().toISOString(),
    sourceRepo: sourceRepo || 'zagendypharma/Mproj',
    projects,
  };
}

export function countByStatus(topics) {
  const counts = {};
  for (const t of topics) counts[t.status] = (counts[t.status] || 0) + 1;
  return counts;
}
