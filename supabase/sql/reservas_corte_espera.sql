-- Migração idempotente para reservas atômicas, data de corte e lista de espera na Vacare

-- 1. Adicionar colunas data_corte, valor_sinal e decisao_corte em public.excursoes
ALTER TABLE public.excursoes ADD COLUMN IF NOT EXISTS data_corte date;
ALTER TABLE public.excursoes ADD COLUMN IF NOT EXISTS valor_sinal numeric(10,2);
ALTER TABLE public.excursoes ADD COLUMN IF NOT EXISTS decisao_corte text NOT NULL DEFAULT 'aberta';

-- Garantir constraint de decisao_corte se não existir
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'excursoes_decisao_corte_check'
    ) THEN
        ALTER TABLE public.excursoes ADD CONSTRAINT excursoes_decisao_corte_check
        CHECK (decisao_corte IN ('aberta', 'confirmada', 'cancelada'));
    END IF;
END $$;

-- 2. Adicionar user_id em public.excursao_passageiros
ALTER TABLE public.excursao_passageiros ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- Habilitar RLS em public.excursao_passageiros caso já não esteja
ALTER TABLE public.excursao_passageiros ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Viajante pode ver suas proprias reservas" ON public.excursao_passageiros;
CREATE POLICY "Viajante pode ver suas proprias reservas" ON public.excursao_passageiros
    FOR SELECT TO authenticated
    USING (user_id = auth.uid());

-- 3. Criar tabela public.excursao_lista_espera
CREATE TABLE IF NOT EXISTS public.excursao_lista_espera (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    excursao_id uuid NOT NULL REFERENCES public.excursoes(id) ON DELETE CASCADE,
    user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    nome_completo text NOT NULL,
    whatsapp text NOT NULL,
    documento text,
    observacoes text,
    status text NOT NULL DEFAULT 'aguardando',
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Garantir constraint de status na lista de espera
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'excursao_lista_espera_status_check'
    ) THEN
        ALTER TABLE public.excursao_lista_espera ADD CONSTRAINT excursao_lista_espera_status_check
        CHECK (status IN ('aguardando', 'convidado', 'convertido', 'desistiu'));
    END IF;
END $$;

ALTER TABLE public.excursao_lista_espera ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.excursao_lista_espera TO authenticated;

DROP POLICY IF EXISTS "Autenticado gerencia propria lista de espera" ON public.excursao_lista_espera;
DROP POLICY IF EXISTS "Viajante le propria lista de espera" ON public.excursao_lista_espera;
CREATE POLICY "Viajante le propria lista de espera" ON public.excursao_lista_espera
    FOR SELECT TO authenticated
    USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Viajante insere propria lista de espera" ON public.excursao_lista_espera;
CREATE POLICY "Viajante insere propria lista de espera" ON public.excursao_lista_espera
    FOR INSERT TO authenticated
    WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Organizador gerencia lista de espera de suas excursoes" ON public.excursao_lista_espera;
DROP POLICY IF EXISTS "Organizador le lista de espera de suas excursoes" ON public.excursao_lista_espera;
CREATE POLICY "Organizador le lista de espera de suas excursoes" ON public.excursao_lista_espera
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.excursoes e
            WHERE e.id = excursao_id
              AND e.organizador_id = public.meu_organizador_id()
        )
    );

DROP POLICY IF EXISTS "Organizador atualiza lista de espera de suas excursoes" ON public.excursao_lista_espera;
CREATE POLICY "Organizador atualiza lista de espera de suas excursoes" ON public.excursao_lista_espera
    FOR UPDATE TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.excursoes e
            WHERE e.id = excursao_id
              AND e.organizador_id = public.meu_organizador_id()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.excursoes e
            WHERE e.id = excursao_id
              AND e.organizador_id = public.meu_organizador_id()
        )
    );

DROP POLICY IF EXISTS "Organizador remove lista de espera de suas excursoes" ON public.excursao_lista_espera;
CREATE POLICY "Organizador remove lista de espera de suas excursoes" ON public.excursao_lista_espera
    FOR DELETE TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.excursoes e
            WHERE e.id = excursao_id
              AND e.organizador_id = public.meu_organizador_id()
        )
    );

-- 4. Função RPC public.reservar_vaga_excursao com trava atômica FOR UPDATE
CREATE OR REPLACE FUNCTION public.reservar_vaga_excursao(
    p_excursao_id uuid,
    p_nome_completo text,
    p_documento text,
    p_whatsapp text,
    p_ponto_embarque text,
    p_emergencia_nome text,
    p_emergencia_telefone text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id uuid;
    v_exc record;
    v_ativos_count int;
    v_duplicada int;
    v_novo_id uuid;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'motivo', 'nao_autenticado');
    END IF;

    -- Trava atômica na excursão para evitar overbooking concorrente
    SELECT * INTO v_exc
    FROM public.excursoes
    WHERE id = p_excursao_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'motivo', 'nao_encontrada');
    END IF;

    -- Bloqueia apenas se não estiver publicada ou se tiver sido cancelada (confirmada segue aceitando reservas)
    IF v_exc.status <> 'publicada' OR v_exc.decisao_corte = 'cancelada' THEN
        RETURN jsonb_build_object('ok', false, 'motivo', 'indisponivel');
    END IF;

    -- Verificar se o usuário já tem reserva ativa nesta excursão
    SELECT count(*) INTO v_duplicada
    FROM public.excursao_passageiros
    WHERE excursao_id = p_excursao_id
      AND user_id = v_user_id
      AND status_pagamento <> 'cancelado';

    IF v_duplicada > 0 THEN
        RETURN jsonb_build_object('ok', false, 'motivo', 'ja_reservado');
    END IF;

    -- Contar passageiros ativos atuais
    SELECT count(*) INTO v_ativos_count
    FROM public.excursao_passageiros
    WHERE excursao_id = p_excursao_id
      AND status_pagamento <> 'cancelado';

    IF v_ativos_count >= COALESCE(v_exc.vagas_totais, v_exc.vagas_disponiveis, 40) THEN
        RETURN jsonb_build_object('ok', false, 'motivo', 'lotada');
    END IF;

    -- Inserir novo passageiro
    INSERT INTO public.excursao_passageiros (
        excursao_id,
        user_id,
        nome_completo,
        documento,
        whatsapp,
        ponto_embarque,
        contato_emergencia_nome,
        contato_emergencia_telefone,
        valor_total,
        valor_pago,
        status_pagamento,
        origem
    ) VALUES (
        p_excursao_id,
        v_user_id,
        p_nome_completo,
        NULLIF(trim(p_documento), ''),
        NULLIF(trim(p_whatsapp), ''),
        NULLIF(trim(p_ponto_embarque), ''),
        NULLIF(trim(p_emergencia_nome), ''),
        NULLIF(trim(p_emergencia_telefone), ''),
        COALESCE(v_exc.preco, 0),
        0,
        'pendente',
        'site'
    )
    RETURNING id INTO v_novo_id;

    -- Atualizar vagas disponíveis
    UPDATE public.excursoes
    SET vagas_disponiveis = GREATEST(0, COALESCE(vagas_totais, vagas_disponiveis, 40) - (v_ativos_count + 1))
    WHERE id = p_excursao_id;

    RETURN jsonb_build_object('ok', true, 'passageiro_id', v_novo_id);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.reservar_vaga_excursao(uuid, text, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reservar_vaga_excursao(uuid, text, text, text, text, text, text) TO authenticated;

-- Compatibilizar origem com o valor usado pela RPC sem alterar os SQLs antigos
ALTER TABLE public.excursao_passageiros DROP CONSTRAINT IF EXISTS excursao_passageiros_origem_check;
ALTER TABLE public.excursao_passageiros
    ADD CONSTRAINT excursao_passageiros_origem_check
    CHECK (origem IN ('manual', 'plataforma', 'site'));