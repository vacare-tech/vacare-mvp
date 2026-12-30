-- Cockpit v2: Atualizações para custos por lote e contatos de emergência

-- 1. Excursão Custos: adicionar tamanho_lote e atualizar tipo para aceitar 'fixo', 'variavel' e 'lote'
ALTER TABLE public.excursao_custos 
  ADD COLUMN IF NOT EXISTS tamanho_lote integer NOT NULL DEFAULT 1 CHECK (tamanho_lote >= 1);

-- Remover check constraint antiga da coluna tipo de forma segura (se existir)
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN (
    SELECT conname 
    FROM pg_constraint 
    WHERE conrelid = 'public.excursao_custos'::regclass 
      AND contype = 'c' 
      AND pg_get_constraintdef(oid) LIKE '%tipo%'
  ) LOOP
    EXECUTE 'ALTER TABLE public.excursao_custos DROP CONSTRAINT IF EXISTS ' || quote_ident(r.conname);
  END LOOP;
END $$;

-- Adicionar nova check constraint para tipo ('fixo', 'variavel', 'lote')
ALTER TABLE public.excursao_custos
  ADD CONSTRAINT excursao_custos_tipo_check CHECK (tipo IN ('fixo', 'variavel', 'lote'));


-- 2. Excursão Passageiros: adicionar colunas de contato de emergência
ALTER TABLE public.excursao_passageiros
  ADD COLUMN IF NOT EXISTS contato_emergencia_nome text,
  ADD COLUMN IF NOT EXISTS contato_emergencia_telefone text;
