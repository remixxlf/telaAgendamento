let socketWhatsApp = null;

function definirSocket(sock) {
  socketWhatsApp = sock;
}

/**
 * Envia uma mensagem de texto para um número.
 * @param {string} numero - JID do destinatário
 * @param {string} texto  - Mensagem (suporta *negrito* e _itálico_)
 */
async function enviarTexto(numero, texto) {
  if (!socketWhatsApp) {
    console.error('[WhatsApp] Socket não inicializado.');
    return;
  }
  try {
    await socketWhatsApp.sendMessage(numero, { text: texto });
  } catch (erro) {
    console.error('[WhatsApp] Erro ao enviar:', erro.message);
  }
}

module.exports = { definirSocket, enviarTexto };
