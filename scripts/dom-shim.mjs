/* =========================================================
   SEBUKET – DOM palsu (shim) untuk menjalankan script.js di Node.js
   ---------------------------------------------------------
   script.js ditulis untuk browser. File ini menyediakan "browser
   pura-pura" (document, localStorage, dll.) secukupnya supaya fungsi
   halaman (pageHome, pageCatalog, pageDetail, ...) bisa dipanggil di
   Node dan menghasilkan HTML yang SAMA dengan yang dirender browser.
   Dipakai oleh scripts/prerender.mjs, jsonld.mjs, dan check-nap.mjs.

   Hanya bagian script.js SEBELUM "5) ROUTER" yang dijalankan, jadi
   tidak ada intro, router, atau event listener yang aktif.
   ========================================================= */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROUTER_MARK = '/* ---------- 5) ROUTER';

/* Penyimpanan palsu (pengganti localStorage / sessionStorage) */
function memoryStorage(seed = {}) {
  const m = new Map(Object.entries(seed));
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: k => void m.delete(k),
    clear: () => m.clear(),
    key: i => [...m.keys()][i] ?? null,
    get length() { return m.size; }
  };
}

/* Elemen palsu: menerima semua pemanggilan tanpa error */
function fakeElement() {
  const el = {
    style: {}, dataset: {}, children: [], childNodes: [], innerHTML: '', textContent: '', value: '', hidden: false,
    classList: { add() { }, remove() { }, toggle() { }, contains: () => false },
    setAttribute() { }, getAttribute: () => null, removeAttribute() { }, hasAttribute: () => false,
    appendChild(c) { return c; }, append() { }, prepend() { }, insertAdjacentHTML() { }, remove() { },
    addEventListener() { }, removeEventListener() { }, focus() { }, blur() { }, click() { }, select() { },
    querySelector: () => null, querySelectorAll: () => [], closest: () => null,
    getBoundingClientRect: () => ({ top: 0, left: 0, width: 0, height: 0 }),
    getContext: () => null
  };
  return el;
}

/* Buat "browser" palsu. `order` dipakai agar urutan produk di beranda stabil (tidak acak). */
export function createShim({ productIds = [], siteUrl = 'https://example.com' } = {}) {
  const u = new URL(siteUrl);
  const doc = {
    ...fakeElement(), hidden: false, title: '', readyState: 'complete', fonts: undefined, cookie: '',
    body: fakeElement(), head: fakeElement(), documentElement: fakeElement(),
    getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
    createElement: () => fakeElement(), createRange: () => ({ selectNodeContents() { }, collapse() { } }),
    execCommand: () => false
  };
  const session = memoryStorage(productIds.length ? { sebuket_order: JSON.stringify(productIds) } : {});
  const ctx = {
    document: doc,
    localStorage: memoryStorage(), sessionStorage: session,
    location: { href: u.href, origin: u.origin, pathname: '/', search: '', hash: '', replace() { }, assign() { } },
    history: { pushState() { }, replaceState() { }, back() { } },
    navigator: { userAgent: 'sebuket-prerender', clipboard: {}, language: 'id-ID' },
    setTimeout: () => 0, clearTimeout() { }, setInterval: () => 0, clearInterval() { },
    requestAnimationFrame: () => 0, cancelAnimationFrame() { },
    addEventListener() { }, removeEventListener() { }, scrollTo() { }, scrollY: 0,
    matchMedia: () => ({ matches: false, addEventListener() { }, addListener() { } }),
    IntersectionObserver: class { observe() { } unobserve() { } disconnect() { } },
    Image: class { }, FontFace: class { }, Blob: class { }, FileReader: class { },
    confirm: () => false, alert() { }, prompt: () => null,
    URL, URLSearchParams, Intl, Date, Math, JSON, console, encodeURIComponent, decodeURIComponent, Promise
  };
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
  return ctx;
}

/* Muat script.js (sampai sebelum ROUTER) dan kembalikan data + fungsi halaman. */
export function loadSite(root = ROOT) {
  const src = fs.readFileSync(path.join(root, 'script.js'), 'utf8');
  const cut = src.indexOf(ROUTER_MARK);
  if (cut < 0) throw new Error('Penanda "5) ROUTER" tidak ditemukan di script.js');
  const names = ['CONFIG', 'CATEGORIES', 'PRODUCTS', 'FAQ', 'STEPS', 'HOWTO', 'REVIEWS', 'SEO',
    'pageHome', 'pageCatalog', 'pageCategory', 'pageDetail', 'pageFaq', 'pageNotFound', 'esc', 'rp'];
  // pageNotFound ada SETELAH router; definisikan ulang sederhana bila tidak ada di bagian yang dijalankan
  const tail = `;({${names.map(n => `${n}: typeof ${n} === 'undefined' ? undefined : ${n}`).join(', ')}})`;
  // Langkah 1: ambil daftar produk untuk urutan beranda yang stabil
  const probe = vm.runInNewContext(src.slice(0, src.indexOf('/* ---------- 2) FUNGSI BANTU')) + ';({PRODUCTS})', {});
  const ctx = vm.createContext(createShim({ productIds: probe.PRODUCTS.map(p => p.id), siteUrl: 'https://placeholder.invalid' }));
  const out = vm.runInContext(src.slice(0, cut) + tail, ctx, { filename: 'script.js' });
  if (!out.SEO) throw new Error('Objek SEO tidak ditemukan. Pastikan script.js versi Batch 2 atau lebih baru.');
  out.pageNotFound ||= () => '<div class="wrap page"><div class="empty"><h1 class="pg-h">Halaman Tidak Ditemukan</h1><p>Maaf, halaman yang kamu cari tidak tersedia. Yuk, lihat koleksi buket Sebuket.</p><br><a class="btn" href="/katalog/">Lihat Katalog</a> <a class="btn alt" href="/">Ke Beranda</a></div></div>';
  return out;
}

/* Jalankan langsung: node scripts/dom-shim.mjs  -> uji cepat */
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const s = loadSite();
  const home = s.pageHome();
  console.log(`dom-shim OK: ${s.PRODUCTS.length} produk, ${s.CATEGORIES.length} kategori, beranda ${home.length} karakter`);
}
