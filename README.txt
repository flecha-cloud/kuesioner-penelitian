KUESIONER PENELITIAN - BPS PROVINSI BANTEN

Proyek Cloudflare Workers + D1.

Langkah awal:
1. Baca PANDUAN-CLOUDFLARE.txt.
2. Jalankan sql/schema.sql pada database D1 baru satu kali.
3. Atur secrets EXPORT_PASSWORD dan ADMIN_SESSION_SECRET di Cloudflare.
4. Deploy menggunakan Wrangler.

Halaman responden: /
Halaman admin: /admin-download
SQL database: sql/schema.sql
Backup otomatis: .github/workflows/d1-backup.yml (memerlukan GitHub repository secrets).

Jangan commit secret, data responden, atau file backup ke repository publik.
