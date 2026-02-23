require('dotenv').config();

const makeWASocket = require('@whiskeysockets/baileys').default;
const {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion
} = require('@whiskeysockets/baileys');

const qrcode                = require('qrcode-terminal');
const pino                  = require('pino');
const { processarMensagem } = require('./conversa');
const { definirSocket }     = require('./whatsapp');

// Nome da instância — mude para identificar cada barbearia no PM2
// Pode vir do .env: process.env.INSTANCIA_NOME || 'barbearia'
const INSTANCIA = process.env.INSTANCIA_NOME || 'barbearia';

async function iniciarBot() {
  // Cada instância tem sua própria pasta de sessão
  // Ex.: sessao-barbearia-alpha/   sessao-barbearia-beta/
  const { state, saveCreds } = await useMultiFileAuthState(`sessao-${INSTANCIA}`);
  const { version }          = await fetchLatestBaileysVersion();

  console.log(`[${INSTANCIA}] Protocolo WhatsApp Web v${version.join('.')}`);

  const sock = makeWASocket({
    version,
    auth:   state,
    logger: pino({ level: 'silent' }),
  });

  definirSocket(sock);
  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      console.log(`\n[${INSTANCIA}] Escaneie o QR Code com o WhatsApp da barbearia:\n`);
      qrcode.generate(qr, { small: true });
    }

    if (connection === 'open') {
      console.log(`[${INSTANCIA}] ✅ Conectado!`);
    }

    if (connection === 'close') {
      const motivo    = lastDisconnect?.error?.output?.statusCode;
      const foiLogout = motivo === DisconnectReason.loggedOut;

      if (foiLogout) {
        console.log(`[${INSTANCIA}] ❌ Logout. Delete a pasta sessao-${INSTANCIA}/ e reinicie.`);
      } else {
        console.log(`[${INSTANCIA}] ⚠️ Reconectando em 5s...`);
        setTimeout(iniciarBot, 5000);
      }
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;

    for (const msg of messages) {
      if (!msg.message || msg.key.fromMe) return;
      const numero = msg.key.remoteJid;
      if (numero.endsWith('@g.us')) return;

      // JID do número do bot — identifica qual barbearia está atendendo
      const numeroDoBot = sock.user.id;

      const texto =
        msg.message.conversation ||
        msg.message.extendedTextMessage?.text || '';

      console.log(`[${INSTANCIA}] Mensagem de ${numero}: ${texto || '(não-texto)'}`);
      await processarMensagem(numero, texto || '👋', numeroDoBot);
    }
  });
}

iniciarBot();
