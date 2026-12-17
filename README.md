# SIMRS · Instalasi Gizi — RS ITS Kelas B (1)

Aplikasi web React untuk instalasi gizi: pasien & asuhan gizi, pesanan diet, menu & produksi, distribusi, stok bahan, dan laporan. Data operasional dimuat dan disimpan melalui Supabase; aplikasi memerlukan koneksi internet dan tidak menggunakan fallback localStorage.

## Menjalankan

```bash
npm install
npm run dev      # mode pengembangan, buka URL yang ditampilkan
npm run build    # menghasilkan dist/index.html (satu berkas mandiri)
```

## Supabase (prototipe)

- Salin `.env.example` menjadi `.env.local`, lalu isi URL proyek dan publishable key Supabase. Jangan masukkan secret/service-role key ke aplikasi browser.
- Jalankan `supabase/migrations/20261207161500_initial_schema.sql` dan `supabase/migrations/20261208143000_online_store_rpc.sql` melalui SQL Editor di dashboard Supabase.
- Jalankan juga `supabase/migrations/20261217170000_user_profiles.sql`. Buat akun di Supabase Authentication, lalu tetapkan peran akun tersebut lewat SQL Editor. Aplikasi membaca peran dari `user_profiles`; akun tanpa profil peran tidak dapat membuka aplikasi.
- Contoh penetapan peran (ganti alamat email dan role dengan nilai yang sesuai):

  ```sql
  insert into public.user_profiles (id, role)
  select id, 'dietisien'
  from auth.users
  where email = 'dietisien@example.com'
  on conflict (id) do update set role = excluded.role;
  ```

- Role yang tersedia: `dietisien`, `dapur`, `distribusi`, dan `kepala`. Hanya admin melalui SQL Editor yang dapat membuat atau mengubah profil peran; akun biasa hanya dapat membaca profilnya sendiri.
- Untuk memuat metadata yang diperlukan aplikasi versi online, jalankan ulang importer seed dengan tanggal yang sama seperti sebelumnya. `upsert` mempertahankan satu salinan seed.
- Skema ini hanya untuk data fiktif prototipe. Peran dari `user_profiles` mengatur tampilan dan aksi di aplikasi, tetapi kebijakan RLS data operasional yang ada masih memberi semua pengguna terautentikasi akses baca/tulis penuh. Ini belum otorisasi server-side; jangan gunakan untuk data pasien nyata.
- Setelah login saat menjalankan `npm run dev`, seed fiktif dapat diimpor dari konsol browser. Pilih tanggal tetap agar impor ulang menghasilkan ID yang sama:

  ```js
  const { importSeedToSupabase } = await import('/src/lib/importSeed.js');
  await importSeedToSupabase('2026-12-08');
  ```

- Importer memakai `upsert` berdasarkan ID, tidak menghapus baris, dan aman dijalankan ulang dengan tanggal yang sama. Tanggal berbeda dapat membuat baris pesanan tambahan karena ID pesanan menyertakan tanggal; jangan dipakai untuk sinkronisasi data operasional.
- Store memuat data dari tabel Supabase setelah login dan menyimpan perubahan ke tabel terkait melalui satu transaksi RPC. Bila pemuatan atau penyimpanan gagal, aplikasi menampilkan error dan tidak beralih diam-diam ke data lokal.
- Halaman Pengaturan menampilkan hitungan dari query Supabase sebagai pemeriksaan koneksi. Data tabel adalah sumber aplikasi; tidak ada impor otomatis dari localStorage.

## Struktur

```
src/
  data/master.js     master RS, bangsal, jadwal, diet, bentuk, alergen, hidangan, resep, stok
  data/seed.js       isi awal: 24 pasien, 4 bangsal, riwayat 7 hari, stok & mutasi
  lib/logic.js       aturan turunan: porsi aktif, puasa, konflik alergi, status distribusi, kebutuhan bahan
  lib/tasks.js       daftar "Perlu tindak lanjut" per peran
  lib/export.js      ekspor CSV / unduhan berkas
  store.js           state UI, seluruh aksi & aturan alur aplikasi
  lib/onlineData.js  pemuatan dan penyimpanan data operasional dari Supabase
  components/        Shell (sidebar/header/filter), panel pasien & pesanan, form pesanan, modal, baki SVG
  pages/             Ringkasan, Pasien, Pesanan, Produksi, Distribusi, Stok, Laporan, Pengaturan
```

## Aturan penting

- Porsi aktif = pesanan **disetujui** dan bukan pada rentang puasa pasien. Draf, menunggu verifikasi, dibatalkan, dan versi yang digantikan tidak dihitung.
- Perubahan pesanan yang sudah disetujui membuat versi baru. Versi lama tetap dihitung sampai versi baru disetujui, lalu versi lama berstatus "digantikan" dan labelnya tidak berlaku. Bila produksi versi lama sudah dimulai, versi baru ditandai "perlu ditinjau ulang dapur".
- Konflik alergi (alergen pasien ada di menu) dan puasa aktif menahan pengiriman otomatis.
- Stok berkurang otomatis dari resep saat porsi mulai disiapkan. Bahan yang satuan resepnya tidak dapat dikonversi ke satuan stok tidak dihitung.
