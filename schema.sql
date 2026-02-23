-- ================================================
--  TABELA PRINCIPAL: agendamentos
-- ================================================
CREATE TABLE agendamentos (
  -- Identificador único gerado automaticamente
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Nome do cliente (obrigatório)
  cliente_nome TEXT NOT NULL,

  -- Data do agendamento (só a data, sem hora)
  -- Exemplo: '2025-07-15'
  data         DATE NOT NULL,

  -- Horário do agendamento
  -- Armazenado como TIME para facilitar filtros e ordenação
  -- Exemplo: '14:30:00'
  hora         TIME NOT NULL,

  -- Serviço solicitado (ex.: 'Corte', 'Barba', 'Corte + Barba')
  servico      TEXT NOT NULL,

  -- Barbeiro responsável (opcional; NULL = qualquer disponível)
  barbeiro     TEXT,

  -- Número de WhatsApp do cliente (para o bot reutilizar dados)
  -- Formato E.164: '+5511999999999'
  whatsapp     TEXT,

  -- Registro de criação (fuso America/Sao_Paulo via AT TIME ZONE)
  criado_em    TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Evita agendamentos duplicados no mesmo dia/hora/barbeiro
  CONSTRAINT horario_unico UNIQUE (data, hora, barbeiro)
);

-- Índice para consultas por data (muito usadas pelo dashboard e pelo bot)
CREATE INDEX idx_agendamentos_data ON agendamentos (data);

-- ================================================
--  COMENTÁRIOS DAS COLUNAS
-- ================================================
COMMENT ON COLUMN agendamentos.id           IS 'UUID gerado automaticamente.';
COMMENT ON COLUMN agendamentos.cliente_nome IS 'Nome completo do cliente.';
COMMENT ON COLUMN agendamentos.data         IS 'Data do agendamento (DATE, sem hora).';
COMMENT ON COLUMN agendamentos.hora         IS 'Hora do agendamento (TIME).';
COMMENT ON COLUMN agendamentos.servico      IS 'Serviço escolhido pelo cliente.';
COMMENT ON COLUMN agendamentos.barbeiro     IS 'Barbeiro (nullable).';
COMMENT ON COLUMN agendamentos.whatsapp     IS 'Número WhatsApp no formato E.164.';
COMMENT ON COLUMN agendamentos.criado_em    IS 'Timestamp de criação (com fuso).';

-- ================================================
--  ROW-LEVEL SECURITY (RLS)
--  Permite que o front-end leia com a anon key,
--  mas só o bot (service_role) pode gravar.
-- ================================================
ALTER TABLE agendamentos ENABLE ROW LEVEL SECURITY;

-- Leitura pública (dashboard usa anon key)
CREATE POLICY "leitura_publica" ON agendamentos
  FOR SELECT USING (true);

-- Inserção apenas via service_role (bot Node.js)
CREATE POLICY "insercao_service_role" ON agendamentos
  FOR INSERT TO service_role WITH CHECK (true);
