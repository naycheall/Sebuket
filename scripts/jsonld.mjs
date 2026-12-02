/* =========================================================
   SEBUKET – Validator JSON-LD (data terstruktur)
   ---------------------------------------------------------
   Jalankan:  node scripts/jsonld.mjs
   Memeriksa semua halaman HTML statis (index.html, katalog/, produk/, faq/, 404.html, ...):
   - JSON-LD bisa di-parse, punya @context schema.org
   - @id unik; setiap referensi {"@id": ...} menunjuk ke entitas yang ada
   - Florist/LocalBusiness: name, url, address, telephone, openingHours, areaServed
   - Product: name, image, offers (price, priceCurrency, availability)
   - BreadcrumbList: posisi berurutan, item terakhir = URL halaman
   - FAQPage: tiap pertanyaan punya jawaban
   - Review wajib punya reviewRating (aturan Google)
   - URL absolut, domain sesuai CONFIG.site, berakhiran "/"
   - canonical = url WebPage; halaman noindex tidak berisi data terstruktur
   Kode keluar 1 bila ada error (peringatan tidak menggagalkan).
   ========================================================= */
import fs from 'node:fs';
import path from 'node:path';
import { loadSite, ROOT } from './dom-shim.mjs';

const { CONFIG } = loadSite();
const SITE = CONFIG.site.replace(/\/$/, '');
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (['node_modules', '.git', 'scripts', 'tools', 'video', 'img', 'images'].includes(e.name)) continue;
    const p = path.join(d, e.name);
    e.isDirectory() ? walk(p) : e.name.endsWith('.html') && files.push(p);
  }
})(ROOT);

let errors = 0, warns = 0;
const asArr = v => v == null ? [] : Array.isArray(v) ? v : [v];
const has = t => (n) => asArr(n['@type']).includes(t);
const isAbs = u => typeof u === 'string' && u.startsWith(SITE);

for (const f of files.sort()) {
  const rel = path.relative(ROOT, f).replace(/\\/g, '/');
  const html = fs.readFileSync(f, 'utf8');
  const out = [];
  const E = m => { errors++; out.push('  ✗ ' + m); }, W = m => { warns++; out.push('  ! ' + m); };
  const robots = (html.match(/<meta name="robots" content="([^"]*)"/) || [])[1] || '';
  const canon = (html.match(/<link rel="canonical" href="([^"]*)"/) || [])[1];
  const blocks = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const noindex = /noindex/.test(robots);
  let nodes = [];
  for (const b of blocks) {
    let j; try { j = JSON.parse(b); } catch (e) { E('JSON-LD tidak valid: ' + e.message); continue; }
    if (!Object.keys(j).length) continue;   // placeholder {} di halaman noindex
    if (!/schema\.org/.test(j['@context'] || '')) E('@context schema.org tidak ada');
    nodes.push(...(j['@graph'] || [j]));
  }
  nodes = nodes.filter(n => n && typeof n === 'object' && Object.keys(n).length);
  if (noindex) { if (nodes.length) E('halaman noindex tidak perlu data terstruktur'); }
  else {
    if (!canon) E('canonical tidak ada'); else { if (!canon.startsWith(SITE) || !canon.endsWith('/')) E('canonical harus absolut & berakhiran "/": ' + canon); }
    if (!nodes.length) E('tidak ada JSON-LD');
  }
  const ids = new Map();
  for (const n of nodes) if (n['@id']) { if (ids.has(n['@id'])) E('@id ganda: ' + n['@id']); ids.set(n['@id'], n); }
  (function refs(o) {
    if (Array.isArray(o)) return o.forEach(refs);
    if (o && typeof o === 'object') {
      const k = Object.keys(o);
      if (k.length === 1 && k[0] === '@id' && !ids.has(o['@id']) && o['@id'].startsWith(SITE)) E('referensi @id tidak ditemukan: ' + o['@id']);
      Object.values(o).forEach(refs);
    }
  })(nodes);
  for (const n of nodes) {
    const types = asArr(n['@type']).join('/');
    if (has('Florist')(n) || has('LocalBusiness')(n)) {
      for (const k of ['name', 'url', 'address', 'telephone', 'openingHoursSpecification', 'areaServed', 'image'])
        if (!n[k] && !(k === 'openingHoursSpecification' && n.openingHours)) E(`${types}: field "${k}" kosong`);
      if (n.address && !(n.address.streetAddress && n.address.addressLocality && n.address.addressRegion)) E('address kurang streetAddress/addressLocality/addressRegion');
      if (n.address && !n.address.postalCode) W('address.postalCode kosong');
      if (!n.geo && !globalThis.__geoWarned) { globalThis.__geoWarned = 1; W('geo (koordinat) belum diisi – isi CONFIG.geo di script.js (peringatan ini berlaku untuk semua halaman)'); }
    }
    if (has('Product')(n)) {
      if (!n.name || !n.image) E(`Product ${n.name || '?'}: name/image kosong`);
      for (const o of asArr(n.offers).flatMap(x => x['@type'] === 'AggregateOffer' ? [x, ...asArr(x.offers)] : [x])) {
        if (o['@type'] === 'AggregateOffer') { if (!(+o.lowPrice > 0)) E(`Product ${n.name}: lowPrice tidak valid`); }
        else { if (!(+o.price > 0)) E(`Product ${n.name}: price tidak valid`); if (!/^https:\/\/schema\.org\/(InStock|OutOfStock|PreOrder|LimitedAvailability)$/.test(o.availability || '')) E(`Product ${n.name}: availability salah`); }
        if (o.priceCurrency !== 'IDR') E(`Product ${n.name}: priceCurrency harus IDR`);
      }
      if (!n.offers) E(`Product ${n.name}: offers tidak ada`);
    }
    if (has('BreadcrumbList')(n)) {
      const it = asArr(n.itemListElement);
      it.forEach((x, i) => { if (x.position !== i + 1) E('Breadcrumb: posisi tidak berurutan'); if (!x.name) E('Breadcrumb: name kosong'); });
      const last = it[it.length - 1];
      const lu = last && (last.item && last.item['@id'] || last.item);
      if (canon && lu && lu !== canon) E(`Breadcrumb terakhir (${lu}) ≠ canonical (${canon})`);
    }
    if (has('FAQPage')(n)) {
      const q = asArr(n.mainEntity);
      if (!q.length) E('FAQPage tanpa pertanyaan');
      q.forEach(x => { if (!x.name || !x.acceptedAnswer || !x.acceptedAnswer.text) E('FAQ: pertanyaan/jawaban kosong'); });
    }
    if (has('Review')(n) && !(n.reviewRating && n.reviewRating.ratingValue)) E('Review tanpa reviewRating');
    if (['WebPage', 'CollectionPage', 'ItemPage', 'FAQPage', 'AboutPage'].some(t => has(t)(n)) && n.url) {
      if (canon && n.url !== canon) E(`WebPage.url (${n.url}) ≠ canonical (${canon})`);
    }
    // semua string URL di dalam node harus absolut di domain situs (kecuali sameAs/eksternal)
    (function urls(o, key) {
      if (Array.isArray(o)) return o.forEach(v => urls(v, key));
      if (o && typeof o === 'object') return Object.entries(o).forEach(([k, v]) => urls(v, k));
      if (['url', '@id'].includes(key) && typeof o === 'string' && o.startsWith('http') && o.startsWith(SITE) && /\/[^/.#]+$/.test(o) && !o.includes('#')) W('URL tanpa "/" di akhir: ' + o);
    })(n);
  }
  console.log(`${errors || warns ? '' : ''}${out.some(l => l.startsWith('  ✗')) ? '✗' : '✓'} ${rel}  (${nodes.length} entitas${noindex ? ', noindex' : ''})`);
  out.forEach(l => console.log(l));
}
console.log(`\n${errors ? '✗' : '✓'} ${files.length} file HTML – ${errors} error, ${warns} peringatan`);
process.exit(errors ? 1 : 0);
