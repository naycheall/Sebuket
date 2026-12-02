/* =========================================================
   SEBUKET – Uji kesesuaian prerender (SPA asli vs HTML statis)
   ---------------------------------------------------------
   Jalankan:  node scripts/prerender.mjs
   Opsi:      --out=folder   simpan hasil render asli (HTML mentah) ke folder itu

   Yang dilakukan:
   1. Merender halaman memakai fungsi ASLI di script.js (lewat dom-shim.mjs)
      – beranda, katalog, kategori, detail produk, FAQ.
   2. Membandingkan dengan HTML statis hasil tools/build-seo.mjs
      (index.html, katalog/, produk/<id>/, ...).
   3. Melaporkan bila ada tautan internal atau nama/harga produk yang
      tampil di aplikasi tetapi TIDAK ada di HTML statis (crawler tanpa
      JavaScript akan melewatkannya), atau tautan yang menuju halaman
      yang filenya tidak ada.

   File proyek TIDAK diubah. Kode keluar 1 bila ada masalah.
   Catatan: tools/build-seo.mjs tetap menjadi perintah build Netlify.
   ========================================================= */
import fs from 'node:fs';
import path from 'node:path';
import { loadSite, ROOT } from './dom-shim.mjs';

const outArg = process.argv.find(a => a.startsWith('--out='));
const OUT = outArg ? path.resolve(outArg.slice(6)) : null;
const S = loadSite();
const { PRODUCTS, CATEGORIES } = S;

const fileFor = url => url === '/' ? 'index.html' : url.replace(/^\//, '').replace(/\/$/, '') + '/index.html';
const readStatic = url => { const p = path.join(ROOT, fileFor(url)); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; };
const hrefs = html => [...html.matchAll(/href="(\/[^"#?]*)"/g)].map(m => m[1]);
const text = html => html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const stripTags = s => String(s).replace(/<[^>]+>/g, '').trim();

const pages = [
  ['/', () => S.pageHome()],
  ['/katalog/', () => S.pageCatalog()],
  ...CATEGORIES.map(c => [`/katalog/${c.id}/`, () => S.pageCategory(c.id)]),
  ...PRODUCTS.map(p => [`/produk/${p.id}/`, () => S.pageDetail(p.id)]),
  ['/faq/', () => S.pageFaq()]
];

let problems = 0, warns = 0;
const bad = (m) => { problems++; console.log('  ✗', m); };
const warn = (m) => { warns++; console.log('  ! ', m); };

for (const [url, render] of pages) {
  let live;
  try { live = render(); } catch (e) { console.log(`${url}\n`); bad('gagal dirender: ' + e.message); continue; }
  if (OUT) { const f = path.join(OUT, fileFor(url)); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, live); }
  const stat = readStatic(url);
  console.log(`${url}  (render asli ${live.length} karakter)`);
  if (!stat) { bad(`file statis ${fileFor(url)} tidak ada – jalankan: node tools/build-seo.mjs`); continue; }
  const statText = text(stat), statLinks = new Set(hrefs(stat));
  // 1) tautan internal di render asli harus ada di HTML statis
  const miss = [...new Set(hrefs(live))].filter(h => /^\/(katalog|produk|faq)/.test(h) && !statLinks.has(h));
  if (miss.length) bad(`tautan ada di aplikasi tapi tidak di HTML statis: ${miss.join(', ')}`);
  // 2) nama produk yang tampil di render asli harus tampil di HTML statis
  const names = [...live.matchAll(/<h3>([^<]+)<\/h3>/g)].map(m => stripTags(m[1]).replace(/&amp;/g, '&'));
  const lost = names.filter(n => !statText.includes(n));
  if (lost.length) bad(`nama produk hilang di HTML statis: ${lost.join(', ')}`);
  // 3) halaman detail: harga & nama harus ada di statis
  if (url.startsWith('/produk/')) {
    const p = PRODUCTS.find(x => url === `/produk/${x.id}/`);
    if (!statText.includes(p.name)) bad('nama produk tidak ada di HTML statis');
    const idr = S.rp(Math.min(...p.sizes.map(z => z.price)));
    if (!statText.replace(/\s/g, '').includes(idr.replace(/\s/g, ''))) bad(`harga terendah ${idr} tidak ada di HTML statis`);
  }
  // 4) setiap tautan internal harus menuju file yang ada
  for (const h of new Set(hrefs(stat))) {
    if (/\.\w+$/.test(h)) { if (!fs.existsSync(path.join(ROOT, h.slice(1)))) warn(`file ${h} tidak ada`); continue; }
    if (!fs.existsSync(path.join(ROOT, fileFor(h)))) warn(`tautan ${h} tidak punya file statis`);
  }
  // 5) satu <h1>
  const h1 = (stat.match(/<h1[\s>]/g) || []).length;
  if (h1 !== 1) bad(`HTML statis punya ${h1} elemen <h1> (seharusnya 1)`);
}
console.log(`\n${problems ? '✗' : '✓'} ${pages.length} halaman diperiksa – ${problems} masalah, ${warns} peringatan${OUT ? ` – render asli disimpan di ${OUT}` : ''}`);
process.exit(problems ? 1 : 0);
