# Verifikasi RescueBite MVP

Diperiksa pada 19 November 2026. Rilis lokal ini mencakup portal penjual, portal admin, web responsif mahasiswa, backend PostgreSQL, serta APK debug Android hybrid.

| Pemeriksaan | Hasil |
| --- | --- |
| Backend, portal, dan web mahasiswa | Build berhasil. |
| Backend | 7 tes unit dan 23 tes integrasi HTTP dengan PostgreSQL lulus. Cakupan meliputi validasi dan isolasi peran, stok bersamaan, retry checkout, pembatalan dan pembayaran, pengambilan, status kantin, serta pencabutan sesi. |
| Alur web dengan backend lokal | Penjual menerbitkan penawaran. Mahasiswa menemukan makanan, memesan, dan membayar simulasi. Penjual memverifikasi pengambilan dan mahasiswa melihat status selesai. Admin menonaktifkan dan mengaktifkan kembali kantin. |
| Respons jaringan terputus | Checkout mengembalikan pesanan awal saat diulang. Pembayaran dan pengambilan membaca status dari server setelah respons terputus. Pesanan dan pengambilan hanya tercatat sekali. |
| Tampilan responsif | Katalog mahasiswa dan portal kedua peran diperiksa pada lebar 320, 390, 768, dan 1440 piksel tanpa halaman melebar secara horizontal. |
| APK Android debug | APK dikompilasi dan lint tidak melaporkan error. Bundel web diuji untuk login dan katalog melalui Chromium. |
| Android pada emulator/perangkat | Pengujian perangkat masih tertunda. Tidak ada perangkat yang tersambung dan emulator Windows tidak dapat menggunakan akselerasi perangkat keras di lingkungan ini. |

Laporan Playwright tersimpan di `qa/browser-result.json` dan `qa/responsive-result.json`. Screenshot alur web tersimpan di folder yang sama. `qa/android-bundled-web-preview.png` berasal dari browser desktop pada ukuran ponsel.

Pemanggilan ulang verifikasi dengan kode yang tepat pada pesanan yang sudah selesai mengembalikan status selesai yang sama. Sistem tetap menyimpan satu catatan pengambilan dan menghitung porsinya satu kali. Kode yang keliru ditolak.

Pembayaran tetap berupa simulasi. Untuk pilot, keputusan yang masih diperlukan mencakup waktu kedaluwarsa reservasi, penyediaan akun, akses ke riwayat lama, dan distribusi Android. Lihat `README.md` untuk langkah lokal dan pemasangan APK.
