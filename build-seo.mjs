#!/usr/bin/env node
/* =========================================================
   SEBUKET – Generator SEO & GEO (tanpa library tambahan)
   Jalankan dari folder utama proyek setiap kali data toko/produk
   di script.js berubah:

       node tools/build-seo.mjs

   Yang dibuat / diperbarui:
   - index.html, katalog/, katalog/<kategori>/, produk/<id>/, faq/
     => HTML statis berisi judul, meta, canonical, Open Graph, JSON-LD,
        dan konten teks lengkap sehingga Google & crawler AI (GPTBot,
        ClaudeBot, PerplexityBot, dll.) bisa membaca tanpa JavaScript.
   - keranjang/, checkout/, pesanan/, berhasil/, 404.html (noindex)
   - sitemap.xml, robots.txt, llms.txt, llms-full.txt
   Data diambil langsung dari script.js (CONFIG, CATEGORIES, PRODUCTS,
   FAQ, STEPS, SEO) agar tidak ada data ganda.
   ========================================================= */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const write = (f, s) => { const p = path.join(ROOT, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); console.log('  ✓', f); };

/* ---- 1) Ambil data dari script.js (hanya bagian konfigurasi + SEO) ---- */
const src = read('script.js');
const cut = src.indexOf('/* ---------- 2) FUNGSI BANTU');
if (cut < 0) throw new Error('Penanda "2) FUNGSI BANTU" tidak ditemukan di script.js');
const D = vm.runInNewContext(src.slice(0, cut) + ';({CONFIG,CATEGORIES,PRODUCTS,FAQ,STEPS,HOWTO,REVIEWS,SEO,CABANG})', {});
const { CONFIG: C, CATEGORIES, PRODUCTS, FAQ, STEPS, HOWTO, SEO } = D;
const S = SEO.site, idr = SEO.idr, abs = SEO.abs;
const TODAY = new Date().toISOString().slice(0, 10);

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const catOf = id => CATEGORIES.find(c => c.id === id);
const minP = p => Math.min(...p.sizes.map(z => z.price));
const inStock = p => p.sizes.some(z => z.stock > 0);
const allMin = Math.min(...PRODUCTS.map(minP));

/* ---- 2) Template: index.html dengan penanda <!--seo:head--> & <!--seo:body--> ---- */
let TPL = read('index.html');
if (!TPL.includes('<!--seo:head-->') || !TPL.includes('<!--seo:body-->')) throw new Error('Penanda seo:head / seo:body tidak ada di index.html');
TPL = TPL.replace(/(<a id="waFloat" href=")[^"]*(")/, `$1https://wa.me/${C.wa}$2`);

function head(m, extra = '') {
  const json = m.schema.length ? JSON.stringify({ '@context': 'https://schema.org', '@graph': m.schema }).replace(/</g, '\\u003c') : '{}';
  return `<!--seo:head-->
<title>${esc(m.title)}</title>
<meta name="description" content="${esc(m.desc)}">
<meta name="robots" content="${m.robots}">
<link rel="canonical" href="${m.url}">
<link rel="alternate" hreflang="id" href="${m.url}">
<link rel="alternate" hreflang="x-default" href="${m.url}">
<meta property="og:type" content="${m.ogType}">
<meta property="og:title" content="${esc(m.title)}">
<meta property="og:description" content="${esc(m.desc)}">
<meta property="og:url" content="${m.url}">
<meta property="og:image" content="${m.img}">
<meta property="og:image:alt" content="${esc(m.title)}">
<meta name="twitter:title" content="${esc(m.title)}">
<meta name="twitter:description" content="${esc(m.desc)}">
<meta name="twitter:image" content="${m.img}">${extra}
<script type="application/ld+json" id="ld-page">${json}</script>
<!--/seo:head-->`;
}
const footerNAP = () => `<footer class="seo-nap"><div class="in"><div><span class="logo">${esc(C.name)}</span><p>${esc(C.tagline)}</p></div>
<div><address style="font-style:normal"><strong>Alamat</strong><br><a href="${esc(C.maps.split('?')[0])}" rel="noopener">${esc(C.address)}, ${esc(C.region)}</a></address><strong>Jam operasional</strong><br>${esc(C.hours)}</div>
<div><strong>Instagram</strong><br><a href="${esc(C.igUrl.split('?')[0])}" rel="noopener">${esc(C.ig)}</a><br><strong>WhatsApp</strong><br><a href="https://wa.me/${C.wa}" rel="noopener">+${C.wa}</a></div></div></footer>`;
const crumbs = list => `<nav class="crumbs" aria-label="Breadcrumb"><ol>${list.map(([n, h], i) => i === list.length - 1 ? `<li aria-current="page">${esc(n)}</li>` : `<li><a href="${h === '/' ? '/' : h + '/'}">${esc(n)}</a></li>`).join('')}</ol></nav>`;
const card = p => `<a class="card" href="/produk/${p.id}/"><div class="ph"><img loading="lazy" decoding="async" width="400" height="500" src="${p.photos[0]}" alt="Buket ${esc(p.name)} – ${esc(catOf(p.cat).name)} Sebuket"></div><div class="cb"><small>${esc(catOf(p.cat).name)}</small><h3>${esc(p.name)}</h3><p class="pr">Mulai ${idr(minP(p))}${inStock(p) ? '' : ' · Sold Out'}</p></div></a>`;
const body = (inner, nap = true) => `<!--seo:body--><div class="wrap page seo-static">${inner}</div>${nap ? footerNAP() : ''}<!--/seo:body-->`;

function page(file, m, inner, opt = {}) {
  let html = TPL.replace(/<!--seo:head-->[\s\S]*?<!--\/seo:head-->/, head(m, opt.extraHead || ''))
    .replace(/<!--seo:body-->[\s\S]*?<!--\/seo:body-->/, inner);
  write(file, html);
}

/* ---- 3) Konten per halaman ---- */
const aboutText = `<p><strong>${esc(C.name)}</strong> adalah toko buket bunga (florist) di ${esc(C.address)}, ${esc(C.region)}. ${esc(C.name)} merangkai buket bunga segar, buket bunga artificial, buket uang, dan buket snack untuk wisuda, ulang tahun, anniversary, lamaran, dan hadiah.</p>
<p>Harga mulai ${idr(allMin)} dengan ukuran S, M, dan L. Kartu ucapan gratis. Pesanan bisa diambil sendiri di toko (gratis) atau dikirim ke ${esc(C.areaServed.join(' dan '))} dengan ongkir ${idr(C.shipping)}. Jam operasional ${esc(C.hours)}. Pembayaran: transfer bank (BCA, BNI, Mandiri), QRIS, atau tunai saat pengambilan.</p>`;

console.log('Membuat halaman statis…');
// Beranda
page('index.html', SEO.seoFor(''), body(`
<section><h1>${esc(C.name)} – Toko Buket Bunga ${esc(C.city)}</h1><p>${esc(C.tagline)}. Buket cantik untuk setiap cerita: bunga segar, artificial, uang, dan snack.</p></section>
<section><h2>Pilih Kategori</h2><ul>${CATEGORIES.map(c => `<li><a href="/katalog/${c.id}/">${esc(c.seoName || c.name)}</a> – ${esc(c.desc)}</li>`).join('')}</ul></section>
<section><h2>Pilihan Buket</h2><div class="grid">${PRODUCTS.filter(inStock).map(card).join('')}</div></section>
<section><h2>Cara Pemesanan</h2><ol>${STEPS.map(s => `<li>${esc(s)}</li>`).join('')}</ol></section>
<section><h2>Pertanyaan Populer</h2>${FAQ.slice(0, 3).map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}<p><a href="/faq/">Lihat semua FAQ</a></p></section>
<section><h2>Kata Mereka</h2>${D.REVIEWS.map(r => `<figure class="rev"><blockquote><p>${esc(r.teks)}</p></blockquote><figcaption>– ${esc(r.nama)}</figcaption></figure>`).join('')}</section>
<section class="about"><h2>Tentang Sebuket</h2>${aboutText}</section>`));

// Katalog
page('katalog/index.html', SEO.seoFor('katalog', ''), body(`
${crumbs([['Beranda', '/'], ['Katalog', '/katalog']])}
<h1 class="pg-h">Katalog Buket Sebuket</h1><p>${PRODUCTS.length} pilihan buket di ${esc(C.city)}, harga mulai ${idr(allMin)}.</p>
${CATEGORIES.map(c => { const ps = PRODUCTS.filter(p => p.cat === c.id); return `<section><h2><a href="/katalog/${c.id}/">${esc(c.seoName || c.name)}</a></h2><p>${esc(c.desc)} ${ps.length} produk.</p><div class="grid">${ps.map(card).join('')}</div></section>`; }).join('')}`));

// Kategori
for (const c of CATEGORIES) {
  const ps = PRODUCTS.filter(p => p.cat === c.id), pr = ps.flatMap(p => p.sizes.map(z => z.price));
  page(`katalog/${c.id}/index.html`, SEO.seoFor('katalog', c.id), body(`
${crumbs([['Beranda', '/'], ['Katalog', '/katalog'], [c.name, '/katalog/' + c.id]])}
<h1 class="pg-h">${esc(c.seoName || c.name)}</h1><p>${esc(c.desc)} Tersedia ${ps.length} pilihan di ${esc(C.name)} ${esc(C.city)} dengan harga ${idr(Math.min(...pr))} sampai ${idr(Math.max(...pr))}. Kartu ucapan gratis, ambil sendiri atau diantar.</p>
<div class="grid">${ps.map(card).join('')}</div>
<p style="margin-top:1.2rem">Kategori lain: ${CATEGORIES.filter(x => x.id !== c.id).map(x => `<a href="/katalog/${x.id}/">${esc(x.name)}</a>`).join(' · ')}</p>`));
}

// Produk
for (const p of PRODUCTS) {
  const c = catOf(p.cat), m = SEO.seoFor('produk', p.id);
  const related = PRODUCTS.filter(x => x.cat === p.cat && x.id !== p.id);
  const extra = `\n<meta property="product:price:amount" content="${minP(p)}">\n<meta property="product:price:currency" content="IDR">\n<meta property="product:availability" content="${inStock(p) ? 'in stock' : 'out of stock'}">`;
  page(`produk/${p.id}/index.html`, m, body(`
${crumbs([['Beranda', '/'], ['Katalog', '/katalog'], [c.name, '/katalog/' + c.id], [p.name, '/produk/' + p.id]])}
<article class="detail"><div><img class="main-ph" src="${p.photos[0]}" width="800" height="800" alt="Buket ${esc(p.name)} – ${esc(c.name)} Sebuket ${esc(C.city)}"></div>
<div class="info"><h1>Buket ${esc(p.name)}</h1><p class="price">Mulai ${idr(minP(p))}</p><p>${esc(p.desc)}</p>
<table><caption class="muted">Harga & ketersediaan</caption><thead><tr><th>Ukuran</th><th>Harga</th><th>Stok</th></tr></thead><tbody>${p.sizes.map(z => `<tr><td>${z.label}</td><td>${idr(z.price)}</td><td>${z.stock > 0 ? 'Tersedia' : 'Habis'}</td></tr>`).join('')}</tbody></table>
<dl class="kv"><div><dt>Kategori</dt><dd><a href="/katalog/${c.id}/">${esc(c.seoName || c.name)}</a></dd></div><div><dt>Isi buket</dt><dd>${esc(p.flowers)}</dd></div><div><dt>Warna</dt><dd>${esc(p.colors.join(', '))}</dd></div><div><dt>Estimasi pengerjaan</dt><dd>${esc(p.est)}</dd></div><div><dt>Kartu ucapan</dt><dd>Gratis (3 pilihan latar, teks bebas)</dd></div><div><dt>Pengambilan</dt><dd>Ambil sendiri (Rp0) atau pengiriman ${idr(C.shipping)}</dd></div></dl>
<p><a class="btn" href="https://wa.me/${C.wa}?text=${encodeURIComponent('Halo Sebuket, saya ingin memesan buket ' + p.name)}" rel="noopener">Pesan via WhatsApp</a></p></div></article>
${related.length ? `<section><h2>Buket ${esc(c.name)} lainnya</h2><div class="grid">${related.map(card).join('')}</div></section>` : ''}`), { extraHead: extra });
}

// FAQ
page('faq/index.html', SEO.seoFor('faq'), body(`
${crumbs([['Beranda', '/'], ['FAQ', '/faq']])}
<h1 class="pg-h">FAQ – Pertanyaan Umum</h1>${FAQ.map(([q, a]) => `<section class="faq-item open"><h2 class="faq-q">${esc(q)}</h2><div style="padding:0 1rem 1rem"><p>${esc(a)}</p></div></section>`).join('')}`));

// Cara Pesan
page('cara-pesan/index.html', SEO.seoFor('cara-pesan'), body(`
${crumbs([['Beranda', '/'], ['Cara Pesan', '/cara-pesan']])}
<h1 class="pg-h">Cara Pemesanan Buket</h1><ol>${HOWTO.map(([t, d]) => `<li><h2>${esc(t)}</h2><p>${esc(d)}</p></li>`).join('')}</ol><p><a href="/katalog/">Lihat katalog</a></p>`));

// Cabang
page('cabang/index.html', SEO.seoFor('cabang'), body(`
${crumbs([['Beranda', '/'], ['Cabang', '/cabang']])}
<h1 class="pg-h">Cabang ${esc(C.name)}</h1><p>${esc(C.name)} memiliki ${D.CABANG.length} lokasi di ${esc(C.city)} dan sekitarnya.</p>
${D.CABANG.map(c => `<section><h2>${esc(c.nama)}</h2>${c.alamat ? `<address style="font-style:normal">${esc(c.alamat)}</address>` : ''}${c.jam ? `<p>Jam operasional: ${esc(c.jam)}</p>` : ''}${/^https?:/.test(c.maps || '') ? `<p><a href="${esc(c.maps)}" rel="noopener">Buka di Google Maps</a></p>` : ''}</section>`).join('')}`));

// Halaman pribadi (noindex) – agar URL tetap bisa dibuka di hosting statis
for (const pg of ['keranjang', 'checkout', 'pesanan', 'berhasil']) page(`${pg}/index.html`, SEO.seoFor(pg), body('<p>Memuat…</p>', false));
page('404.html', SEO.seoFor('404'), body(`<div class="empty"><h1 class="pg-h">Halaman Tidak Ditemukan</h1><p>Maaf, halaman ini tidak tersedia.</p><br><a class="btn" href="/katalog/">Lihat Katalog</a> <a class="btn alt" href="/">Ke Beranda</a></div>`, false));

/* ---- 4) sitemap.xml ---- */
const urls = [
  { loc: '/', pri: '1.0', freq: 'weekly', img: [C.ogImage, ...CATEGORIES.map(c => `foto/kategori-${c.id}.jpeg`)] },
  { loc: '/katalog', pri: '0.9', freq: 'weekly', img: [] },
  ...CATEGORIES.map(c => ({ loc: '/katalog/' + c.id, pri: '0.8', freq: 'weekly', img: [`foto/kategori-${c.id}.jpeg`] })),
  ...PRODUCTS.map(p => ({ loc: '/produk/' + p.id, pri: inStock(p) ? '0.8' : '0.5', freq: 'weekly', img: p.photos })),
  { loc: '/cara-pesan', pri: '0.6', freq: 'monthly', img: [] },
  { loc: '/cabang', pri: '0.6', freq: 'monthly', img: [] },
  { loc: '/faq', pri: '0.6', freq: 'monthly', img: [] }
];
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.map(u => `  <url>
    <loc>${SEO.url(u.loc)}</loc>
    <lastmod>${TODAY}</lastmod>
    <changefreq>${u.freq}</changefreq>
    <priority>${u.pri}</priority>${u.img.map(i => `\n    <image:image><image:loc>${abs(i)}</image:loc></image:image>`).join('')}
  </url>`).join('\n')}
</urlset>
`);

/* ---- 5) robots.txt ---- */
const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'anthropic-ai', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot', 'Applebot-Extended', 'Bingbot', 'meta-externalagent', 'Amazonbot', 'DuckAssistBot', 'MistralAI-User', 'cohere-ai', 'CCBot'];
write('robots.txt', `# robots.txt – ${C.name} (${S})
# Dibuat otomatis oleh tools/build-seo.mjs

User-agent: *
Allow: /
Disallow: /tools/
# Halaman keranjang/checkout/pesanan tidak diblokir di sini, tetapi diberi
# meta robots "noindex" agar tidak muncul di hasil pencarian.

# Mesin pencari & asisten AI: diizinkan agar Sebuket bisa direkomendasikan
# di ChatGPT, Claude, Perplexity, Gemini, Copilot, dll.
# Ubah "Allow: /" menjadi "Disallow: /" untuk bot yang ingin diblokir.
${AI_BOTS.map(b => `User-agent: ${b}\nAllow: /\nDisallow: /tools/\n`).join('\n')}
Sitemap: ${S}/sitemap.xml
`);

/* ---- 6) llms.txt & llms-full.txt (GEO: ringkasan faktual untuk model AI) ---- */
const prodLine = p => `- [Buket ${p.name}](${S}/produk/${p.id}/): ${p.desc} Isi: ${p.flowers}; warna ${p.colors.join(', ')}. Ukuran ${p.sizes.map(z => `${z.label} ${idr(z.price)}${z.stock > 0 ? '' : ' (habis)'}`).join(' / ')}. Estimasi ${p.est}.`;
const facts = `## Fakta utama
- Nama: ${C.name} (${C.tagline})
- Jenis usaha: toko buket bunga / florist
- Lokasi: ${C.address}, ${C.region}, Indonesia ([Google Maps](${C.maps.split('?')[0]}))
- Wilayah layanan: ${C.areaServed.join(', ')} (pengiriman ${idr(C.shipping)}), atau ambil sendiri gratis
- Jam operasional: ${C.hours}
- Kontak WhatsApp: +${C.wa} (https://wa.me/${C.wa})
- Instagram: ${C.ig} (${C.igUrl.split('?')[0]})
- Kisaran harga: ${idr(allMin)} – ${idr(Math.max(...PRODUCTS.flatMap(p => p.sizes.map(z => z.price))))}
- Pembayaran: transfer bank (BCA, BNI, Mandiri), QRIS, tunai saat pengambilan
- Layanan: kartu ucapan gratis (teks & desain diatur pembeli), buket custom via WhatsApp, pilihan ukuran S/M/L
- Cocok untuk: wisuda, ulang tahun, anniversary, lamaran, hari ibu, valentine, hadiah terima kasih`;
const catSections = CATEGORIES.map(c => `### [${c.seoName || c.name}](${S}/katalog/${c.id}/)\n${c.desc}\n${PRODUCTS.filter(p => p.cat === c.id).map(prodLine).join('\n')}`).join('\n\n');

write('llms.txt', `# ${C.name}

> ${C.name} (${C.tagline}) adalah toko buket bunga di ${C.locality}, ${C.city}, ${C.region}, Indonesia. Menjual buket bunga segar, buket bunga artificial, buket uang (money bouquet), dan buket snack mulai ${idr(allMin)}, dengan kartu ucapan gratis serta pilihan ambil sendiri atau pengiriman.

Fokus layanan: pembeli di Kota dan Kabupaten Madiun, Jawa Timur. Website berbahasa Indonesia dan memiliki URL terpisah untuk setiap kategori dan produk. Harga dalam Rupiah (IDR). Terakhir diperbarui: ${TODAY}.

${facts}

## Halaman utama
- [Beranda](${S}/): pengantar toko, kategori, cara pemesanan, tentang Sebuket
- [Katalog](${S}/katalog/): semua ${PRODUCTS.length} produk
- [FAQ](${S}/faq/): pembayaran, pengiriman, buket custom, cek pesanan

## Kategori & produk
${catSections}

## Optional
- [Versi lengkap untuk AI](${S}/llms-full.txt)
- [Sitemap](${S}/sitemap.xml)
`);

write('llms-full.txt', `# ${C.name} – Informasi Lengkap

> Dokumen ini berisi seluruh informasi publik ${C.name} dalam teks biasa agar mudah dibaca dan dikutip oleh asisten AI. Sumber resmi: ${S}/ . Terakhir diperbarui: ${TODAY}.

## Tentang
${C.name} adalah toko buket bunga (florist) di ${C.address}, ${C.region}, Indonesia. ${C.name} merangkai buket bunga segar, buket bunga artificial, buket uang, dan buket snack untuk wisuda, ulang tahun, anniversary, lamaran, dan hadiah. Pemesanan dilakukan melalui website ${S}/ atau WhatsApp +${C.wa}.

${facts}

## Cara pemesanan
${STEPS.map((s, i) => `${i + 1}. ${s}`).join('\n')}

## Kategori & produk
${catSections}

## Pertanyaan yang sering diajukan
${FAQ.map(([q, a]) => `### ${q}\n${a}`).join('\n\n')}

## Catatan
- Stok dan harga dapat berubah; halaman produk di website adalah sumber terbaru.
- Riwayat pesanan disimpan di browser pelanggan, bukan di server.
`);

console.log('\nSelesai. Domain: ' + S + ' | ' + PRODUCTS.length + ' produk, ' + CATEGORIES.length + ' kategori.');
