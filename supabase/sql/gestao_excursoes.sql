-- =========================================================================
-- SCRIPT SQL: Gestão de Excursões, Custos, Passageiros e RLS (Vacare MVP)
-- =========================================================================
-- Este script configura:
-- 1. Função auxiliar public.meu_organizador_id()
-- 2. Alterações seguras em public.excursoes (com trigger de proteção)
-- 3. Tabela public.excursao_custos
-- 4. Tabela public.excursao_passageiros
-- 5. RLS e Grants para todas as entidades
-- =========================================================================

-- 1. Função auxiliar public.meu_organizador_id()
-------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.meu_organizador_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT id FROM public.organizadores WHERE user_id = auth.uid() AND status = 'aprovado' LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION public.meu_organizador_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.meu_organizador_id() TO authenticated;


-- 2. Alterações seguras em public.excursoes
-------------------------------------------------------------------------

-- Adiciona coluna organizador_id se não existir
ALTER TABLE public.excursoes 
ADD COLUMN IF NOT EXISTS organizador_id UUID REFERENCES public.organizadores(id) ON DELETE SET NULL;

-- Adiciona coluna vagas_totais se não existir
ALTER TABLE public.excursoes 
ADD COLUMN IF NOT EXISTS vagas_totais INTEGER;

-- Atualiza linhas existentes onde vagas_totais IS NULL
UPDATE public.excursoes 
SET vagas_totais = GREATEST(COALESCE(vagas_disponiveis, 40), 1) 
WHERE vagas_totais IS NULL;

-- Configura default, not null e check para vagas_totais
ALTER TABLE public.excursoes ALTER COLUMN vagas_totais SET DEFAULT 40;
ALTER TABLE public.excursoes ALTER COLUMN vagas_totais SET NOT NULL;
ALTER TABLE public.excursoes DROP CONSTRAINT IF EXISTS excursoes_vagas_totais_check;
ALTER TABLE public.excursoes ADD CONSTRAINT excursoes_vagas_totais_check CHECK (vagas_totais > 0);

-- Adiciona e configura visibilidade
ALTER TABLE public.excursoes ADD COLUMN IF NOT EXISTS visibilidade TEXT;
UPDATE public.excursoes SET visibilidade = 'publica' WHERE visibilidade IS NULL;
ALTER TABLE public.excursoes ALTER COLUMN visibilidade SET DEFAULT 'publica';
ALTER TABLE public.excursoes ALTER COLUMN visibilidade SET NOT NULL;
ALTER TABLE public.excursoes DROP CONSTRAINT IF EXISTS excursoes_visibilidade_check;
ALTER TABLE public.excursoes ADD CONSTRAINT excursoes_visibilidade_check CHECK (visibilidade IN ('publica', 'link'));

-- Adiciona e configura status
ALTER TABLE public.excursoes ADD COLUMN IF NOT EXISTS status TEXT;
UPDATE public.excursoes SET status = 'publicada' WHERE status IS NULL;
ALTER TABLE public.excursoes ALTER COLUMN status SET DEFAULT 'publicada';
ALTER TABLE public.excursoes ALTER COLUMN status SET NOT NULL;
ALTER TABLE public.excursoes DROP CONSTRAINT IF EXISTS excursoes_status_check;
ALTER TABLE public.excursoes ADD CONSTRAINT excursoes_status_check CHECK (status IN ('rascunho', 'publicada', 'encerrada'));

-- Altera default de verificada para false (sem mudar linhas já existentes)
ALTER TABLE public.excursoes ALTER COLUMN verificada SET DEFAULT false;

-- Índice em organizador_id
CREATE INDEX IF NOT EXISTS idx_excursoes_organizador_id ON public.excursoes(organizador_id);

-- Trigger de proteção (verifica e organizador_id)
CREATE OR REPLACE FUNCTION public.trg_fn_proteger_excursao()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF auth.role() = 'authenticated' AND NOT public.is_admin() THEN
            NEW.verificada := false;
        END IF;
    ELSIF TG_OP = 'UPDATE' THEN
        IF auth.role() = 'authenticated' AND NOT public.is_admin() THEN
            NEW.verificada := OLD.verificada;
            NEW.organizador_id := OLD.organizador_id;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_proteger_excursao ON public.excursoes;
CREATE TRIGGER trg_proteger_excursao
    BEFORE INSERT OR UPDATE ON public.excursoes
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_fn_proteger_excursao();


-- 3. Tabela public.excursao_custos
-------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.excursao_custos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    excursao_id UUID NOT NULL REFERENCES public.excursoes(id) ON DELETE CASCADE,
    descricao TEXT NOT NULL,
    tipo TEXT NOT NULL,
    categoria TEXT NOT NULL DEFAULT 'outros',
    valor NUMERIC(10,2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.excursao_custos DROP CONSTRAINT IF EXISTS excursao_custos_tipo_check;
ALTER TABLE public.excursao_custos ADD CONSTRAINT excursao_custos_tipo_check CHECK (tipo IN ('fixo', 'variavel'));

ALTER TABLE public.excursao_custos DROP CONSTRAINT IF EXISTS excursao_custos_categoria_check;
ALTER TABLE public.excursao_custos ADD CONSTRAINT excursao_custos_categoria_check CHECK (categoria IN ('transporte', 'hospedagem', 'ingresso', 'guia', 'alimentacao', 'outros'));

ALTER TABLE public.excursao_custos DROP CONSTRAINT IF EXISTS excursao_custos_valor_check;
ALTER TABLE public.excursao_custos ADD CONSTRAINT excursao_custos_valor_check CHECK (valor >= 0);

CREATE INDEX IF NOT EXISTS idx_excursao_custos_excursao_id ON public.excursao_custos(excursao_id);


-- 4. Tabela public.excursao_passageiros
-------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.excursao_passageiros (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    excursao_id UUID NOT NULL REFERENCES public.excursoes(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    nome_completo TEXT NOT NULL,
    documento TEXT,
    whatsapp TEXT,
    ponto_embarque TEXT,
    valor_total NUMERIC(10,2) NOT NULL DEFAULT 0,
    valor_pago NUMERIC(10,2) NOT NULL DEFAULT 0,
    status_pagamento TEXT NOT NULL DEFAULT 'pendente',
    origem TEXT NOT NULL DEFAULT 'manual',
    observacoes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.excursao_passageiros DROP CONSTRAINT IF EXISTS excursao_passageiros_valor_total_check;
ALTER TABLE public.excursao_passageiros ADD CONSTRAINT excursao_passageiros_valor_total_check CHECK (valor_total >= 0);

ALTER TABLE public.excursao_passageiros DROP CONSTRAINT IF EXISTS excursao_passageiros_valor_pago_check;
ALTER TABLE public.excursao_passageiros ADD CONSTRAINT excursao_passageiros_valor_pago_check CHECK (valor_pago >= 0);

ALTER TABLE public.excursao_passageiros DROP CONSTRAINT IF EXISTS excursao_passageiros_status_pagamento_check;
ALTER TABLE public.excursao_passageiros ADD CONSTRAINT excursao_passageiros_status_pagamento_check CHECK (status_pagamento IN ('pendente', 'sinal', 'quitado', 'cancelado'));

ALTER TABLE public.excursao_passageiros DROP CONSTRAINT IF EXISTS excursao_passageiros_origem_check;
ALTER TABLE public.excursao_passageiros ADD CONSTRAINT excursao_passageiros_origem_check CHECK (origem IN ('manual', 'plataforma'));

CREATE INDEX IF NOT EXISTS idx_excursao_passageiros_excursao_id ON public.excursao_passageiros(excursao_id);
CREATE INDEX IF NOT EXISTS idx_excursao_passageiros_user_id ON public.excursao_passageiros(user_id);


-- 5. RLS e Grants
-------------------------------------------------------------------------

-- public.excursoes RLS
ALTER TABLE public.excursoes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.excursoes FROM PUBLIC, anon;
GRANT SELECT ON public.excursoes TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.excursoes TO authenticated;

DROP POLICY IF EXISTS "Qualquer pessoa pode ver excursões" ON public.excursoes;
DROP POLICY IF EXISTS "Excursões publicadas visíveis para todos" ON public.excursoes;
DROP POLICY IF EXISTS "Organizadores veem suas próprias excursões" ON public.excursoes;
DROP POLICY IF EXISTS "Admins veem todas as excursões" ON public.excursoes;
DROP POLICY IF EXISTS "Organizadores e admins podem inserir excursões" ON public.excursoes;
DROP POLICY IF EXISTS "Organizadores e admins podem atualizar excursões" ON public.excursoes;
DROP POLICY IF EXISTS "Organizadores e admins podem deletar excursões" ON public.excursoes;

CREATE POLICY "Excursões publicadas visíveis para todos"
ON public.excursoes
FOR SELECT
TO anon, authenticated
USING (status = 'publicada');

CREATE POLICY "Organizadores veem suas próprias excursões"
ON public.excursoes
FOR SELECT
TO authenticated
USING (organizador_id = public.meu_organizador_id());

CREATE POLICY "Admins veem todas as excursões"
ON public.excursoes
FOR SELECT
TO authenticated
USING (public.is_admin());

CREATE POLICY "Organizadores e admins podem inserir excursões"
ON public.excursoes
FOR INSERT
TO authenticated
WITH CHECK (organizador_id = public.meu_organizador_id() OR public.is_admin());

CREATE POLICY "Organizadores e admins podem atualizar excursões"
ON public.excursoes
FOR UPDATE
TO authenticated
USING (organizador_id = public.meu_organizador_id() OR public.is_admin())
WITH CHECK (organizador_id = public.meu_organizador_id() OR public.is_admin());

CREATE POLICY "Organizadores e admins podem deletar excursões"
ON public.excursoes
FOR DELETE
TO authenticated
USING (organizador_id = public.meu_organizador_id() OR public.is_admin());


-- public.excursao_custos RLS
ALTER TABLE public.excursao_custos ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.excursao_custos FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.excursao_custos TO authenticated;

DROP POLICY IF EXISTS "Permitir acesso total em custos para organizador da excursao ou admin" ON public.excursao_custos;

CREATE POLICY "Permitir acesso total em custos para organizador da excursao ou admin"
ON public.excursao_custos
FOR ALL
TO authenticated
USING (
    public.is_admin() 
    OR EXISTS (
        SELECT 1 FROM public.excursoes e 
        WHERE e.id = excursao_custos.excursao_id 
          AND e.organizador_id = public.meu_organizador_id()
    )
)
WITH CHECK (
    public.is_admin() 
    OR EXISTS (
        SELECT 1 FROM public.excursoes e 
        WHERE e.id = excursao_custos.excursao_id 
          AND e.organizador_id = public.meu_organizador_id()
    )
);


-- public.excursao_passageiros RLS
ALTER TABLE public.excursao_passageiros ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.excursao_passageiros FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.excursao_passageiros TO authenticated;

DROP POLICY IF EXISTS "Gerenciamento de passageiros para organizador ou admin" ON public.excursao_passageiros;
DROP POLICY IF EXISTS "Viajante pode ver sua propria inscricao" ON public.excursao_passageiros;

CREATE POLICY "Gerenciamento de passageiros para organizador ou admin"
ON public.excursao_passageiros
FOR ALL
TO authenticated
USING (
    public.is_admin() 
    OR EXISTS (
        SELECT 1 FROM public.excursoes e 
        WHERE e.id = excursao_passageiros.excursao_id 
          AND e.organizador_id = public.meu_organizador_id()
    )
)
WITH CHECK (
    public.is_admin() 
    OR EXISTS (
        SELECT 1 FROM public.excursoes e 
        WHERE e.id = excursao_passageiros.excursao_id 
          AND e.organizador_id = public.meu_organizador_id()
    )
);

CREATE POLICY "Viajante pode ver sua propria inscricao"
ON public.excursao_passageiros
FOR SELECT
TO authenticated
USING (user_id = auth.uid());
