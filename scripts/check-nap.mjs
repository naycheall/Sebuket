/* =========================================================
   SEBUKET – Cek konsistensi NAP (Name, Address, Phone) + jam buka
   ---------------------------------------------------------
   Jalankan:  node scripts/check-nap.mjs
   NAP yang tidak konsisten membingungkan Google & mesin AI. Skrip ini
   membandingkan data di CONFIG (script.js) dengan:
   - JSON-LD di semua halaman statis (nama, alamat, telepon, jam, kode pos)
   - footer HTML statis (alamat, jam, nomor WhatsApp)
   - llms.txt dan llms-full.txt
   - meta/teks halaman yang menyebut nomor WhatsApp (tautan wa.me)
   Juga memeriksa: sisa placeholder "[...]", CONFIG.hours vs opens/closes,
   format nomor WA, dan sebaran nomor telepon lain yang tidak dikenal.
   Kode keluar 1 bila ada ketidakcocokan.
   ========================================================= */
import fs from 'node:fs';
import path from 'node:path';
import { loadSite, ROOT } from './dom-shim.mjs';

const { CONFIG: C } = loadSite();
let errors = 0, warns = 0;
const E = m => { errors++; console.log('  ✗', m); }, W = m => { warns++; console.log('  !', m); };
const ok = m => console.log('  ✓', m);

/* --- 1) Cek CONFIG itu sendiri --- */
console.log('CONFIG');
if (!/^62\d{8,13}$/.test(C.wa)) E(`CONFIG.wa "${C.wa}" harus format 62812xxxxxxx (tanpa +, spasi, atau 0 di depan)`); else ok(`WhatsApp ${C.wa}`);
const hm = /^(\d{2})[.:](\d{2})\s*-\s*(\d{2})[.:](\d{2})/.exec(C.hours || '');
if (!hm) W(`CONFIG.hours "${C.hours}" tidak bisa dibaca untuk dibandingkan dengan opens/closes`);
else if (`${hm[1]}:${hm[2]}` !== C.opens || `${hm[3]}:${hm[4]}` !== C.closes) E(`CONFIG.hours (${C.hours}) ≠ opens/closes (${C.opens}–${C.closes})`);
else ok(`jam ${C.hours} = ${C.opens}–${C.closes}`);
if (!C.postalCode) W('CONFIG.postalCode kosong'); else ok(`kode pos ${C.postalCode}`);
if (!C.address.includes(C.locality)) W(`alamat tidak menyebut kecamatan "${C.locality}"`);
if (!C.geo) W('CONFIG.geo belum diisi (koordinat Google Maps)');
for (const [k, v] of Object.entries(C)) if (typeof v === 'string' && /\[[^\]]+\]|lorem|TODO|xxx/i.test(v)) E(`CONFIG.${k} masih berisi placeholder: ${v}`);

/* --- 2) Kumpulkan sumber --- */
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (['node_modules', '.git', 'scripts', 'tools', 'video', 'foto', 'img', 'images'].includes(e.name)) continue;
    const p = path.join(d, e.name);
    e.isDirectory() ? walk(p) : /\.(html|txt)$/.test(e.name) && files.push(p);
  }
})(ROOT);

const waRe = /(?:wa\.me\/|\+)(62\d{8,13})/g;
const digitsOf = s => s.replace(/\D/g, '');
const phoneOf = j => digitsOf(String(j || ''));
const addrBits = [C.address.split(',')[0].trim(), C.locality, C.city, C.region].filter(Boolean);

for (const f of files.sort()) {
  const rel = path.relative(ROOT, f).replace(/\\/g, '/');
  const s = fs.readFileSync(f, 'utf8');
  const isHtml = f.endsWith('.html');
  const isGeo = /^(index\.html|katalog\/index\.html|faq\/index\.html|llms(-full)?\.txt)$/.test(rel);
  const before = errors + warns;
  const out = [];
  const e = m => out.push(['E', m]), w = m => out.push(['W', m]);

  // nomor WA/telepon di teks
  for (const m of s.matchAll(waRe)) if (m[1] !== C.wa) e(`nomor ${m[1]} ≠ CONFIG.wa (${C.wa})`);
  if (/\[[A-Za-z][^\]\n]{2,40}\]\((?!http)/.test(s)) w('tautan markdown tanpa http');
  if (!isHtml && /\[(isi|nama|alamat|nomor|telepon|kota)[^\]]*\](?!\()/i.test(s)) e('placeholder [..] tersisa');

  if (isHtml) {
    // JSON-LD
    for (const b of s.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
      let j; try { j = JSON.parse(b[1]); } catch { continue; }
      for (const n of (j['@graph'] || [j])) {
        const types = [].concat(n['@type'] || []);
        if (!types.some(t => t === 'Florist' || t === 'LocalBusiness')) continue;
        if (n.name !== C.name) e(`JSON-LD name "${n.name}" ≠ "${C.name}"`);
        if (phoneOf(n.telephone) !== C.wa) e(`JSON-LD telephone "${n.telephone}" ≠ +${C.wa}`);
        const a = n.address || {};
        if (!String(a.streetAddress || '').includes(C.address.split(',')[0].trim())) e(`JSON-LD streetAddress "${a.streetAddress}" ≠ CONFIG.address`);
        if (a.postalCode && a.postalCode !== C.postalCode) e(`JSON-LD postalCode ${a.postalCode} ≠ ${C.postalCode}`);
        const h = (n.openingHoursSpecification || [])[0];
        if (h && (h.opens !== C.opens || h.closes !== C.closes)) e(`JSON-LD jam ${h.opens}–${h.closes} ≠ ${C.opens}–${C.closes}`);
      }
    }
    // footer statis (hanya halaman yang punya footer NAP)
    if (s.includes('class="seo-nap"')) {
      const foot = s.slice(s.indexOf('class="seo-nap"'), s.indexOf('</footer>', s.indexOf('class="seo-nap"')));
      if (!foot.includes(C.hours)) e(`footer: jam "${C.hours}" tidak ada`);
      if (!foot.includes(C.wa)) e(`footer: nomor ${C.wa} tidak ada`);
      if (!foot.includes(C.address.split(',')[0].trim())) e('footer: alamat tidak ada');
    }
  }
  if (isGeo && !isHtml) {
    if (!s.includes(C.hours)) e(`jam "${C.hours}" tidak disebut`);
    if (!s.includes(C.wa)) e(`nomor ${C.wa} tidak disebut`);
    if (!s.includes(C.address.split(',')[0].trim())) e('alamat tidak disebut');
    for (const b of [C.city, C.region]) if (!s.includes(b)) w(`"${b}" tidak disebut`);
  }
  // teks jam lain yang berbeda (mis. "09.00 - 18.00 WIB")
  for (const m of s.matchAll(/\b(\d{2})[.:](\d{2})\s*(?:-|–|sampai|s\.d\.)\s*(\d{2})[.:](\d{2})\s*WIB/g))
    if (m[0].replace(/\s+/g, '') !== C.hours.replace(/\s+/g, '') && !isHtmlJson(s, m.index)) e(`jam berbeda: "${m[0]}"`);

  if (out.length) {
    console.log(rel);
    for (const [t, m] of out) t === 'E' ? E(m) : W(m);
  }
}
function isHtmlJson() { return false; }

console.log(`\n${errors ? '✗' : '✓'} ${files.length} file diperiksa – ${errors} error, ${warns} peringatan`);
console.log(`NAP acuan: ${C.name} | ${C.address}, ${C.region} ${C.postalCode} | +${C.wa} | ${C.hours}`);
process.exit(errors ? 1 : 0);
