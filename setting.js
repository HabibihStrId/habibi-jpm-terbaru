export const setting = {
  // Nama bot yang tampil di menu & log
  botName: 'Habibi Jpm Terbaru',

  // Nomor Owner & Dev (format 628xxx tanpa + atau spasi)
  ownerNumber: '6285181576338',
  devNumber: '6285181576338',

  // Isi dengan nomor WhatsApp bot kalian (contoh: 6281234567890)
  // Wajib diisi jika menggunakan metode login 'pairing'
  botNumber: '628xxxxxx',

  // Metode login: 'qr' atau 'pairing'
  loginMethod: 'qr',

  // Daftar prefix yang didukung
  prefixes: ['.', '/', '!'],

  // ID Saluran WhatsApp (@newsletter) untuk fitur .swch
  // Pastikan nomor bot adalah pemilik atau admin di saluran tersebut
  channelId: '120363xxxxxx@newsletter',

  // Aktifkan tampilan quoted "centang biru" saat bot membalas pesan
  useVerifiedQuote: true,

  // Jeda pengiriman JPM & Pushkontak (dalam milidetik, default 3000ms = 3 detik)
  jpmDelayMs: 3000,
  pushkontakDelayMs: 3000,
};
