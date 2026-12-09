// إخفاء البيانات الشخصية والمصادر الداخلية قبل النشر على مستودع عام.
// أي نص بيعدي من هنا قبل ما يتكتب في data/council.json.

const RULES = [
  // أرقام موبايل مصرية (010/011/012/015) بأي شكل: 01012345678 أو +201012345678 أو بمسافات
  [/(?<![\d])(?:\+|00)?(?:20)?[\s-]?0?1[0125][\s-]?\d{4}[\s-]?\d{4}(?![\d])/g, '[رقم هاتف محذوف]'],
  // الرقم القومي (14 رقم)
  [/(?<![\d])\d{14}(?![\d])/g, '[رقم قومي محذوف]'],
  // بريد إلكتروني
  [/[\w.+-]+@[\w-]+\.[A-Za-z]{2,}/g, '[بريد محذوف]'],
];

// مسارات الملفات الداخلية اللي ممنوع تظهر (ذاكرة الوكيل، ملفات الشغل المحلية)
const INTERNAL_PATH = /memory\/|~\//;
// اسم ملف داخلي بصيغة something.md
const MD_NAME = /[\w-]+\.md/;

// أقواس فيها مصدر داخلي بتتشال بالكامل عشان الجملة تفضل مقروءة من غير أي أثر
function stripInternalParens(text) {
  return text.replace(/\(([^()]*)\)/g, (whole, inner) => {
    if (INTERNAL_PATH.test(inner)) return '';
    if (inner.includes('المصدر') && MD_NAME.test(inner)) return '';
    return whole;
  });
}

// أرقام التذاكر والمعرّفات الرقمية الطويلة
function stripLongIds(text) {
  return text
    .replace(/رقم\s+\d{8,}/g, '')
    .replace(/(?<![\d.])\d{8,}(?![\d])/g, '');
}

// تنضيف المسافات والفواصل بعد الحذف
function tidy(text) {
  return text
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([،.:؛!؟])/g, '$1')
    .replace(/[ \t]+$/gm, '');
}

// أسماء أو كلمات ممنوع تظهر، تتضاف هنا لو ظهرت في مراجعة المحتوى.
const BLOCKLIST = [];

export function redact(text) {
  if (typeof text !== 'string' || !text) return text;
  let out = stripInternalParens(text);
  out = out.replace(/(?:memory|~)\/[^\s،)\]]+/g, '');
  for (const [re, rep] of RULES) out = out.replace(re, rep);
  out = stripLongIds(out);
  for (const word of BLOCKLIST) out = out.split(word).join('');
  return tidy(out);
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
