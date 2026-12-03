# SportFind — demo UAS Penelusuran Informasi

**[Buka demo website SportFind di Vercel](https://project-uas-prak-pi-kel3.vercel.app/)**

## Cara memakai

1. Buka `dist/index.html` di browser (langsung dari Finder atau Explorer). Tidak perlu instalasi, internet, atau Elasticsearch untuk mode demo browser.
2. Pilih kata kunci, model BM25 Custom / LM Dirichlet / BM25 Standard, dan jumlah hasil. Aktifkan Query Expansion untuk melihat perubahan token dan ranking.
3. Bagian Berita terbaru menampilkan tiga entri paling baru dari snapshot korpus berdasarkan ID artikel. Pilihan cabang membuka pencarian topik.
4. Bagian Evaluasi menyajikan data asli notebook; pilih metrik dan query uji untuk membandingkan hasil.
5. Klik Mode presentasi untuk teks hasil yang lebih besar.

## Catatan ilmiah

Demo menghitung skor BM25 dan LM Dirichlet dari statistik korpus 598 artikel di browser. Tokenisasi standard dan pemrosesan query custom disederhanakan, sehingga skor atau ranking dapat berbeda dari Elasticsearch/Lucene asli. Grafik, tabel evaluasi dan hasil per-query berasal dari CSV evaluasi asli proyek, bukan dari simulasi browser.

Data demo memuat judul, cuplikan, tautan, frekuensi istilah mentah dan bersih; tidak memerlukan full text atau kredensial. Semua tautan artikel menuju DetikSport. Bukan situs resmi DetikSport.

Gambar kategori dan latar stadion adalah ilustrasi AI. Foto berita dan hasil pencarian memakai tautan thumbnail asli DetikSport yang dipasangkan ke ID berita pada korpus. Jika foto tidak tersedia atau internet terputus, web menampilkan placeholder, bukan gambar generik yang menyerupai foto berita. Bagian berita terbaru tidak terhubung ke feed real-time.

Kode situs: `dist/index.html`, `dist/style.css`, `dist/app.js`, dan `dist/data.js`. Data dibangun oleh `build_data.py` dari notebook dan data korpus asli.

## Deploy ke Vercel

Impor repository GitHub ke Vercel, lalu atur:

- Root Directory: `sportfind-web`
- Framework Preset: `Other`
- Build Command: kosong (tidak memerlukan build)
- Output Directory: `dist`

Konfigurasi `vercel.json` sudah menyiapkan opsi tersebut untuk website statis. Tidak perlu environment variables, Elasticsearch, atau server Python. Klik Deploy.

## Memperbarui snapshot data (opsional)

Jalankan `python sportfind-web/build_data.py` dari root repository setelah menginstal dependensi yang dibutuhkan (Sastrawi). Korpus dan notebook tetap menggunakan file asli di root repository. File foto asli `dist/article-images.js` sudah tersedia, sehingga tidak perlu melakukan pengambilan ulang untuk deploy.
