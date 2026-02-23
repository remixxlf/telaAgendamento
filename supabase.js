const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

/**
 * Busca os dados de uma barbearia pelo número de WhatsApp do bot.
 * @param {string} numeroDoBot - JID do bot (ex.: '5511900000001:10@s.whatsapp.net')
 * @returns {object|null}
 */
async function buscarBarbearia(numeroDoBot) {
  // Extrai apenas os dígitos do JID antes do ':' ou '@'
  const numero = numeroDoBot.split(':')[0].split('@')[0].replace(/\D/g, '');

  const { data, error } = await supabase
    .from('barbearias')
    .select('*')
    .eq('whatsapp', numero)
    .eq('ativo', true)
    .single();

  if (error) { console.error('[Supabase] buscarBarbearia:', error.message); return null; }
  return data;
}

/**
 * Verifica se um horário já está ocupado em uma barbearia.
 * @param {string} barbeariaId - UUID da barbearia
 * @param {string} data        - 'YYYY-MM-DD'
 * @param {string} hora        - 'HH:MM'
 * @returns {boolean}
 */
async function horarioOcupado(barbeariaId, data, hora) {
  const { data: rows, error } = await supabase
    .from('agendamentos')
    .select('id')
    .eq('barbearia_id', barbeariaId)
    .eq('data', data)
    .eq('hora', hora);

  if (error) { console.error('[Supabase] horarioOcupado:', error.message); return false; }
  return rows.length > 0;
}

/**
 * Lista os horários já ocupados em um dia específico de uma barbearia.
 * @param {string} barbeariaId - UUID da barbearia
 * @param {string} data        - 'YYYY-MM-DD'
 * @returns {string[]}         - Ex.: ['08:00', '09:30']
 */
async function horariosOcupadosNoDia(barbeariaId, data) {
  const { data: rows, error } = await supabase
    .from('agendamentos')
    .select('hora')
    .eq('barbearia_id', barbeariaId)
    .eq('data', data)
    .order('hora');

  if (error) { console.error('[Supabase] horariosOcupadosNoDia:', error.message); return []; }
  return rows.map(r => r.hora.substring(0, 5));
}

/**
 * Cria um novo agendamento.
 * @param {object} ag - { barbearia_id, cliente_nome, data, hora, servico, whatsapp }
 * @returns {object|null}
 */
async function criarAgendamento(ag) {
  const { data, error } = await supabase
    .from('agendamentos')
    .insert([ag])
    .select()
    .single();

  if (error) { console.error('[Supabase] criarAgendamento:', error.message); return null; }
  return data;
}

/**
 * Cancela o próximo agendamento futuro de um cliente em uma barbearia.
 * @param {string} barbeariaId - UUID da barbearia
 * @param {string} whatsapp    - Número do cliente
 * @returns {object|null}      - Dados do agendamento cancelado ou null
 */
async function cancelarAgendamento(barbeariaId, whatsapp) {
  const hoje = new Date().toLocaleDateString('en-CA', {
    timeZone: 'America/Sao_Paulo'
  });

  const { data: rows, error } = await supabase
    .from('agendamentos')
    .select('*')
    .eq('barbearia_id', barbeariaId)
    .eq('whatsapp', whatsapp)
    .gte('data', hoje)
    .order('data', { ascending: true })
    .order('hora', { ascending: true })
    .limit(1);

  if (error) { console.error('[Supabase] cancelarAgendamento:', error.message); return null; }
  if (!rows || rows.length === 0) return null;

  const agendamento = rows[0];

  const { error: erroDelete } = await supabase
    .from('agendamentos')
    .delete()
    .eq('id', agendamento.id);

  if (erroDelete) { console.error('[Supabase] cancelarAgendamento delete:', erroDelete.message); return null; }

  return agendamento;
}

module.exports = {
  buscarBarbearia,
  horarioOcupado,
  horariosOcupadosNoDia,
  criarAgendamento,
  cancelarAgendamento
};
