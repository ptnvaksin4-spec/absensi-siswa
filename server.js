const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
const fileUpload = require('express-fileupload');
const XLSX = require('xlsx');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Konfigurasi
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(fileUpload());
app.use(express.static('public'));
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Koneksi Database (nanti diganti pas di Render)
const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'absensi_db'
});

db.connect((err) => {
  if(err) console.log('Database error:', err);
  else console.log('Database terhubung!');
});

// DAFTAR KELAS SESUAI PERMINTAAN
const daftarKelas = [
  "X AKUNTANSI 1",
  "X AKUNTANSI 2",
  "XI AKUNTANSI 1",
  "XI AKUNTANSI 2",
  "XII AKUNTANSI 1",
  "XII AKUNTANSI 2"
];

// HALAMAN UTAMA
app.get('/', (req, res) => {
  res.render('index', { kelas: daftarKelas });
});

// HALAMAN DATA SISWA + IMPORT EXCEL
app.get('/siswa', (req, res) => {
  db.query('SELECT * FROM siswa ORDER BY kelas, nama', (err, hasil) => {
    res.render('siswa', { siswa: hasil, kelas: daftarKelas });
  });
});

// PROSES IMPORT EXCEL
app.post('/import-excel', (req, res) => {
  if(!req.files || Object.keys(req.files).length === 0) return res.redirect('/siswa?pesan=gagal');
  
  const file = req.files.file_excel;
  const workbook = XLSX.read(file.data, {type: 'buffer'});
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json(sheet, {header:1});

  // Lewati baris judul (baris pertama)
  for(let i=1; i<data.length; i++){
    const nis = data[i][0];
    const nama = data[i][1];
    const kelas = data[i][2];

    if(nis && nama && kelas){
      db.query('INSERT IGNORE INTO siswa (nis, nama, kelas) VALUES (?, ?, ?)', [nis, nama, kelas]);
    }
  }
  res.redirect('/siswa?pesan=berhasil');
});

// HALAMAN ABSENSI
app.get('/absensi', (req, res) => {
  const kelasPilih = req.query.kelas || '';
  const tanggal = req.query.tanggal || new Date().toISOString().split('T')[0];

  if(!kelasPilih) return res.render('absensi', { kelas: daftarKelas, siswa: [], tanggal });

  db.query('SELECT * FROM siswa WHERE kelas = ?', [kelasPilih], (err, siswa) => {
    db.query('SELECT siswa_nis, status FROM absensi WHERE kelas = ? AND tanggal = ?', [kelasPilih, tanggal], (err, dataAbsen) => {
      const dataMap = {};
      dataAbsen.forEach(a => dataMap[a.siswa_nis]=a.status);
      res.render('absensi', { kelas: daftarKelas, siswa, tanggal, kelasPilih, dataMap });
    });
  });
});

// SIMPAN ABSENSI
app.post('/simpan-absen', (req, res) => {
  const { kelas, tanggal, status } = req.body;
  db.query('DELETE FROM absensi WHERE kelas=? AND tanggal=?', [kelas, tanggal]);

  for(const nis in status){
    db.query('INSERT INTO absensi (siswa_nis, kelas, tanggal, status) VALUES (?, ?, ?, ?)', [nis, kelas, tanggal, status[nis]]);
  }
  res.redirect('/absensi?kelas='+kelas+'&tanggal='+tanggal+'&pesan=tersimpan');
});

// LAPORAN
app.get('/laporan', (req, res) => {
  db.query(`
    SELECT a.tanggal, s.nis, s.nama, s.kelas, a.status 
    FROM absensi a JOIN siswa s ON a.siswa_nis=s.nis 
    ORDER BY a.tanggal DESC, s.kelas
  `, (err, hasil) => {
    res.render('laporan', { laporan: hasil });
  });
});

// Buat Tabel Jika Belum Ada
db.query(`CREATE TABLE IF NOT EXISTS siswa (
  nis VARCHAR(20) PRIMARY KEY,
  nama VARCHAR(100) NOT NULL,
  kelas VARCHAR(50) NOT NULL
)`);

db.query(`CREATE TABLE IF NOT EXISTS absensi (
  id INT AUTO_INCREMENT PRIMARY KEY,
  siswa_nis VARCHAR(20),
  kelas VARCHAR(50),
  tanggal DATE,
  status ENUM('Hadir','Izin','Sakit','Alpa'),
  FOREIGN KEY (siswa_nis) REFERENCES siswa(nis)
)`);

app.listen(PORT, () => console.log('Jalan di port:', PORT));