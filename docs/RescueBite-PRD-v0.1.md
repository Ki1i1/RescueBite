# Product Requirements Document — RescueBite

**Versi:** 0.1 · Rancangan untuk ditinjau  
**Tanggal:** 26 Oktober 2026  
**Bahasa:** Bahasa Indonesia  
**Cakupan:** MVP kampus dengan pembayaran simulasi  
**Status persetujuan:** Belum disetujui sebagai spesifikasi final  
**Penanggung jawab produk:** Belum ditetapkan

> Dokumen ini menerjemahkan rancangan UI RescueBite menjadi kebutuhan produk. Dokumen tidak menyatakan bahwa seluruh kebutuhan telah diimplementasikan. Pembuatan kode aplikasi dilakukan sebagai tahap terpisah setelah ruang lingkup dan keputusan produk ditinjau.

## 1. Ringkasan produk

RescueBite membantu mahasiswa menemukan makanan surplus kantin dengan harga lebih rendah, memesan jumlah yang diperlukan, dan mengambilnya langsung pada jadwal yang ditentukan. Penjual menerbitkan penawaran serta memverifikasi pengambilan. Admin kampus memantau transaksi dan mengelola status mitra kantin.

Alur utama yang menjadi pusat MVP:

**Penjual menerbitkan penawaran → mahasiswa memilih makanan → membuat pesanan → mengonfirmasi pembayaran simulasi → menerima kode → mengambil makanan → penjual memverifikasi → pesanan selesai.**

Target antarmuka adalah aplikasi mahasiswa untuk perangkat Android dan portal web untuk penjual serta admin. Desain mahasiswa saat ini ditinjau melalui pratinjau berbasis web. Pemilihan teknologi, pengemasan Android, dan distribusi aplikasi ditentukan pada tahap implementasi; adanya desain tidak berarti APK sudah tersedia.

MVP menggunakan pembayaran simulasi. Tidak ada penarikan dana, QRIS, settlement, atau refund uang nyata.

## 2. Masalah, hipotesis, dan tujuan

### 2.1 Masalah yang ingin diselesaikan

| Pengguna | Masalah yang menjadi asumsi awal | Respons produk |
|---|---|---|
| Mahasiswa | Sulit mengetahui makanan surplus yang tersedia, harga, dan waktu ambilnya. | Katalog yang menampilkan harga surplus, stok, lokasi, serta jadwal pengambilan. |
| Penjual | Makanan yang belum terjual membutuhkan saluran penawaran dan pengambilan yang teratur. | Form penawaran, pencadangan stok, daftar pesanan, dan verifikasi pengambilan. |
| Admin kampus | Aktivitas mitra dan transaksi sulit dipantau dalam satu tempat. | Ringkasan, daftar transaksi, dan pengaturan status kantin. |

Masalah di atas merupakan hipotesis produk, bukan hasil riset pengguna yang sudah dibuktikan. Validasi dilakukan melalui wawancara singkat dan uji tugas dengan calon pengguna.

### 2.2 Tujuan MVP

1. Mahasiswa dapat memahami harga, jumlah, lokasi, dan jadwal sebelum membuat pesanan.
2. Mahasiswa dan penjual dapat menyelesaikan satu alur pengambilan tanpa pertukaran kode di luar halaman pesanan.
3. Stok tidak terjual melebihi ketersediaan dan tidak dikembalikan lebih dari sekali ketika pesanan dibatalkan.
4. Admin dapat memahami status mitra dan dampak perubahan status sebelum mengonfirmasi.
5. Tim memperoleh bukti penggunaan untuk memutuskan kelanjutan pengembangan.

### 2.3 Ukuran keberhasilan yang diusulkan

Target berikut adalah usulan untuk uji MVP, bukan capaian aktual.

| Ukuran | Definisi | Target awal / cara evaluasi |
|---|---|---|
| Keberhasilan tugas mahasiswa | Peserta yang berhasil menyelesaikan pemesanan simulasi dan menemukan kode tanpa bantuan moderator. | Minimal 8 dari 10 peserta uji. |
| Keberhasilan tugas penjual | Penjual yang dapat menerbitkan penawaran dan memverifikasi pesanan contoh tanpa bantuan. | Minimal 4 dari 5 peserta uji. |
| Integritas transaksi | Jumlah kejadian stok negatif, pesanan ganda akibat retry, atau pengambilan ganda. | Nol dalam skenario uji penerimaan. |
| Porsi terambil | Jumlah `quantity` pada pesanan `COMPLETED`, dihitung satu kali per pesanan. | Dicatat per hari; target volume ditetapkan setelah skala pilot diketahui. |
| Tingkat pengambilan | Pesanan `COMPLETED` dibagi pesanan yang pernah berhasil dibayar, untuk kelompok jadwal ambil yang sudah berakhir. | Baseline dari pilot; belum menetapkan target persentase. |

Jumlah porsi terambil adalah indikator operasional. Angka ini tidak otomatis membuktikan pengurangan limbah, berat makanan, emisi, atau pendapatan nyata. Klaim dampak memerlukan metode pengukuran tersendiri.

## 3. Pengguna dan hak akses

| Peran | Kebutuhan utama | Akses yang diizinkan | Batasan |
|---|---|---|---|
| Tamu | Menemukan dan memahami penawaran. | Katalog, pencarian, detail, dan panduan. | Harus masuk sebagai mahasiswa sebelum memesan. |
| Mahasiswa | Memesan dan mengambil makanan. | Pesanan milik sendiri, kode yang memenuhi syarat, favorit lokal, dan informasi akun. | Tidak dapat melihat pesanan mahasiswa lain atau mengubah peran. |
| Penjual | Menawarkan surplus dan menyerahkan pesanan. | Penawaran serta pesanan milik kantinnya; verifikasi pengambilan. | Tidak dapat mengelola kantin lain atau mengubah status kantin. |
| Admin | Mengawasi aktivitas mitra. | Ringkasan lintas kantin, daftar transaksi, dan aktivasi/nonaktivasi kantin. | Tidak memiliki fitur pengubahan status pesanan atau pembayaran manual dalam MVP ini. |

Hak akses harus diperiksa pada server untuk setiap tindakan dan pembacaan data privat. Menyembunyikan menu saja tidak cukup. Peran ditentukan dari akun yang telah disiapkan; pilihan tampilan pada pratinjau tidak memberikan hak akses.

**Asumsi operasional:** akun mahasiswa, penjual, dan admin disiapkan oleh tim sebelum uji. Mekanisme penyediaan akun perlu disepakati karena registrasi dan manajemen pengguna belum termasuk MVP.

## 4. Ruang lingkup dan prioritas

**P0** berarti wajib untuk alur MVP yang dapat diuji. **P1** berarti pendukung pengalaman pengguna yang direncanakan, tetapi dapat ditunda jika menghambat penyelesaian P0.

| ID | Fitur | Prioritas | Hasil yang diharapkan |
|---|---|---|---|
| AUTH-01 | Masuk, keluar, sesi, dan pembatasan peran | P0 | Pengguna mengakses data dan tindakan sesuai perannya. |
| CAT-01 | Katalog dan detail makanan | P0 | Harga, stok, lokasi, serta jadwal terlihat sebelum memesan. |
| CAT-02 | Pencarian, filter, dan urutan | P1 | Mahasiswa dapat mempersempit pilihan dengan aturan yang jelas. |
| FAV-01 | Makanan tersimpan | P1 | Pilihan disimpan pada perangkat yang sama. |
| ORD-01 | Pembuatan pesanan dan pencadangan stok | P0 | Pesanan dibuat dengan jumlah dan total yang benar. |
| PAY-01 | Pembayaran simulasi | P0 | Pesanan dapat masuk status dibayar tanpa transaksi uang nyata. |
| ORD-02 | Daftar dan detail pesanan | P0 | Mahasiswa dapat meninjau status serta informasi pengambilan. |
| ORD-03 | Pembatalan sebelum pembayaran | P0 | Pesanan dibatalkan dan stok dikembalikan tepat sekali. |
| PICK-01 | Kode dan verifikasi pengambilan | P0 | Penjual hanya menyelesaikan pesanan yang memenuhi syarat. |
| SELL-01 | Penerbitan dan detail penawaran | P0 | Penjual aktif dapat menerbitkan data makanan yang valid. |
| SELL-02 | Ringkasan dan daftar pesanan penjual | P0 | Penjual mengetahui pesanan yang perlu disiapkan. |
| ADM-01 | Ringkasan dan daftar transaksi admin | P0 | Admin dapat melihat aktivitas tanpa mengubah transaksi. |
| ADM-02 | Aktivasi dan nonaktivasi kantin | P0 | Dampak perubahan status dijelaskan dan dikonfirmasi. |
| HELP-01 | Panduan penggunaan | P1 | Setiap peran memahami langkah dan batasan layanannya. |

### Tidak termasuk MVP

Registrasi mandiri; lupa kata sandi; edit profil; keranjang multi-produk; pengiriman; pembayaran nyata dan QRIS; pemindaian QR; refund; chat; rating; notifikasi real time; sinkronisasi favorit antarperangkat; ekspor laporan; grafik historis; edit/hapus penawaran; peta GPS; UI manajemen mahasiswa; audit perubahan admin yang ditampilkan sebagai fitur; integrasi IoT; dan prediksi kelayakan makanan.

Kebutuhan tersebut bukan janji untuk rilis berikutnya. Masing-masing perlu diprioritaskan setelah evaluasi MVP.

## 5. Kebutuhan fungsional dan kriteria penerimaan

### AUTH-01 — Identitas dan sesi

**Cerita pengguna:** sebagai pengguna terdaftar, saya ingin masuk ke antarmuka sesuai peran agar dapat melakukan tugas saya.

- Akun mahasiswa mengakses alur mahasiswa; akun penjual dan admin mengakses portal sesuai peran.
- Login gagal menampilkan pesan yang mudah dipahami tanpa mengungkap apakah suatu email terdaftar.
- Setelah keluar, tindakan yang memerlukan autentikasi harus ditolak sampai pengguna masuk kembali.
- Jika sesi berakhir, pengguna diarahkan untuk masuk kembali; aplikasi tidak menyatakan bahwa transaksi berhasil sebelum mendapat konfirmasi server.
- Tamu dapat kembali menjelajahi katalog tanpa harus masuk.

**Diterima jika:** kredensial salah, peran salah, sesi habis, dan akses langsung ke pesanan pengguna lain ditangani dengan benar; logout menutup akses privat.

### CAT-01, CAT-02, FAV-01 — Menemukan makanan

**Cerita pengguna:** sebagai mahasiswa, saya ingin mengetahui penawaran yang masih dapat dipesan dan membandingkan harga serta jadwalnya.

- Katalog menampilkan penawaran dari kantin aktif, status penawaran aktif, stok tersedia, dan batas pengambilan belum lewat.
- Kartu menampilkan nama makanan, nama kantin, harga normal, harga surplus, stok, dan jadwal ambil.
- Detail menambahkan deskripsi dan lokasi kantin. Foto bersifat opsional; tersedia ilustrasi pengganti.
- Data penawaran diperiksa kembali saat pemesanan, karena stok dapat berubah sejak katalog dibuka.
- Pencarian mencocokkan nama makanan, kantin, atau lokasi tanpa membedakan huruf besar/kecil.
- Usulan aturan filter final mengikuti inventaris kebutuhan: harga **Rp10.000 ke bawah** dan **diskon minimal 40%**. Urutan yang disediakan: batas ambil terdekat, harga termurah, dan diskon terbesar.
- Jika pencarian dan filter digunakan bersama, hasil harus memenuhi keduanya. Reset menghapus pencarian serta filter.
- Favorit disimpan lokal di perangkat. Penawaran tersimpan tidak menjamin stok tetap tersedia; penawaran yang tidak valid tidak dapat dipesan.
- Katalog kosong, hasil pencarian kosong, kegagalan koneksi, dan penawaran habis ditampilkan sebagai kondisi yang berbeda.

**Diterima jika:** penawaran nonaktif/habis/lewat waktu tidak dapat dipesan, harga Rp10.000 masuk filter yang sesuai, reset mengembalikan daftar, dan kegagalan koneksi tidak digantikan transaksi contoh tanpa penjelasan.

### ORD-01 — Pesanan dan stok

**Cerita pengguna:** sebagai mahasiswa, saya ingin memilih jumlah porsi dan memastikan total sebelum memesan.

- Satu pesanan berisi satu penawaran. Jumlah berupa bilangan bulat antara 1 dan `min(5, stok tersedia)`.
- Ringkasan menampilkan makanan, jumlah, harga per porsi, total, kantin, lokasi, dan jadwal.
- Total dihitung dari harga surplus yang tervalidasi pada server dikalikan jumlah. Tidak ada ongkir atau biaya layanan pada MVP.
- Pembuatan pesanan dan pengurangan stok tersedia harus berhasil sebagai satu operasi utuh.
- Jika stok berubah sehingga jumlah tidak lagi tersedia, pesanan ditolak tanpa mencadangkan sebagian stok.
- Retry permintaan yang sama tidak boleh menghasilkan pesanan atau pengurangan stok ganda. Pembelian baru yang disengaja tetap merupakan pesanan baru.
- Data harga dan jadwal yang disepakati disimpan pada pesanan untuk menjaga konsistensi riwayat.

**Diterima jika:** stok awal 4 yang dipesan 2 menghasilkan stok tersedia 2; dua permintaan bersamaan tidak dapat menjual lebih dari 4; jumlah 0, negatif, pecahan, di atas 5, atau di atas stok ditolak.

### PAY-01, ORD-02 — Pembayaran dan pelacakan

**Cerita pengguna:** sebagai mahasiswa, saya ingin memahami status pesanan dan mengetahui kapan kode pengambilan tersedia.

- Pesanan baru berstatus `PENDING_PAYMENT` dan belum menampilkan kode pengambilan.
- Tombol pembayaran dan dialog konfirmasi harus menyatakan bahwa pembayaran adalah simulasi tanpa uang nyata.
- Pembayaran hanya diterima untuk pesanan sendiri yang masih menunggu pembayaran, kantin aktif, dan jadwal belum berakhir.
- Keberhasilan pembayaran mengubah status menjadi `PAID`; pengulangan konfirmasi tidak membuat pembayaran atau kode baru.
- Kode dapat dilihat pada pesanan `PAID` dan pada riwayat `COMPLETED`. Kode pada riwayat diberi penanda sudah digunakan.
- Daftar pesanan hanya menampilkan pesanan milik mahasiswa tersebut dan membuka detail yang sesuai.
- Kegagalan jaringan atau respons yang belum pasti tidak langsung dianggap sebagai pembayaran gagal. Aplikasi memeriksa status terbaru sebelum mengizinkan pengulangan.

**Diterima jika:** pending tidak mengungkap kode; pembayaran yang berhasil menunjukkan total yang sama dengan checkout; membuka ulang pesanan menampilkan status terbaru; retry tidak menggandakan transaksi.

### ORD-03 — Pembatalan

**Cerita pengguna:** sebagai mahasiswa, saya ingin membatalkan pesanan yang belum dibayar ketika tidak jadi mengambil makanan.

- Pembatalan hanya berlaku untuk `PENDING_PAYMENT` milik mahasiswa tersebut.
- Dialog menjelaskan bahwa porsi dikembalikan ke stok dan pesanan yang dibatalkan tidak dapat dilanjutkan.
- Setelah konfirmasi, status menjadi `CANCELLED` dan stok yang dicadangkan dikembalikan satu kali.
- Pembatalan pending tetap tersedia jika kantin kemudian nonaktif atau jadwal sudah berakhir. Pengembalian stok tidak otomatis menampilkan penawaran yang sudah tidak valid di katalog.
- Jika pembayaran dan pembatalan terjadi bersamaan, hanya satu perubahan status yang boleh berhasil.

**Diterima jika:** membatalkan pesanan 2 porsi mengembalikan tepat 2 porsi; retry tidak menambah stok lagi; pesanan `PAID` dan `COMPLETED` tidak dapat dibatalkan melalui fitur ini.

### PICK-01 — Pengambilan

**Cerita pengguna:** sebagai penjual, saya ingin memastikan pesanan diserahkan kepada pemilik yang tepat.

- Penjual memilih pesanan milik kantinnya dan memasukkan kode dari mahasiswa.
- Verifikasi memerlukan kode yang cocok, pesanan `PAID`, kantin aktif, dan waktu pengambilan yang sesuai.
- Usulan batas waktu: `mulai <= waktu server < batas akhir`. Zona waktu ditampilkan konsisten sebagai WIB untuk pilot kampus ini.
- Kode berbeda antar pesanan dan tidak dapat digunakan untuk menyelesaikan pesanan lain. `RB-DEMO01` pada desain hanya contoh, bukan kode tetap aplikasi.
- Keberhasilan mengubah status menjadi `COMPLETED`, mencatat waktu pengambilan, dan memperbarui metrik. Stok tidak dikurangi lagi karena sudah dicadangkan saat memesan.
- Kode salah, pesanan sudah selesai, belum dibayar, kantin nonaktif, atau waktu di luar jadwal harus menghasilkan penolakan dengan alasan yang sesuai.
- Pesanan dibayar yang melewati jadwal tetap berstatus `PAID` dengan penanda **“Batas pengambilan lewat”** dan arahan menghubungi kantin. Tampilan ini tidak berarti transaksi otomatis `EXPIRED` atau direfund.

**Diterima jika:** hanya kombinasi syarat yang valid menghasilkan `COMPLETED`; pengiriman ulang verifikasi tidak menghitung porsi dua kali.

### SELL-01, SELL-02 — Operasional penjual

**Cerita pengguna:** sebagai penjual, saya ingin menerbitkan surplus, melihat pesanan, dan mengetahui makanan yang perlu disiapkan.

- Penjual hanya dapat membuat dan melihat penawaran milik kantinnya.
- Form mengikuti validasi pada bagian 7. Data tidak valid ditolak di server dan ditandai dekat kolom terkait.
- Penjual mengonfirmasi kelayakan makanan sebelum penawaran diterbitkan. Konfirmasi adalah pernyataan penjual, bukan hasil inspeksi otomatis atau jaminan sistem.
- Penawaran yang berhasil diterbitkan muncul pada daftar dan katalog jika seluruh syarat ketersediaan terpenuhi.
- Daftar menampilkan harga, sisa porsi, jadwal, status, dan detail. Edit/hapus penawaran tidak disediakan pada MVP.
- Daftar pesanan dapat dicari berdasarkan makanan, email, atau ID dan difilter berdasarkan status.
- Ringkasan menampilkan penawaran aktif, pesanan siap diambil, porsi terambil, serta nilai simulasi dari pesanan selesai. Definisi periodenya harus terlihat pada UI.
- Kantin nonaktif menampilkan penjelasan serta arahan menghubungi admin; tindakan yang tidak diizinkan dinonaktifkan dan tetap ditolak server.

**Diterima jika:** harga surplus yang tidak lebih rendah, jadwal tidak valid, atau konfirmasi kelayakan yang belum dicentang mencegah penerbitan; penjual tidak dapat memverifikasi pesanan kantin lain.

### ADM-01, ADM-02 — Pengawasan admin

**Cerita pengguna:** sebagai admin, saya ingin melihat aktivitas dan mengendalikan mitra yang tampil di katalog.

- Ringkasan menampilkan jumlah kantin aktif, mahasiswa terdaftar, pesanan menunggu pembayaran, dan porsi terambil.
- Daftar transaksi dapat dicari serta difilter; admin tidak dapat mengubah status pesanan melalui daftar ini.
- Daftar kantin menampilkan nama, lokasi, email penjual, jumlah penawaran/pesanan, dan status.
- Nonaktivasi selalu melalui konfirmasi yang menjelaskan dampaknya.
- Sesuai perilaku dasar saat ini, kantin nonaktif tidak tampil di katalog dan tidak dapat menerbitkan penawaran, menerima pesanan baru, memproses pembayaran simulasi, atau memverifikasi pengambilan. Pembatalan pending tetap diizinkan.
- Mengaktifkan kantin hanya memunculkan kembali penawaran yang masih aktif, memiliki stok, dan belum lewat jadwal.
- Pengulangan permintaan status yang sama tidak menyebabkan perubahan tambahan.

**Diterima jika:** status kantin yang dipilih benar-benar berubah; kantin lain tidak ikut berubah; transaksi lama tetap tercatat; reaktivasi tidak menghidupkan penawaran kedaluwarsa.

## 6. Status transaksi dan aturan waktu

| Status awal | Pemicu | Syarat utama | Status akhir | Dampak stok |
|---|---|---|---|---|
| Belum ada pesanan | Buat pesanan | Login mahasiswa, penawaran valid, stok cukup | `PENDING_PAYMENT` | Kurangi stok tersedia sesuai jumlah. |
| `PENDING_PAYMENT` | Konfirmasi bayar simulasi | Pemilik pesanan, kantin aktif, belum melewati batas ambil | `PAID` | Tidak berubah. |
| `PENDING_PAYMENT` | Konfirmasi pembatalan | Pemilik pesanan | `CANCELLED` | Kembalikan jumlah tepat sekali. |
| `PAID` | Verifikasi kode | Penjual yang tepat, kode cocok, kantin aktif, dalam jadwal | `COMPLETED` | Tidak berubah. |
| `PAID` | Jadwal berakhir | Belum diambil | Tetap `PAID` + peringatan waktu lewat | Tidak berubah. |

`COMPLETED` dan `CANCELLED` bersifat terminal untuk tindakan pengguna pada MVP ini. `EXPIRED` dan `FAILED` terdapat pada inventaris status, tetapi mekanisme pembentukannya belum menjadi alur aktif yang disepakati. Jangan menambahkan perpindahan otomatis ke status tersebut hanya karena labelnya tersedia.

**Reservasi pending:** baseline saat ini belum memiliki masa kedaluwarsa otomatis. Jadwal yang berakhir menutup pemesanan/pembayaran baru, tetapi tidak otomatis mengembalikan reservasi pending. Kondisi ini dapat diterima untuk demo terkontrol; kebijakan batas reservasi wajib diputuskan sebelum pilot operasional.

**Contoh konsisten:** stok tersedia 4; mahasiswa memesan 2 porsi dengan harga Rp9.000; total Rp18.000; stok tersedia menjadi 2; bayar simulasi menampilkan kode; pengambilan membuat status selesai tanpa mengubah stok lagi. Jika dibatalkan sebelum bayar, stok tersedia kembali 4.

## 7. Data produk dan validasi

### 7.1 Form penawaran

| Data | Aturan |
|---|---|
| Nama makanan | Wajib, 2–100 karakter. |
| Deskripsi | Wajib, 5–1.000 karakter. |
| Jumlah porsi awal | Bilangan bulat 1–1.000. |
| Harga normal | Bilangan bulat rupiah 1–1.000.000. |
| Harga surplus | Bilangan bulat rupiah 1–1.000.000; harus lebih rendah daripada harga normal. |
| Mulai pengambilan | Wajib; waktu valid. Tidak wajib berada di masa depan bila pengambilan memang sudah berlangsung. |
| Batas pengambilan | Wajib; setelah waktu mulai dan setelah waktu server saat penerbitan. |
| Foto | Opsional; URL HTTPS. Gagal memuat foto menampilkan ilustrasi pengganti. |
| Pernyataan kelayakan | Wajib dikonfirmasi sebelum penerbitan. |

### 7.2 Objek konseptual

| Objek | Data utama dan aturan |
|---|---|
| Akun | ID, email, peran, dan hubungan dengan kantin untuk penjual. Kata sandi tidak disimpan sebagai teks biasa. |
| Kantin | ID, nama, lokasi, penanggung jawab, status aktif/nonaktif. |
| Penawaran | ID kantin, informasi makanan, harga, stok awal/tersedia, jadwal, status, dan pernyataan penjual. |
| Pesanan | ID mahasiswa, penawaran/kantin, jumlah, snapshot harga serta jadwal, total, status, dan waktu perubahan penting. |
| Pembayaran simulasi | Hubungan ke pesanan, status, dan referensi untuk mencegah pemrosesan ganda. Tidak menyimpan data kartu atau rekening. |
| Pengambilan | Kode unik per pesanan, waktu digunakan, dan penjual yang memverifikasi. Kode tidak boleh muncul dalam data publik. |
| Favorit lokal | Daftar ID penawaran pada perangkat; tidak disinkronkan ke akun dalam MVP. |

Schema database, endpoint, dan pilihan framework merupakan dokumen teknis berikutnya. Persyaratan integritas data di atas tetap berlaku terlepas dari implementasi yang dipilih.

## 8. Acuan desain dan inventaris layar

Desain menggunakan hijau tua `#244D38`, aksen lime `#D9ECA0`, latar krem `#FAF9F6`, serta teks utama `#243B2E`. Navigasi mahasiswa: **Jelajahi, Tersimpan, Pesanan, Akun saya**. Portal penjual: **Ringkasan, Penawaran, Pesanan, Panduan**. Portal admin: **Ringkasan, Kantin, Transaksi, Panduan**.

Inventaris yang menjadi acuan adalah **39 layar/kondisi**, terdiri dari 20 mahasiswa, 11 penjual, dan 8 admin. Jumlah ini tidak berarti 39 fitur atau 39 halaman terpisah dalam implementasi; beberapa merupakan dialog atau keadaan dari halaman yang sama.

### Mahasiswa

| ID | Layar / kondisi | Kebutuhan terkait |
|---|---|---|
| M01 | Masuk mahasiswa | AUTH-01 |
| M02 | Katalog | CAT-01, CAT-02 |
| M03 | Detail makanan | CAT-01 |
| M04 | Checkout / buat pesanan | ORD-01 |
| M05 | Menunggu pembayaran | PAY-01, ORD-02 |
| M06 | Konfirmasi pembayaran simulasi | PAY-01 |
| M07 | Siap diambil dan kode | PICK-01, ORD-02 |
| M08 | Sudah diambil | PICK-01 |
| M09 | Konfirmasi pembatalan | ORD-03 |
| M10 | Pesanan dibatalkan | ORD-03 |
| M11 | Makanan tersimpan | FAV-01 |
| M12 | Akun saya | AUTH-01 |
| M13 | Hasil pencarian | CAT-02 |
| M14 | Kondisi kosong | CAT-01, CAT-02 |
| M15 | Gagal memuat katalog | CAT-01 |
| M16 | Penawaran tidak tersedia | CAT-01, ORD-01 |
| M17 | Cara kerja | HELP-01 |
| M18 | Batas pengambilan lewat | PICK-01 |
| M19 | Login gagal | AUTH-01 |
| M20 | Daftar pesanan | ORD-02 |

### Penjual dan admin

| ID | Layar / kondisi | Kebutuhan terkait |
|---|---|---|
| S01 | Masuk penjual | AUTH-01 |
| S02 | Ringkasan penjual | SELL-02 |
| S03 | Daftar penawaran | SELL-01 |
| S04 | Tambah penawaran | SELL-01 |
| S05 | Detail penawaran | SELL-01 |
| S06 | Pesanan mahasiswa | SELL-02 |
| S07 | Verifikasi pengambilan | PICK-01 |
| S08 | Pengambilan berhasil | PICK-01 |
| S09 | Panduan penjual | HELP-01 |
| S10 | Validasi penawaran | SELL-01 |
| S11 | Kantin nonaktif | SELL-01, ADM-02 |
| A01 | Masuk admin | AUTH-01 |
| A02 | Ringkasan admin | ADM-01 |
| A03 | Daftar transaksi | ADM-01 |
| A04 | Daftar kantin | ADM-02 |
| A05 | Konfirmasi nonaktivasi | ADM-02 |
| A06 | Status kantin diperbarui | ADM-02 |
| A07 | Konfirmasi aktivasi | ADM-02 |
| A08 | Panduan admin | HELP-01 |

### Penyelarasan desain sebelum implementasi

- Pratinjau saat ini memakai label **“Di bawah 10 ribu”** dan **“Diskon 50%”**; inventaris kebutuhan memakai **Rp10.000 ke bawah** dan **minimal 40%**. Draf PRD memilih aturan inventaris sebagai usulan final. Label dan perilaku UI harus disamakan setelah keputusan D01.
- Pilihan urutan katalog tercantum dalam kebutuhan, tetapi belum terlihat pada pratinjau terbaru. Lengkapi desainnya jika CAT-02 dipertahankan pada rilis.
- Beberapa pencarian, filter, dan formulir dalam pratinjau hanya memperagakan keadaan contoh; perilaku implementasi harus mengikuti kriteria penerimaan, bukan menyalin logika pratinjau.
- Tambahkan keadaan loading, pengiriman sedang berlangsung, sesi habis, kegagalan simpan/bayar/verifikasi, stok berubah saat checkout, dan hasil permintaan yang belum pasti. Keadaan ini tidak seluruhnya menjadi layar tersendiri dalam inventaris 39.
- Samakan ID, jumlah, total, serta kode antar layar dalam satu skenario. Kode yang sama pada beberapa data contoh harus diganti kode unik ketika implementasi.
- Tetapkan periode metrik secara eksplisit: stok/penawaran aktif adalah kondisi saat ini; jumlah pengguna adalah total terdaftar; porsi dan nilai selesai memakai periode yang tertulis, misalnya hari ini dalam WIB. Label “pendapatan” tidak digunakan untuk nilai simulasi.

## 9. Kebutuhan kualitas

Target berikut merupakan persyaratan implementasi, bukan hasil pengujian aplikasi yang sudah tercapai.

| Area | Persyaratan penerimaan |
|---|---|
| Keterbacaan | Harga, status, stok, dan jadwal tetap terbaca pada lebar mobile 320–412 px. Warna status selalu disertai teks. |
| Interaksi | Target sentuh penting minimal 44 × 44 px; fokus keyboard terlihat; semua kolom memiliki label dan pesan kesalahan yang terkait. |
| Kontras | Target kontras teks isi minimal 4,5:1 terhadap latarnya. Ikon dekoratif tidak menjadi satu-satunya penjelas tindakan. |
| Responsif | Portal dapat digunakan pada desktop 1.024 px ke atas; ukuran lebih kecil tetap menyediakan akses ke isi tabel melalui reflow atau gulir tabel. |
| Kinerja | Usulan target: katalog awal siap digunakan dalam 3 detik pada kondisi uji yang disepakati; respons tindakan inti p95 maksimal 2 detik pada 20 pengguna serentak. Perangkat, jaringan, dan dataset uji harus dicatat. |
| Konsistensi | Total, stok, status, serta hak akses ditentukan server. Waktu perangkat tidak menjadi sumber otoritas untuk transaksi. |
| Ketahanan | Retry tidak menggandakan efek; respons tidak pasti ditangani dengan pembacaan ulang status. Kegagalan foto tidak menggagalkan pemesanan. |
| Privasi | Katalog tidak membocorkan email mahasiswa, kode pengambilan, token sesi, atau rincian pesanan privat. Jangan mencatat kata sandi/kode pengambilan dalam log diagnostik biasa. |
| Keamanan akses | Sesi, pembatasan peran, kepemilikan objek, dan pembatasan percobaan login/kode diverifikasi pada layanan server. Komunikasi produksi menggunakan koneksi terenkripsi. |
| Kejelasan demo | Data contoh dan pembayaran simulasi ditandai. Kegagalan layanan tidak boleh diam-diam diganti transaksi palsu yang tampak berhasil. |

Daftar dasar saat ini dibatasi hingga 100 pesanan mahasiswa, 20 pesanan penjual, 100 transaksi admin, dan 100 kantin, tanpa paginasi. Batas ini adalah keterbatasan yang harus terlihat/terdokumentasi untuk demo; mekanisme akses data lebih lama harus diputuskan sebelum pilot yang dapat melampaui batas tersebut.

## 10. Rencana validasi dan penerimaan rilis

### 10.1 Skenario uji prioritas

| ID | Skenario | Bukti lulus |
|---|---|---|
| UAT-01 | Tamu membuka katalog lalu mencoba memesan. | Detail dapat dibaca; pemesanan meminta login mahasiswa. |
| UAT-02 | Mahasiswa memesan 2 porsi × Rp9.000. | Total Rp18.000, stok berkurang 2, status pending, belum ada kode. |
| UAT-03 | Dua mahasiswa memesan stok terakhir secara bersamaan. | Total alokasi tidak melebihi stok; permintaan yang tidak cukup ditolak utuh. |
| UAT-04 | Mahasiswa membayar simulasi dan mengulang permintaan. | Satu transisi ke `PAID`, satu referensi pembayaran, kode konsisten. |
| UAT-05 | Pembatalan pending diulang atau bersaing dengan pembayaran. | Hanya satu transisi berhasil; stok tidak dikembalikan dua kali. |
| UAT-06 | Penjual memasukkan kode salah, kode pesanan lain, atau kode yang sudah dipakai. | Verifikasi ditolak dan metrik tidak bertambah. |
| UAT-07 | Penjual memverifikasi kode benar dalam jadwal. | Pesanan selesai; porsi dihitung sekali; stok tidak dikurangi ulang. |
| UAT-08 | Verifikasi sebelum mulai atau pada/setelah batas akhir. | Ditolak; pesanan dibayar yang lewat waktu menampilkan arahan yang benar. |
| UAT-09 | Mahasiswa/penjual mencoba data milik pengguna/kantin lain. | Akses ditolak server tanpa kebocoran informasi privat. |
| UAT-10 | Admin menonaktifkan lalu mengaktifkan kantin. | Dampak sesuai konfirmasi; pembatalan pending tetap boleh; hanya penawaran valid muncul lagi. |
| UAT-11 | Harga surplus ≥ harga normal atau batas ambil tidak valid. | Form menampilkan kesalahan yang tepat; tidak ada penawaran baru. |
| UAT-12 | Jaringan gagal saat pembayaran atau verifikasi. | UI tidak mengklaim gagal/berhasil secara keliru; status diperiksa sebelum retry. |
| UAT-13 | Perangkat kecil, navigasi keyboard, kondisi kosong dan error. | Isi utama dan tindakan tetap terbaca serta dapat digunakan. |

### 10.2 Gerbang penyelesaian

1. **Rancangan produk:** ruang lingkup P0/P1 dan keputusan D01–D07 ditinjau; pemilik keputusan ditetapkan.
2. **Desain siap implementasi:** 39 layar/kondisi dipetakan ke kebutuhan; ketidaksesuaian filter, status, metrik, dan keadaan tambahan diselesaikan.
3. **MVP internal:** seluruh P0 dan UAT prioritas lulus menggunakan data uji, termasuk konkurensi, retry, dan pembatasan akses.
4. **Uji pengguna:** hasil tugas dicatat, hambatan utama diperbaiki, dan target keberhasilan dievaluasi.
5. **Pilot terbatas:** kebijakan reservasi, penanganan pesanan bermasalah, penyediaan akun, dan batas daftar telah memiliki keputusan operasional.

Jadwal kalender dan estimasi pengerjaan belum ditetapkan karena kapasitas tim serta pilihan platform implementasi belum dikunci.

## 11. Risiko dan keputusan terbuka

| ID | Keputusan / risiko | Usulan baseline draf | Perlu diselesaikan oleh / sebelum |
|---|---|---|---|
| D01 | Filter pada mockup dan inventaris berbeda. | Rp10.000 ke bawah dan diskon minimal 40%; samakan label dan perilaku. | Pemilik produk + desainer / finalisasi desain. |
| D02 | Reservasi pending dapat menahan stok tanpa batas. | Demo mengikuti baseline tanpa kedaluwarsa otomatis. Tentukan TTL, pemicu pengembalian, dan pesan pengguna untuk pilot. | Pemilik produk + teknis + perwakilan kantin / pilot. |
| D03 | Nonaktivasi kantin juga memblokir pengambilan pesanan yang sudah dibayar. | Pertahankan perilaku dasar dengan konfirmasi jelas untuk demo; evaluasi apakah pesanan lama perlu pengecualian. | Pemilik produk + operasional kampus / pilot. |
| D04 | Pesanan `PAID` yang terlambat tidak mempunyai alur penyelesaian otomatis. | Tampilkan peringatan dan arahan menghubungi kantin; tetapkan penanggung jawab, kanal bantuan, serta cara menutup kasus. | Operasional kampus + pemilik produk / pilot. |
| D05 | Akun perlu tersedia tanpa fitur registrasi. | Akun uji disiapkan tim dengan peran tetap. Tetapkan cara distribusi dan pemulihan akses. | Pengelola akses / uji pengguna. |
| D06 | Target Android belum menentukan cara implementasi dan distribusi. | Pertahankan UX mahasiswa untuk Android; pilih teknologi setelah desain dan batas perangkat disepakati. | Pemilik produk + teknis / perencanaan kode. |
| D07 | Batas daftar dan periode metrik belum cukup jelas untuk penggunaan berkelanjutan. | Jelaskan batas demo dan definisi periode; tentukan paginasi/akses riwayat jika pilot melampaui batas. | Pemilik produk + teknis / pilot. |
| D08 | Kelengkapan dan kelayakan informasi makanan bergantung pada penjual. | Wajib deskripsi, jadwal, dan pernyataan penjual; sepakati panduan operasional kantin. | Perwakilan kantin + operasional kampus / pilot. |
| D09 | Kebijakan penyimpanan data pengguna belum ditetapkan. | Tentukan data yang diperlukan, akses, lama simpan, serta prosedur penghapusan sebelum menggunakan data peserta nyata. | Pemilik produk + pengelola kampus / pengumpulan data nyata. |

Belum ada keputusan pada tabel ini yang dianggap disetujui hanya karena tercantum di dalam PRD.

## 12. Referensi kerja dan status dokumen

Dasar penyusunan:

- Arahan pengguna: selesaikan desain terlebih dahulu, kode aplikasi dibuat terpisah.
- Inventaris kebutuhan dan aturan bisnis pada [rescuebite-content.json](C:/Users/Rifqi/Documents/Codex/2026-10-07/rescuebite-web-android/work/rescuebite-content.json), berdasarkan pemeriksaan proyek RescueBite sebelumnya. Dokumen ini tidak melakukan audit ulang seluruh kode sumber.
- Pratinjau desain mahasiswa, penjual, dan admin yang telah ditampilkan pada percakapan; inventaris terbaru memuat M01–M20, S01–S11, A01–A08.
- Pemeriksaan pratinjau mencakup 39 keadaan pada dua ukuran tampilan dan beberapa alur utama. Pemeriksaan tersebut memvalidasi pratinjau, bukan implementasi server, APK, kinerja, atau keamanan produk.

Perbedaan dari inventaris awal: satu halaman sampul tidak dihitung sebagai layar produk; M20 (daftar pesanan mahasiswa) ditambahkan sehingga total desain tetap 39. Data contoh pada mockup tidak digunakan sebagai bukti adopsi, pendapatan, atau dampak lingkungan.

**Langkah berikutnya:** tinjau keputusan terbuka dan cakupan P0/P1, selaraskan desain, lalu turunkan PRD ini menjadi backlog implementasi dan spesifikasi teknis pada pekerjaan terpisah.

