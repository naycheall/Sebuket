# Sebuket

Website katalog dan pemesanan **Sebuket – Satu Buket, Satu Cerita** (buket bunga fresh, artificial, uang, dan snack).
Dibuat dengan HTML, CSS, dan JavaScript biasa, **tanpa framework dan tanpa build**. Cukup satu folder statis.

## Fitur
- Katalog per kategori dengan pencarian, filter, dan urutan produk
- Halaman produk: pilih ukuran, jumlah, dan kartu ucapan
- Kartu ucapan: latar foto buatan sendiri, 2 teks box yang bisa diisi, digeser, diperbesar/diperkecil, diganti font dan warna (boleh dihapus satu saja), plus tulisan "Sebuket" yang hanya bisa digeser
- Keranjang, checkout (ambil sendiri / pengiriman, jam bebas dipilih pelanggan), dan riwayat pesanan
- FAQ dan review pelanggan

> Pembayaran dan pesanan masih **simulasi**: tidak ada transaksi sungguhan dan tidak ada server.
> Keranjang dan riwayat pesanan disimpan di browser pelanggan (localStorage), bukan di server.

## Struktur folder
```
sebuket/
├── index.html          kerangka halaman + beranda statis (dibuat ulang oleh generator)
├── style.css           seluruh tampilan
├── script.js           data toko & produk, data SEO (CONFIG, seoFor), router, keranjang, checkout
├── katalog/ produk/ faq/          halaman statis per kategori & produk (HASIL GENERATOR)
├── keranjang/ checkout/ pesanan/ berhasil/ 404.html   halaman pribadi (noindex)
├── tools/build-seo.mjs generator SEO & GEO (Node.js, tanpa library; dijalankan otomatis oleh Netlify)
├── foto/  video/       foto produk, kategori, review, kartu ucapan, video hero
├── robots.txt  sitemap.xml  llms.txt  llms-full.txt   (HASIL GENERATOR)
├── favicon.svg  favicon-32.png  apple-touch-icon.png  icon-192.png  icon-512.png  site.webmanifest
├── netlify.toml  .gitignore
```

## SEO & GEO
Target: pencarian **Indonesia**, khususnya pembeli di **Kota & Kabupaten Madiun**. Setiap halaman punya **URL asli** (`/katalog/fresh/`, `/produk/f1/`, `/faq/`), bukan `#/...`.
Tautan lama berformat `/#/produk/f1` otomatis dialihkan ke alamat baru.

Yang sudah terpasang:
- Judul, meta description, canonical, Open Graph, Twitter Card, dan robots **unik per halaman**
- Data terstruktur schema.org (JSON-LD): `Florist`/`LocalBusiness` (alamat, jam buka, kontak, wilayah layanan), `WebSite`, `Product` + harga per ukuran + stok + ongkir, `BreadcrumbList`, `ItemList`, `FAQPage`
- Halaman HTML statis berisi konten lengkap, sehingga Google **dan crawler AI yang tidak menjalankan JavaScript** (ChatGPT, Claude, Perplexity, dll.) bisa membaca produk, harga, dan FAQ
- `llms.txt` (ringkasan) dan `llms-full.txt` (lengkap) untuk asisten AI
- `robots.txt` mengizinkan mesin pencari & bot AI; keranjang/checkout/pesanan diberi `noindex`
- Sitemap berisi semua URL kategori & produk beserta gambarnya
- Kartu produk berupa tautan asli (`<a href>`), h1 di setiap halaman, breadcrumb, teks "Tentang Sebuket"

### WAJIB: jalankan generator setiap kali data berubah
Setelah mengubah `CONFIG`, produk, harga, stok, kategori, atau FAQ di `script.js`:
```bash
node tools/build-seo.mjs
```
Perintah ini membuat ulang semua halaman statis, `sitemap.xml`, `robots.txt`, `llms.txt`, dan `llms-full.txt`. Butuh Node.js 18+ (tidak perlu `npm install`). Commit hasilnya, lalu `git push`. (Di Netlify perintah ini juga dijalankan otomatis setiap deploy.)

### Ganti domain
Ubah `site` di `CONFIG` (`script.js`), lalu jalankan generator. Semua URL ikut berubah.

### Setelah online
1. **Google Search Console** (search.google.com/search-console): tambahkan properti domain, kirim `https://DOMAIN/sitemap.xml`, lalu "Periksa URL" beberapa halaman produk dan minta pengindeksan.
2. **Bing Webmaster Tools** (bing.com/webmasters): impor dari Search Console. Bing dipakai oleh ChatGPT Search & Copilot.
3. **Google Business Profile** (business.google.com): daftarkan "Sebuket" dengan alamat, jam, dan nomor yang **persis sama** dengan di website. Ini faktor terbesar untuk pencarian lokal "buket bunga Madiun" dan Google Maps.
4. Uji data terstruktur di search.google.com/test/rich-results dan validator.schema.org.

## Menjalankan di komputer
Website sekarang memakai alamat absolut (`/style.css`, `/produk/f1`), jadi **tidak bisa dibuka dengan klik dua kali** `index.html`. Jalankan server lokal dari folder proyek:
```bash
python3 -m http.server 8000
```
lalu buka `http://localhost:8000`. Semua halaman, termasuk `/produk/f1`, bisa dibuka langsung.

## Yang perlu kamu isi
1. **Data toko** di bagian `CONFIG` pada `script.js`: nomor WhatsApp, alamat, jam operasional, Instagram, tautan peta, serta data SEO (`site`, `postalCode`, `geo`, `openDays`, `areaServed`). Lalu jalankan `node tools/build-seo.mjs`.
2. **Review pelanggan**: ubah `REVIEWS` di `script.js`.
3. **Foto produk**: nama file dan ukurannya ada di `foto/BACA-SAYA.txt`. Foto yang belum ada diganti ilustrasi bunga otomatis.
4. **Latar kartu ucapan**: taruh 3 foto JPEG di `foto/` dengan nama `kartu-1.jpeg`, `kartu-2.jpeg`, `kartu-3.jpeg`. Ukuran tetap **10 × 7 cm** (rasio 10 : 7, contoh 1181 × 827 px). Beri ruang kosong di desain untuk teks. Selain 3 kartu itu, pelanggan juga punya pilihan "Tanpa kartu".
5. **Produk baru**: salin satu baris `P(...)` di `script.js`, beri ID unik, siapkan fotonya, lalu jalankan `node tools/build-seo.mjs`.

## Deploy ke Netlify
Domain: **https://sebuket.netlify.app**
1. Unggah isi folder ini ke repositori GitHub (`index.html` dan `netlify.toml` di akar repositori).
2. Di [app.netlify.com](https://app.netlify.com) pilih **Add new site → Import an existing project**, lalu pilih repositori tersebut.
3. Netlify otomatis membaca `netlify.toml`: Build command `node tools/build-seo.mjs`, Publish directory `.`. Tidak perlu diubah.
4. Klik **Deploy**. Setiap `git push` berikutnya otomatis menjalankan generator SEO dan memperbarui website.

Netlify mengarahkan `/produk/f1` ke `/produk/f1/`, jadi semua URL kanonik, sitemap, dan tautan internal memakai garis miring di akhir.
Jika website lama di `sebuket.vercel.app` masih aktif, hapus proyek Vercel tersebut agar Google tidak menemukan dua salinan website yang sama.
