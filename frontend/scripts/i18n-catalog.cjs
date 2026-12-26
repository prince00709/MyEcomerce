const fs = require('fs');
const path = require('path');
const os = require('os');
const { extractAll, root, slug } = require('./i18n-extract.cjs');

const repo = path.resolve(root, '..');
const read = (p, fallback) => fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')) : fallback;
const frontDir = path.join(root, 'src/i18n');
const backDir = path.join(repo, 'resources/lang/trilingual');

function placeholders(value) {
  const out = new Set();
  const s = String(value || '');
  for (const m of s.matchAll(/\{\{?\s*([A-Za-z0-9_]+)\s*(?:,\s*plural\s*,|\}\}?)/g)) out.add(m[1]);
  return [...out].sort();
}
function samePlaceholders(a, b) {
  return JSON.stringify(placeholders(a)) === JSON.stringify(placeholders(b));
}
function sectionFor(file) {
  if (file.includes('/(admin)/') || file.includes('/components/admin/') || file.includes('/config/admin')) return 'admin';
  if (file.includes('/(auth)/')) return 'auth';
  if (file.includes('/(customer)/') || file.includes('/components/customer/')) return 'customer';
  if (file.includes('/(seller)/') || file.includes('/components/seller/')) return 'seller';
  if (file.includes('/(storefront)/') || file.includes('/components/storefront/')) return 'storefront';
  return 'general';
}

const corrections = {
  bd: {
    'Home': 'হোম',
    'Orders': 'অর্ডারসমূহ',
    'Order': 'অর্ডার',
    'My Orders': 'আমার অর্ডার',
    'My orders': 'আমার অর্ডার',
    'Actions': 'কার্যক্রম',
    'Back': 'ফিরে যান',
    'Apply': 'প্রয়োগ করুন',
    'Role': 'ভূমিকা',
    'Type': 'ধরন',
    'Close': 'বন্ধ করুন',
    'Pending': 'অপেক্ষমাণ',
    'Select language': 'ভাষা নির্বাচন করুন',
    'Could not change language. Please try again.': 'ভাষা পরিবর্তন করা যায়নি। আবার চেষ্টা করুন।',
    'Language switched to {language}': 'ভাষা পরিবর্তন করে {language} করা হয়েছে',
    'Languages': 'ভাষাসমূহ',
    'UI Translations': 'ইন্টারফেসের অনুবাদ',
    'Content Translations': 'কনটেন্টের অনুবাদ',
    'Wishlist': 'পছন্দের তালিকা',
    'Delivered': 'ডেলিভারি সম্পন্ন',
    'Refund': 'রিফান্ড',
    'Checkout': 'চেকআউট',
    'OK': 'ঠিক আছে',
    'Saved.': 'সংরক্ষণ করা হয়েছে।',
    'Something went wrong': 'কিছু একটা সমস্যা হয়েছে',
    'The request failed. Please try again.': 'অনুরোধটি ব্যর্থ হয়েছে। আবার চেষ্টা করুন।',
    'Are you sure?': 'আপনি কি নিশ্চিত?',
    'Confirm': 'নিশ্চিত করুন',
    'Cancel': 'বাতিল করুন',
    'Please check the highlighted fields.': 'চিহ্নিত ঘরগুলো পরীক্ষা করুন।',
    'Network error. Please verify your connection and try again.': 'নেটওয়ার্ক ত্রুটি। আপনার সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।',
    'Your session has expired. Please sign in again.': 'আপনার সেশনের মেয়াদ শেষ হয়েছে। আবার সাইন ইন করুন।',
    'You do not have permission for this action.': 'এই কাজটি করার অনুমতি আপনার নেই।',
    'Validation error.': 'তথ্য যাচাইয়ে ত্রুটি হয়েছে।',
    'Too many requests. Please wait a moment and try again.': 'অনেক বেশি অনুরোধ করা হয়েছে। কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।',
    'Server error occurred. Please try again shortly.': 'সার্ভারে ত্রুটি হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
    'Something went wrong.': 'কিছু একটা সমস্যা হয়েছে।'
  },
  sa: {
    'Home': 'الرئيسية',
    'Actions': 'الإجراءات',
    'Active': 'نشط',
    'Role': 'الدور',
    'Select language': 'اختر اللغة',
    'Could not change language. Please try again.': 'تعذر تغيير اللغة. يرجى المحاولة مرة أخرى.',
    'Language switched to {language}': 'تم تغيير اللغة إلى {language}',
    'UI Translations': 'ترجمات الواجهة',
    'Content Translations': 'ترجمات المحتوى',
    'OK': 'موافق',
    'Saved.': 'تم الحفظ.',
    'Something went wrong': 'حدث خطأ ما',
    'The request failed. Please try again.': 'فشل الطلب. يرجى المحاولة مرة أخرى.',
    'Are you sure?': 'هل أنت متأكد؟',
    'Confirm': 'تأكيد',
    'Cancel': 'إلغاء',
    'Please check the highlighted fields.': 'يرجى التحقق من الحقول المحددة.',
    'Network error. Please verify your connection and try again.': 'خطأ في الشبكة. يرجى التحقق من اتصالك والمحاولة مرة أخرى.',
    'Your session has expired. Please sign in again.': 'انتهت صلاحية جلستك. يرجى تسجيل الدخول مرة أخرى.',
    'You do not have permission for this action.': 'ليست لديك صلاحية لتنفيذ هذا الإجراء.',
    'Validation error.': 'خطأ في التحقق من البيانات.',
    'Too many requests. Please wait a moment and try again.': 'طلبات كثيرة جدًا. يرجى الانتظار قليلًا والمحاولة مرة أخرى.',
    'Server error occurred. Please try again shortly.': 'حدث خطأ في الخادم. يرجى المحاولة مرة أخرى بعد قليل.',
    'Something went wrong.': 'حدث خطأ ما.'
  }
};

async function request(texts, lang) {
  const body = new URLSearchParams();
  texts.forEach(t => body.append('q', t));
  const res = await fetch(`https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=${lang === 'bd' ? 'bn' : 'ar'}`, {
    method: 'POST', body, signal: AbortSignal.timeout(30000)
  });
  if (!res.ok) throw new Error('Translation service returned ' + res.status);
  const data = await res.json();
  if (!Array.isArray(data) || data.length !== texts.length) throw new Error('Unexpected translation response');
  return data.map(x => Array.isArray(x) ? x.join('') : String(x));
}

async function main() {
  const cachePath = path.join(os.tmpdir(), 'i18n-cache.json');
  const cache = read(cachePath, { bd: {}, sa: {} });
  const existing = read(path.join(os.tmpdir(), 'i18n-existing.json'), {});
  const catalogs = {
    en: read(path.join(frontDir, 'en.json'), {}),
    bd: read(path.join(frontDir, 'bd.json'), {}),
    sa: read(path.join(frontDir, 'sa.json'), {})
  };
  const sections = read(path.join(backDir, 'sections.json'), {});
  const sources = {};

  function add(key, section, ar = '', bd = '') {
    if (typeof key !== 'string' || !key.trim()) return;
    key = key.trim();
    if (!sources[key]) sources[key] = { ar: '', bd: '', sections: new Set() };
    if (ar && !sources[key].ar) sources[key].ar = ar.trim();
    if (bd && !sources[key].bd) sources[key].bd = bd.trim();
    sources[key].sections.add(section);
  }

  for (const key of Object.keys(catalogs.en)) add(key, sections[key] || 'general');
  for (const f of extractAll()) {
    for (const it of f.items) add(it.text, sectionFor(f.rel), it.ar || '');
  }
  for (const key of Object.keys(corrections.bd)) add(key, 'general');

  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith('--')) continue;
    const extra = read(path.resolve(arg), {});
    if (Array.isArray(extra)) {
      for (const item of extra) {
        if (typeof item === 'string') add(item, 'backend');
        else add(item.en, item.section || 'backend', item.ar || '', item.bd || '');
      }
    } else {
      for (const [key, item] of Object.entries(extra)) {
        if (typeof item === 'string') add(key, 'backend', item);
        else add(item.en || key, item.section || 'backend', item.ar || '', item.bd || '');
      }
    }
  }

  const seed = existing.seed || {};
  for (const [key, ar] of Object.entries(seed)) {
    if (/[A-Za-z]/.test(key) && /\s|^[A-Z]/.test(key)) add(key, 'general', ar);
  }

  const missing = { bd: [], sa: [] };
  for (const [key, source] of Object.entries(sources)) {
    catalogs.en[key] = key;
    const secs = [...source.sections];
    sections[key] = secs.length === 1 ? secs[0] : (secs.includes('general') ? 'general' : secs[0]);
    for (const lang of ['bd', 'sa']) {
      let value = catalogs[lang][key];
      if (!value) {
        value = source[lang === 'bd' ? 'bd' : 'ar'] || cache[lang]?.[key] || '';
      }
      if (corrections[lang][key]) value = corrections[lang][key];
      if (lang === 'bd' && value && /\borders?\b/i.test(key) && !/\b(sort|sorting|display order|order level)\b/i.test(key)) {
        value = value.replace(/আদেশসমূহ|আদেশগুলি|আদেশগুলো|আদেশগুলোর|আদেশের|আদেশ/g, m => {
          if (m === 'আদেশের') return 'অর্ডারের';
          if (m === 'আদেশ') return 'অর্ডার';
          return 'অর্ডারগুলো';
        });
      }
      if (lang === 'bd' && value) value = value.replace(/৷/g, '।');
      catalogs[lang][key] = value;
      if (!value || !samePlaceholders(key, value)) missing[lang].push(key);
    }
  }

  if (process.argv.includes('--translate')) {
    for (const lang of ['bd', 'sa']) {
      const list = missing[lang];
      for (let i = 0; i < list.length; i += 30) {
        const batch = list.slice(i, i + 30);
        const protectedTexts = batch.map(key => {
          let index = 0;
          const names = [];
          const protectedText = key.replace(/\{\{?\s*([A-Za-z0-9_]+)\s*\}?\}/g, m => {
            names.push(m);
            return `ZXQ${index++}QXZ`;
          });
          return { protectedText, names };
        });
        try {
          const translated = await request(protectedTexts.map(p => p.protectedText), lang);
          batch.forEach((key, j) => {
            let value = translated[j];
            protectedTexts[j].names.forEach((name, index) => {
              value = value.replace(new RegExp(`ZXQ\\s*${index}\\s*QXZ`, 'gi'), name);
            });
            if (samePlaceholders(key, value)) catalogs[lang][key] = value;
          });
        } catch (err) {
          console.error(err.message);
          break;
        }
      }
      console.log(lang, 'requested', list.length);
    }
  }

  fs.mkdirSync(frontDir, { recursive: true });
  fs.mkdirSync(backDir, { recursive: true });
  for (const lang of ['en', 'bd', 'sa']) {
    const sorted = {};
    for (const key of Object.keys(catalogs.en).sort((a, b) => a.localeCompare(b, 'en'))) {
      sorted[key] = catalogs[lang][key] || '';
    }
    const json = JSON.stringify(sorted, null, 2) + '\n';
    fs.writeFileSync(path.join(frontDir, lang + '.json'), json);
    fs.writeFileSync(path.join(backDir, lang + '.json'), json);
  }
  const sortedSections = {};
  for (const key of Object.keys(catalogs.en).sort((a, b) => a.localeCompare(b, 'en'))) sortedSections[key] = sections[key];
  fs.writeFileSync(path.join(backDir, 'sections.json'), JSON.stringify(sortedSections, null, 2) + '\n');

  const remaining = {};
  for (const lang of ['bd', 'sa']) {
    remaining[lang] = Object.keys(catalogs.en).filter(k => !catalogs[lang][k] || !samePlaceholders(k, catalogs[lang][k])).length;
  }
  console.log(JSON.stringify({ entries: Object.keys(catalogs.en).length, remaining }));
}

module.exports = { placeholders, samePlaceholders, sectionFor };
if (require.main === module) main().catch(err => { console.error(err); process.exit(1); });
void slug;
void os;
