const { enviarTexto }          = require('./whatsapp');
const { buscarBarbearia,
        horarioOcupado,
        criarAgendamento,
        horariosOcupadosNoDia,
        cancelarAgendamento }  = require('./supabase');

const HORARIOS_DISPONIVEIS = [
  '08:00','08:30','09:00','09:30','10:00','10:30','11:00','11:30',
  '13:00','13:30','14:00','14:30','15:00','15:30','16:00','16:30',
  '17:00','17:30','18:00'
];

// Estado das conversas em memória { numero: { etapa, dados, barbearia } }
const sessoes = {};

function obterSessao(numero) {
  if (!sessoes[numero]) sessoes[numero] = { etapa: 'aguardando', dados: {}, barbearia: null };
  return sessoes[numero];
}

function validarData(texto) {
  const match = texto.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const [, dd, mm, aaaa] = match;
  const data = new Date(`${aaaa}-${mm}-${dd}T00:00:00`);
  if (isNaN(data.getTime())) return null;
  const hoje = new Date(new Date().toLocaleDateString('en-US', {
    timeZone: 'America/Sao_Paulo'
  }));
  if (data < hoje) return null;
  return `${aaaa}-${mm}-${dd}`;
}

function validarHorario(texto) {
  const norm  = texto.trim().replace(/[hH]/g, ':');
  const match = norm.match(/^(\d{1,2})[:\s]?(\d{2})$/);
  if (!match) return null;
  const hora = `${String(match[1]).padStart(2, '0')}:${match[2]}`;
  return HORARIOS_DISPONIVEIS.includes(hora) ? hora : null;
}

/**
 * Ponto central de processamento da conversa.
 * @param {string} numero      - JID do cliente
 * @param {string} mensagem    - Texto recebido
 * @param {string} numeroDoBot - JID do bot (identifica a barbearia)
 */
async function processarMensagem(numero, mensagem, numeroDoBot) {
  const sessao = obterSessao(numero);
  const texto  = mensagem.trim().toLowerCase();

  // Identifica a barbearia na primeira mensagem e salva na sessão
  if (!sessao.barbearia) {
    sessao.barbearia = await buscarBarbearia(numeroDoBot);
    if (!sessao.barbearia) {
      await enviarTexto(numero,
        '❌ Este número não está configurado como barbearia.\n' +
        'Entre em contato com o administrador.'
      );
      return;
    }
  }

  const { id: barbeariaId, nome: nomeBarbearia } = sessao.barbearia;

  // ── ETAPA 0: Aguardando intenção ─────────────────────────────────
  if (sessao.etapa === 'aguardando') {
    const querMarcar = [
      'marcar','agendar','horário','horario',
      'oi','olá','ola','bom dia','boa tarde','boa noite'
    ].some(p => texto.includes(p));

    const querCancelar = [
      'cancelar','desmarcar','cancela',
      'quero cancelar','quero desmarcar','remover agendamento'
    ].some(p => texto.includes(p));

    if (querCancelar) {
      sessao.etapa = 'confirmando_cancelamento';
      await enviarTexto(numero,
        `❌ *${nomeBarbearia} — Cancelamento*\n\n` +
        'Vou buscar seu próximo agendamento.\n\n' +
        'Tem certeza que deseja cancelar?\n' +
        'Responda *SIM* para confirmar ou *NÃO* para manter.'
      );
      return;
    }

    if (querMarcar) {
      sessao.etapa = 'pedindo_nome';
      await enviarTexto(numero,
        `✂️ Olá! Bem-vindo à *${nomeBarbearia}*! 😊\n\n` +
        'Vou te ajudar a marcar seu horário.\n\n' +
        '*Qual é o seu nome?*'
      );
    } else {
      await enviarTexto(numero,
        `✂️ *${nomeBarbearia}*\n\n` +
        'Olá! Aqui estão as opções:\n\n' +
        '📅 Para *marcar* um horário:\n_"Quero marcar um horário"_\n\n' +
        '❌ Para *cancelar* um horário:\n_"Quero cancelar meu horário"_'
      );
    }
    return;
  }

  // ── ETAPA 1: Nome ─────────────────────────────────────────────────
  if (sessao.etapa === 'pedindo_nome') {
    if (mensagem.trim().length < 2) {
      await enviarTexto(numero, 'Por favor, informe um nome válido. 😊');
      return;
    }
    sessao.dados.cliente_nome = mensagem.trim()
      .split(' ')
      .map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
      .join(' ');

    sessao.etapa = 'pedindo_data';
    await enviarTexto(numero,
      `Ótimo, *${sessao.dados.cliente_nome}*! 👋\n\n` +
      '*Qual data você prefere?*\n' +
      'Formato: DD/MM/AAAA\n_Exemplo: 20/07/2025_'
    );
    return;
  }

  // ── ETAPA 2: Data ─────────────────────────────────────────────────
  if (sessao.etapa === 'pedindo_data') {
    const dataISO = validarData(mensagem.trim());
    if (!dataISO) {
      await enviarTexto(numero,
        '❌ Data inválida ou no passado.\n' +
        'Formato: *DD/MM/AAAA*\n_Exemplo: 20/07/2025_'
      );
      return;
    }
    sessao.dados.data = dataISO;

    const ocupados    = await horariosOcupadosNoDia(barbeariaId, dataISO);
    const disponiveis = HORARIOS_DISPONIVEIS.filter(h => !ocupados.includes(h));

    if (!disponiveis.length) {
      await enviarTexto(numero,
        '😕 Todos os horários deste dia já estão ocupados.\n' +
        'Por favor, escolha outra data:'
      );
      return;
    }

    sessao.etapa = 'pedindo_horario';
    await enviarTexto(numero,
      `📅 *${mensagem.trim()}* — horários disponíveis:\n\n` +
      disponiveis.join('  |  ') +
      '\n\n*Qual horário você prefere?*'
    );
    return;
  }

  // ── ETAPA 3: Horário ──────────────────────────────────────────────
  if (sessao.etapa === 'pedindo_horario') {
    const hora = validarHorario(mensagem);
    if (!hora) {
      await enviarTexto(numero,
        '❌ Horário inválido. Escolha um dos horários listados.\n_Exemplo: 14:30_'
      );
      return;
    }

    const ocupado = await horarioOcupado(barbeariaId, sessao.dados.data, hora);
    if (ocupado) {
      const ocupados    = await horariosOcupadosNoDia(barbeariaId, sessao.dados.data);
      const disponiveis = HORARIOS_DISPONIVEIS.filter(h => !ocupados.includes(h));
      await enviarTexto(numero,
        `😕 O horário *${hora}* já foi reservado.\n\n` +
        'Disponíveis:\n' +
        (disponiveis.length ? disponiveis.join('  |  ') : '_(nenhum)_') +
        '\n\n*Escolha outro horário:*'
      );
      return;
    }

    sessao.dados.hora = hora;
    sessao.etapa      = 'pedindo_servico';
    await enviarTexto(numero,
      '💈 *Qual serviço você deseja?*\n\n' +
      '1️⃣  Corte\n2️⃣  Barba\n3️⃣  Corte + Barba\n4️⃣  Outro'
    );
    return;
  }

  // ── ETAPA 4: Serviço ──────────────────────────────────────────────
  if (sessao.etapa === 'pedindo_servico') {
    const mapa = { '1':'Corte', '2':'Barba', '3':'Corte + Barba' };
    sessao.dados.servico = mapa[texto] || mensagem.trim();
    sessao.etapa         = 'confirmando';

    const [aaaa, mm, dd] = sessao.dados.data.split('-');
    await enviarTexto(numero,
      '📋 *Confirme seu agendamento:*\n\n' +
      `🏠 Barbearia: ${nomeBarbearia}\n` +
      `👤 Nome: ${sessao.dados.cliente_nome}\n` +
      `📅 Data: ${dd}/${mm}/${aaaa}\n` +
      `⏰ Horário: ${sessao.dados.hora}\n` +
      `✂️ Serviço: ${sessao.dados.servico}\n\n` +
      'Responda *SIM* para confirmar ou *NÃO* para cancelar.'
    );
    return;
  }

  // ── ETAPA 5: Confirmação de agendamento ───────────────────────────
  if (sessao.etapa === 'confirmando') {
    if (['sim', 's'].includes(texto)) {
      const novo = await criarAgendamento({
        barbearia_id: barbeariaId,
        ...sessao.dados,
        whatsapp: numero
      });

      if (novo) {
        const [aaaa, mm, dd] = sessao.dados.data.split('-');
        await enviarTexto(numero,
          '✅ *Agendamento confirmado!*\n\n' +
          `🏠 ${nomeBarbearia}\n` +
          `📅 ${dd}/${mm}/${aaaa} às ${sessao.dados.hora}\n` +
          `✂️ ${sessao.dados.servico}\n\n` +
          'Te esperamos! 😊\n' +
          '_Para cancelar, envie "Quero cancelar meu horário"._'
        );
      } else {
        await enviarTexto(numero,
          '❌ Erro ao salvar o agendamento. Por favor, tente novamente.'
        );
      }
      delete sessoes[numero];

    } else if (['não', 'nao', 'n'].includes(texto)) {
      delete sessoes[numero];
      await enviarTexto(numero,
        '❌ Agendamento cancelado.\nQuando quiser marcar, é só chamar! 😊'
      );
    } else {
      await enviarTexto(numero, 'Responda *SIM* para confirmar ou *NÃO* para cancelar.');
    }
    return;
  }

  // ── ETAPA 6: Confirmação de cancelamento ──────────────────────────
  if (sessao.etapa === 'confirmando_cancelamento') {
    if (['sim', 's'].includes(texto)) {
      const cancelado = await cancelarAgendamento(barbeariaId, numero);

      if (cancelado) {
        const [aaaa, mm, dd] = cancelado.data.split('-');
        await enviarTexto(numero,
          '✅ *Agendamento cancelado com sucesso!*\n\n' +
          `🏠 ${nomeBarbearia}\n` +
          `📅 ${dd}/${mm}/${aaaa} às ${cancelado.hora.substring(0, 5)}\n` +
          `✂️ ${cancelado.servico}\n\n` +
          'Se quiser remarcar, é só chamar! 😊'
        );
      } else {
        await enviarTexto(numero,
          '⚠️ Não encontrei nenhum agendamento futuro para o seu número.\n' +
          'Se precisar de ajuda, entre em contato conosco.'
        );
      }
      delete sessoes[numero];

    } else if (['não', 'nao', 'n'].includes(texto)) {
      delete sessoes[numero];
      await enviarTexto(numero,
        '👍 Tudo certo! Seu agendamento foi *mantido*.\nTe esperamos! 😊'
      );
    } else {
      await enviarTexto(numero,
        'Responda *SIM* para confirmar o cancelamento ou *NÃO* para manter.'
      );
    }
    return;
  }
}

module.exports = { processarMensagem };
