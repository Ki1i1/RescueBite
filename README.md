# RescueBite — MVP web dan Android

Implementasi berdasarkan PRD v0.1: backend bersama, portal admin/penjual, web mahasiswa, dan aplikasi Android Flutter. Seluruh pembayaran dalam rilis ini adalah **simulasi tanpa uang nyata**.

## Menjalankan pada komputer ini

Konfigurasi lokal dan database terpisah sudah dibuat. Dari direktori `app`:

```powershell
npm run build
npm run dev
```

Biarkan terminal berjalan. `Ctrl+C` menghentikan ketiga layanan.

| Akses | Alamat |
|---|---|
| Penjual | http://localhost:5175/?role=seller |
| Admin | http://localhost:5175/?role=admin |
| Mahasiswa | http://localhost:5174 |
| Dokumentasi API | http://localhost:3100/docs |

Akun berikut hanya untuk database demo lokal:

| Peran | Email | Kata sandi |
|---|---|---|
| Admin | admin@rescuebite.id | admin123 |
| Penjual | seller@rescuebite.id | seller123 |
| Mahasiswa | student@rescuebite.id | student123 |

Penawaran seed berakhir tiga jam setelah pertama dibuat. Jika katalog kosong, masuk sebagai penjual dan terbitkan penawaran dengan jadwal baru. Menjalankan seed ulang tidak mengubah transaksi atau jadwal lama.

## Menambahkan akun penjual atau admin

1. Masuk ke portal admin, buka **Akun**, lalu klik **Tambah akun**.
2. Pilih **Penjual** atau **Admin**. Isi email yang belum terdaftar dan kata sandi awal minimal 12 karakter.
3. Untuk penjual, masukkan nama dan lokasi kantin. Kantin aktif dibuat bersamaan dengan akun.
4. Klik **Buat akun**. Pemilik akun dapat langsung masuk melalui portal sesuai perannya. Berikan kata sandi awal secara pribadi.

Akun admin baru memiliki hak admin penuh, termasuk membuat akun admin lain.

## Fitur yang tersedia

**Penjual:** login sesuai peran, ringkasan hari ini WIB, penawaran milik kantin, form penerbitan dengan validasi harga/stok/jadwal/kelayakan, detail penawaran, pencarian dan filter pesanan, detail transaksi, verifikasi kode pengambilan, dan panduan.

**Admin:** login khusus admin, ringkasan lintas kantin, pencarian kantin/transaksi, detail transaksi, aktivasi dan nonaktivasi kantin dengan konfirmasi, serta pembuatan akun admin dan penjual. Kantin nonaktif diblokir di server untuk menerbitkan, menerima pesanan, membayar, serta memverifikasi pengambilan.

**Mahasiswa web dan Android:** katalog, pencarian, filter bujet/diskon, pengurutan, detail makanan, favorit lokal, login, pemesanan maksimal lima porsi, Midtrans Sandbox atau simulasi lokal, pembatalan pesanan sesuai status pembayaran, riwayat dan kode pengambilan. Android memakai antarmuka Flutter dan API yang sama dengan web. Favorit Android disimpan di perangkat. Masuk kembali setelah aplikasi ditutup sepenuhnya.

**Integritas transaksi:** reservasi stok atomik; retry checkout dengan kunci yang sama mengembalikan pesanan yang sama; kode pengambilan unik; snapshot nama/harga/jadwal; pembayaran dan pembatalan tidak dapat berhasil bersamaan; pengambilan hanya dalam jadwal; hak akses dan kepemilikan objek diperiksa server; token sesi dicabut saat logout berhasil terhubung ke server; pembatasan percobaan login dan kode.

## Instalasi baru

Prasyarat: Node.js 24+, npm, PostgreSQL, serta dua database terpisah untuk pengembangan dan tes.

```powershell
node scripts/prepare-local.cjs
npm run install:all
```

Isi `backend/.env` dengan koneksi PostgreSQL lokal Anda, lalu buat database yang disebut pada `DATABASE_URL` dan `TEST_DATABASE_URL`. Jangan menggunakan database produksi untuk seed atau tes. Skrip persiapan hanya membuat konfigurasi; tidak membaca kredensial proyek lain.

```powershell
# Hentikan backend jika Prisma engine sedang digunakan.
cd backend
npx prisma generate
cd ..
npm run db:setup
npm run build
npm run dev
```

`db:setup` menerapkan migrasi dan menambahkan akun/penawaran demo secara idempoten, hanya untuk host database lokal. Untuk migrasi tanpa seed: `node scripts/database.cjs migrate`.

## Pembayaran Midtrans Sandbox

Midtrans tersedia untuk transaksi uji melalui Snap. Pembayaran berlangsung di halaman Midtrans Sandbox dan kode pengambilan baru muncul sesudah backend mengonfirmasi status ke Midtrans.

1. Buka dashboard Midtrans pada lingkungan **Sandbox**, lalu salin **Server Key** dari **Settings → Access Keys → General Credentials → Payment**. Pada **Generate server key**, beri akses **Snap Checkout: Write** dan **Core API: Read**. Simpan key hanya di `backend/.env`. Jangan menaruhnya di kode web, Flutter, atau repositori. [Panduan Access Keys](https://docs.midtrans.com/docs/access-keys)
2. Atur variabel berikut di `backend/.env`, lalu restart terminal `npm.cmd run dev`. Gunakan alamat web yang sama dengan alamat yang Anda buka di browser.

   ```dotenv
   PAYMENT_PROVIDER=midtrans
   MIDTRANS_SANDBOX_SERVER_KEY=ISI_SERVER_KEY_SANDBOX_ANDA
   STUDENT_WEB_URL=http://127.0.0.1:5174
   ```

3. Login sebagai mahasiswa dan buat pesanan baru. Di **Pesanan**, buka checkout Midtrans Sandbox, selesaikan pembayaran uji, lalu kembali dan pilih **Cek status pembayaran**. Pada Flutter, Snap dibuka di browser Android. Pilihan uji mencakup kartu dan virtual account bank yang aktif untuk akun Sandbox Anda. [Metode pembayaran uji Midtrans](https://docs.midtrans.com/docs/testing-payment-on-sandbox)

Pemeriksaan status dari akun mahasiswa dapat dipakai di localhost tanpa webhook publik. Status pada URL kembalinya Snap tidak dipakai sebagai konfirmasi pembayaran. Sebelum halaman Snap dibuka, pembatalan tersedia seperti biasanya. Setelah checkout diterbitkan, pengembalian stok mengikuti status yang telah dikonfirmasi server. Jika pelanggan menutup Snap sebelum memilih metode, Midtrans dapat belum memiliki transaksi untuk diperiksa. Dalam kondisi itu status dan stok tetap tertahan. [Panduan Snap](https://docs.midtrans.com/docs/snap-snap-integration-guide)

Pengaturan ini berlaku untuk pesanan baru. Pesanan lama tetap mengikuti metode awalnya. Untuk kembali ke simulasi lokal, gunakan `PAYMENT_PROVIDER=mock` dan `MOCK_PAYMENTS_ENABLED=true`.

## Android Flutter di emulator

Proyek Flutter berada di `flutter_student/`. Buka folder tersebut di IDE, dengan `lib/main.dart` sebagai titik masuk. Proyek ini memakai Flutter 3.47.7, Dart 3.13.5, SDK Android 36, dan Java 17 atau lebih baru.

Biarkan terminal backend RescueBite tetap berjalan (`npm.cmd run dev` dari folder utama). Di terminal kedua, dari folder utama, jalankan:

```powershell
flutter emulators
flutter emulators --launch flutter_emulator
cd flutter_student
flutter pub get
flutter devices
flutter run -d emulator-5554
```

Jika emulator sudah terbuka, lewati langkah `--launch`. Ganti `emulator-5554` dengan ID Android dari `flutter devices` bila berbeda. Tekan `r` saat `flutter run` berjalan untuk hot reload atau `q` untuk mengakhiri sesi debug.

Aplikasi debug otomatis memakai `http://10.0.2.2:3100/api`. Di Android Emulator, `10.0.2.2` menuju loopback komputer yang menjalankan server. Gunakan akun mahasiswa yang sama seperti web. Jika emulator berjalan tetapi katalog gagal dimuat, cek terlebih dahulu bahwa `http://127.0.0.1:3100/api/mobile/offers` terbuka di komputer.

Untuk ponsel Android lewat USB debugging, gunakan `adb reverse tcp:3100 tcp:3100`, lalu jalankan `flutter run -d <ID-perangkat> --dart-define=RESCUEBITE_API_URL=http://127.0.0.1:3100/api`. Build di luar debug memerlukan alamat API HTTPS; distribusi publik memerlukan kunci penandatanganan aplikasi.

Pemeriksaan Flutter dijalankan dari `flutter_student/` dengan `flutter analyze` dan `flutter test`. Untuk membangun APK debug khusus emulator x86_64, jalankan `flutter build apk --debug --target-platform android-x64`. Hasilnya ada di `build/app/outputs/flutter-apk/app-debug.apk`.

Panduan resmi: [Flutter untuk Android](https://docs.flutter.dev/platform-integration/android/setup) dan [alamat jaringan Android Emulator](https://developer.android.com/studio/run/emulator-networking-address).

## Pengujian

```powershell
npm test
```

Tes memakai `TEST_DATABASE_URL` dengan nama database mengandung `_test_`, menerapkan migrasi, dan membuat/menghapus data uji miliknya. Jangan menjalankan beberapa suite terhadap database tes yang sama secara bersamaan.

Browser smoke memakai Playwright (jalankan `npm install --no-save playwright` dan `npx playwright install chromium` jika browser Playwright belum tersedia). Jalankan tiga server terlebih dahulu, lalu `npm run test:browser`. Opsional: `PLAYWRIGHT_MODULE` dan `BROWSER_PATH` untuk instalasi Playwright/browser yang sudah tersedia. Tes ini membuat transaksi simulasi berlabel `Nasi uji alur ...` pada database demo, termasuk menyimulasikan respons checkout terputus. Bukti hasil dan screenshot ada di `qa/` setelah dijalankan.

## Batas rilis MVP internal

- Belum dihosting publik. Endpoint produksi, domain, TLS, backup, pemantauan, dan secret produksi belum dikonfigurasi.
- Tidak ada pembayaran uang nyata, QRIS, refund, pendaftaran mandiri, reset kata sandi, edit/hapus penawaran, atau pengubahan akun yang sudah ada; sesuai ruang lingkup PRD.
- Reservasi pending belum memiliki TTL otomatis. Pembatalan pending mengembalikan stok, termasuk saat kantin nonaktif atau jadwal berakhir. Pesanan PAID yang lewat jadwal tetap tercatat dan meminta mahasiswa menghubungi kantin.
- Daftar menampilkan hingga 20 pesanan penjual, 100 pesanan mahasiswa, 100 transaksi dan 100 kantin admin. Belum ada paginasi riwayat lama.
- Rate limit tersimpan per proses server; deployment beberapa instance memerlukan penyimpanan bersama. Token berada di penyimpanan lokal antarmuka; logout offline hanya membersihkan perangkat, tidak dapat mencabut token di server sebelum token kedaluwarsa.
- Akun demonstrasi, pembayaran simulasi, kebijakan reservasi, akses riwayat, distribusi Android dan penyediaan akun mahasiswa harus diselesaikan sebelum pilot operasional.

## Struktur

- `backend/`: NestJS + Prisma/PostgreSQL, kontrol akses, transaksi dan migrasi.
- `seller-web/`: React/Vite untuk portal admin dan penjual.
- `mobile-web/`: React/Vite responsif untuk mahasiswa.
- `flutter_student/`: aplikasi Android berbasis Flutter. Folder `android/` di dalamnya mengatur build APK.
- `android/` di root: arsip implementasi WebView sebelumnya.
- `scripts/`: persiapan konfigurasi, migrasi/tes, dev runner, dan smoke test.
- `docs/IMPLEMENTATION.md`: bukti verifikasi dan keputusan implementasi.

