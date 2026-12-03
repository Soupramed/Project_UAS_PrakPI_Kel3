# Project_UAS_PrakPI_Kel3

Proyek ini adalah implementasi sistem temu kembali informasi (*Information Retrieval*) untuk berita olahraga berbahasa Indonesia yang bersumber dari **DetikSport**, dibangun menggunakan **Python** dan **Elasticsearch 8 (Apache Lucene)**.

- **Kategori:** 10 - Berita Olahraga
- **Sumber Korpus:** [DetikSport](https://sport.detik.com/indeks)
- **Library IR:** Elasticsearch 8 (Apache Lucene)
- **Anggota Kelompok:**
1. Muhammad Yazid Arrazi [2408107010072]
2. Muhammad Athallah Assyarif [2408107010088]
3. Ahmad hanif [24080107010114]
4. Muhammad Razi Siregar [2408107010101]

---

## Demo Website SportFind

**[Buka SportFind — Mesin Pencari Berita Olahraga](https://detiksport-search-demo-kel3.timelyvine6.chatgpt.site/)**

Demo sementara melalui ChatGPT Sites; akses memerlukan akun yang memiliki izin. Tautan publik Vercel belum tersedia.

[Kode sumber website SportFind](https://github.com/MuhammadRazi07/Project_UAS_PrakPI_Kel3/tree/main/sportfind-web).

---

## Fitur & Arsitektur Sistem

1. **Crawling & Deduplikasi Korpus**
   - Crawler mematuhi `robots.txt`, menerapkan jeda permintaan (`DELAY_SECONDS = 3`), dan berhenti otomatis jika terkena pembatasan akses (HTTP 403/429).
   - **Hasil Crawling:** 600 dokumen mentah berhasil dikumpulkan.
   - **Duplicate Checking (2 Lapis):** Menggunakan hash SHA-256 untuk duplikat identik dan *TF-IDF Cosine Similarity* ($> 0.95$) untuk duplikat mendekati identik. Ditemukan dan dihapus 2 pasangan duplikat sehingga tersisa **598 dokumen unik**.
   - Korpus mentah (`raw_corpus.json`) dan korpus bersih (`clean_corpus.json`) disimpan secara terpisah.

2. **Custom Preprocessing**
   - Pipeline preprocessing diterapkan secara **identik** pada dokumen dan *query*:
     1. Pembersihan tag HTML, URL/email, emoji, simbol non-ASCII, kode penulis `(abc/def)`, serta *boilerplate* Detik (`ADVERTISEMENT`, `SCROLL TO CONTINUE WITH CONTENT`, `Baca juga:`).
     2. *Case folding* (huruf kecil).
     3. Normalisasi skor pertandingan (misal: `2 - 1` $\rightarrow$ `2-1`).
     4. Tokenisasi (`\d+-\d+|[a-z]+|\d+`).
     5. *Stopword removal* (bahasa Indonesia umum + stopword domain berita, tanpa menghapus istilah penting olahraga).
     6. *Stemming* menggunakan **Sastrawi** (dengan daftar kata `PROTECTED` untuk nama klub/istilah olahraga agar tidak salah stem).
   - Diindeks menggunakan `whitespace` analyzer di Elasticsearch agar token tidak diubah lagi.

3. **Indexing & Model Retrieval**
   Tiga konfigurasi indeks dibandingkan menggunakan koleksi dan *query* uji yang sama (1 *shard*, `term_vector` aktif):
   - `bm25_custom`: **BM25** ($k_1=1.2, b=0.75$) dengan *custom preprocessing*.
   - `lm_custom`: **LM Dirichlet** ($\mu=2000$) dengan *custom preprocessing*.
   - `bm25_standard`: **BM25** ($k_1=1.2, b=0.75$) dengan `standard` analyzer bawaan pada teks mentah (**Baseline**).

4. **Query Expansion & Relevance Feedback**
   - **Query Expansion:** Kamus sinonim dua arah berisi **20 pasangan sinonim** khusus domain olahraga (misal: `striker` $\leftrightarrow$ `penyerang`, `bulu tangkis` $\leftrightarrow$ `badminton`).
   - **Relevance Feedback (Rocchio):** Menggunakan *term vector* Elasticsearch dengan parameter $\alpha=1.0, \beta=0.75, \gamma=0.15$ untuk membentuk *query* berbobot baru.

5. **Evaluasi**
   - Menggunakan **12 query uji** dengan *pooling* top-20 dari seluruh konfigurasi.
   - Penilaian relevansi dilakukan secara manual (`0` atau `1`) pada `data/judgments.csv`.
   - Metrik evaluasi pada *cutoff* $K=10$: **Precision@10**, **Recall@10**, **F1-Score**, dan **MAP**.

6. **Antarmuka Pencarian**
   - Antarmuka interaktif berbasis `ipywidgets` langsung di dalam Jupyter Notebook, dilengkapi pilihan model, opsi *query expansion*, jumlah hasil, *highlight* kata kunci pada *snippet*, dan riwayat pencarian.

---

## Prasyarat & Instalasi

1. **Python 3.11+** dan **Elasticsearch 8** (berjalan secara lokal).
2. Install seluruh dependensi Python:
   ```bash
   pip install "elasticsearch>=8,<9" requests beautifulsoup4 pandas numpy Sastrawi scikit-learn ipywidgets matplotlib
   ```
   *(Atau gunakan `pip install -r requirements.txt` jika tersedia).*
3. **Konfigurasi Keamanan Elasticsearch (Opsional):**
   Jika fitur keamanan (HTTPS/autentikasi) pada Elasticsearch 8 aktif, atur *environment variables* berikut sebelum menjalankan notebook:
   ```bash
   export ES_URL="https://localhost:9200"
   export ES_USER="elastic"
   export ES_PASS="password_anda"
   export ES_CA="/path/to/http_ca.crt"
   ```
   Jika berjalan tanpa keamanan, cukup gunakan default `http://localhost:9200`.

---

## Cara Menjalankan

1. Jalankan layanan **Elasticsearch 8** di lokal.
2. Buka `UAS_Search_Engine_DetikSport.ipynb` di VS Code (dengan ekstensi Jupyter) atau JupyterLab.
3. Jalankan sel secara berurutan dari atas ke bawah:
   - **Sel 1–2:** Instalasi library dan koneksi ke Elasticsearch.
   - **Sel 3–5:** Crawling DetikSport *(catatan: jika `data/raw_corpus.json` sudah ada, Anda dapat mengubah `RUN_CRAWL = False` untuk langsung memuat data lokal)*.
   - **Sel 6:** Pengecekan duplikat (*duplicate report*).
   - **Sel 7–8:** *Custom preprocessing*.
   - **Sel 9–12:** Pembuatan indeks, *posting list*, dan demo *scoring* (`_explain`).
   - **Sel 13–14:** Demo *Query Expansion* dan *Rocchio Relevance Feedback*.
   - **Sel 15–17 (Evaluasi):**
     - Jalankan sel pembuatan `data/judgment_template.csv`.
     - **[MANUAL]** Isi kolom `relevant` (`0` atau `1`) berdasarkan isi dokumen, lalu simpan sebagai `data/judgments.csv`.
     - Jalankan sel perhitungan metrik dan grafik evaluasi.
   - **Sel 18:** Jalankan antarmuka pencarian interaktif.

---

## Struktur Berkas

```text
.
├── UAS_Search_Engine_DetikSport.ipynb   # Notebook utama sistem IR
├── README.md                            # Dokumentasi proyek
├── requirements.txt                     # Daftar dependensi Python
└── data/
    ├── raw_corpus.json                  # Korpus berita mentah hasil crawling
    ├── clean_corpus.json                # Korpus berita setelah preprocessing
    ├── clean_corpus.csv                 # Korpus bersih dalam format CSV
    ├── duplicate_report.csv             # Laporan pasangan dokumen duplikat
    ├── unique_ids.json                  # Daftar ID dokumen unik
    ├── judgment_template.csv            # Template penilaian relevansi (pool top-20)
    ├── judgments.csv                    # Hasil penilaian relevansi manual (0/1)
    ├── evaluation_summary.csv           # Ringkasan metrik evaluasi (P@10, Recall, F1, MAP)
    ├── evaluation_per_query.csv         # Detail skor evaluasi per query
    └── evaluation_chart.png             # Grafik perbandingan performa model
```
