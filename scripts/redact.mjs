// إخفاء البيانات الشخصية قبل النشر على مستودع عام.
// أي نص بيعدي من هنا قبل ما يتكتب في data/council.json.

const RULES = [
  // أرقام موبايل مصرية (010/011/012/015) بأي شكل: 01012345678 أو +201012345678 أو بمسافات
  [/(?<![\d])(?:\+|00)?(?:20)?[\s-]?0?1[0125][\s-]?\d{4}[\s-]?\d{4}(?![\d])/g, '[رقم هاتف محذوف]'],
  // الرقم القومي (14 رقم)
  [/(?<![\d])\d{14}(?![\d])/g, '[رقم قومي محذوف]'],
  // بريد إلكتروني
  [/[\w.+-]+@[\w-]+\.[A-Za-z]{2,}/g, '[بريد محذوف]'],
];

// أسماء أو كلمات ممنوع تظهر، تتضاف هنا لو ظهرت في مراجعة المحتوى.
const BLOCKLIST = [];

export function redact(text) {
  if (typeof text !== 'string' || !text) return text;
  let out = text;
  for (const [re, rep] of RULES) out = out.replace(re, rep);
  for (const word of BLOCKLIST) out = out.split(word).join('[محذوف]');
  return out;
}

export function redactDeep(value) {
  if (typeof value === 'string') return redact(value);
  if (Array.isArray(value)) return value.map(redactDeep);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = redactDeep(v);
    return out;
  }
  return value;
}
