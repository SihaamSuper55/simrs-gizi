# SIMRS · Instalasi Gizi — RS ITS Kelas B (1)

Aplikasi web React untuk instalasi gizi: pasien & asuhan gizi, pesanan diet, menu & produksi, distribusi, stok bahan, dan laporan. Saat ini data operasional masih dikelola di peramban dan tersimpan di localStorage. Fondasi Supabase tersedia, tetapi aplikasi belum membaca atau menulis data operasional ke database.

## Menjalankan

```bash
npm install
npm run dev      # mode pengembangan, buka URL yang ditampilkan
npm run build    # menghasilkan dist/index.html (satu berkas mandiri)
```

## Supabase (prototipe)

- Salin `.env.example` menjadi `.env.local`, lalu isi URL proyek dan publishable key Supabase. Jangan masukkan secret/service-role key ke aplikasi browser.
- Jalankan `supabase/migrations/20261207161500_initial_schema.sql` melalui SQL Editor di dashboard Supabase.
- Skema awal ini hanya untuk data fiktif prototipe. Kebijakannya memberi semua pengguna terautentikasi akses baca/tulis penuh; jangan gunakan untuk data pasien nyata.
- Migrasi ini menyiapkan tabel dan RLS, tetapi belum memindahkan seed atau mengganti penyimpanan lokal aplikasi.

## Struktur

```
src/
  data/master.js     master RS, bangsal, jadwal, diet, bentuk, alergen, hidangan, resep, stok
  data/seed.js       isi awal: 24 pasien, 4 bangsal, riwayat 7 hari, stok & mutasi
  lib/logic.js       aturan turunan: porsi aktif, puasa, konflik alergi, status distribusi, kebutuhan bahan
  lib/tasks.js       daftar "Perlu tindak lanjut" per peran
  lib/export.js      ekspor CSV / unduhan berkas
  store.js           satu sumber data (zustand + persist), seluruh aksi & hak akses per peran
  components/        Shell (sidebar/header/filter), panel pasien & pesanan, form pesanan, modal, baki SVG
  pages/             Ringkasan, Pasien, Pesanan, Produksi, Distribusi, Stok, Laporan, Pengaturan
```

## Aturan penting

- Porsi aktif = pesanan **disetujui** dan bukan pada rentang puasa pasien. Draf, menunggu verifikasi, dibatalkan, dan versi yang digantikan tidak dihitung.
- Perubahan pesanan yang sudah disetujui membuat versi baru. Versi lama tetap dihitung sampai versi baru disetujui, lalu versi lama berstatus "digantikan" dan labelnya tidak berlaku. Bila produksi versi lama sudah dimulai, versi baru ditandai "perlu ditinjau ulang dapur".
- Konflik alergi (alergen pasien ada di menu) dan puasa aktif menahan pengiriman otomatis.
- Stok berkurang otomatis dari resep saat porsi mulai disiapkan. Bahan yang satuan resepnya tidak dapat dikonversi ke satuan stok tidak dihitung.
- Isi awal data disusun ulang otomatis bila tanggal layanan berganti. Untuk memuat ulang isi awal secara manual (pemeliharaan), jalankan `simrsGizi.muatUlangDataAwal()` dari konsol pengembang.
