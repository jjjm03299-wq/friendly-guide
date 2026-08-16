const express = require('express');

const {
  default: makeWASocket,
  useMultiFileAuthState
} = require('@whiskeysockets/baileys');

const app = express();

app.use(express.json());

const PORT = Number(process.env.PORT) || 5900;

let sock = null;
let authState = null;

async function startBaileys() {
  const { state, saveCreds } =
    await useMultiFileAuthState('./auth_info');

  authState = state;

  sock = makeWASocket({
    auth: state,
    printQRInTerminal: false
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', ({
    connection,
    lastDisconnect
  }) => {
    console.log('Baileys connection:', connection);

    if (connection === 'close') {
      console.log(
        'Baileys closed:',
        lastDisconnect?.error?.message || 'unknown'
      );

      sock = null;
    }

    if (connection === 'open') {
      console.log('Baileys connected.');
    }
  });
}

app.get('/health', (req, res) => {
  res.json({
    server: true,
    port: PORT,
    baileys: !!sock,
    registered: authState?.creds?.registered || false
  });
});

app.post('/pair', async (req, res) => {
  try {
    if (!sock) {
      return res.status(503).json({
        error: 'Baileys connection is not ready'
      });
    }

    if (authState?.creds?.registered) {
      return res.json({
        message: 'Already logged in'
      });
    }

    const phone = String(req.body.phone || '')
      .replace(/\D/g, '');

    if (phone.length < 8 || phone.length > 15) {
      return res.status(400).json({
        error: 'Invalid phone number'
      });
    }

    console.log(
      `Requesting pairing code for ${phone}`
    );

    const pairingCode =
      await sock.requestPairingCode(phone);

    res.json({
      pairingCode
    });

  } catch (err) {
    console.error('Pairing error:', err);

    res.status(500).json({
      error: err?.message || String(err)
    });
  }
});

startBaileys()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(
        `Baileys API listening on port ${PORT}`
      );
    });
  })
  .catch(err => {
    console.error(
      'Failed to start Baileys:',
      err
    );

    process.exit(1);
  });
