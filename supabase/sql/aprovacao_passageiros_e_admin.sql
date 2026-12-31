-- Aprovação manual/automática de passageiros e acesso Admin ao cockpit.
-- Pode rodar várias vezes.

ALTER TABLE public.excursoes
    ADD COLUMN IF NOT EXISTS aprovacao_passageiros text NOT NULL DEFAULT 'automatica';

UPDATE public.excursoes
SET aprovacao_passageiros = 'automatica'
WHERE aprovacao_passageiros IS NULL;

ALTER TABLE public.excursoes
    ALTER COLUMN aprovacao_passageiros SET DEFAULT 'automatica',
    ALTER COLUMN aprovacao_passageiros SET NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'excursoes_aprovacao_passageiros_check'
          AND conrelid = 'public.excursoes'::regclass
    ) THEN
        ALTER TABLE public.excursoes
            ADD CONSTRAINT excursoes_aprovacao_passageiros_check
            CHECK (aprovacao_passageiros IN ('automatica', 'manual'));
    END IF;
END $$;

ALTER TABLE public.excursao_passageiros
    ADD COLUMN IF NOT EXISTS status_aprovacao text NOT NULL DEFAULT 'aprovado';

UPDATE public.excursao_passageiros
SET status_aprovacao = 'aprovado'
WHERE status_aprovacao IS NULL;

ALTER TABLE public.excursao_passageiros
    ALTER COLUMN status_aprovacao SET DEFAULT 'aprovado',
    ALTER COLUMN status_aprovacao SET NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'excursao_passageiros_status_aprovacao_check'
          AND conrelid = 'public.excursao_passageiros'::regclass
    ) THEN
        ALTER TABLE public.excursao_passageiros
            ADD CONSTRAINT excursao_passageiros_status_aprovacao_check
            CHECK (status_aprovacao IN ('pendente', 'aprovado', 'recusado'));
    END IF;
END $$;

-- Admin pode operar as tabelas usadas pelo cockpit de qualquer organizador.
ALTER TABLE public.excursao_passageiros ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.excursao_custos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.excursao_lista_espera ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins selecionam passageiros operacionais" ON public.excursao_passageiros;
CREATE POLICY "Admins selecionam passageiros operacionais"
ON public.excursao_passageiros FOR SELECT TO authenticated
USING (public.is_admin());

DROP POLICY IF EXISTS "Admins inserem passageiros operacionais" ON public.excursao_passageiros;
CREATE POLICY "Admins inserem passageiros operacionais"
ON public.excursao_passageiros FOR INSERT TO authenticated
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins atualizam passageiros operacionais" ON public.excursao_passageiros;
CREATE POLICY "Admins atualizam passageiros operacionais"
ON public.excursao_passageiros FOR UPDATE TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins removem passageiros operacionais" ON public.excursao_passageiros;
CREATE POLICY "Admins removem passageiros operacionais"
ON public.excursao_passageiros FOR DELETE TO authenticated
USING (public.is_admin());

DROP POLICY IF EXISTS "Admins selecionam custos operacionais" ON public.excursao_custos;
CREATE POLICY "Admins selecionam custos operacionais"
ON public.excursao_custos FOR SELECT TO authenticated
USING (public.is_admin());

DROP POLICY IF EXISTS "Admins inserem custos operacionais" ON public.excursao_custos;
CREATE POLICY "Admins inserem custos operacionais"
ON public.excursao_custos FOR INSERT TO authenticated
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins atualizam custos operacionais" ON public.excursao_custos;
CREATE POLICY "Admins atualizam custos operacionais"
ON public.excursao_custos FOR UPDATE TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins removem custos operacionais" ON public.excursao_custos;
CREATE POLICY "Admins removem custos operacionais"
ON public.excursao_custos FOR DELETE TO authenticated
USING (public.is_admin());

DROP POLICY IF EXISTS "Admins selecionam lista espera operacional" ON public.excursao_lista_espera;
CREATE POLICY "Admins selecionam lista espera operacional"
ON public.excursao_lista_espera FOR SELECT TO authenticated
USING (public.is_admin());

DROP POLICY IF EXISTS "Admins inserem lista espera operacional" ON public.excursao_lista_espera;
CREATE POLICY "Admins inserem lista espera operacional"
ON public.excursao_lista_espera FOR INSERT TO authenticated
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins atualizam lista espera operacional" ON public.excursao_lista_espera;
CREATE POLICY "Admins atualizam lista espera operacional"
ON public.excursao_lista_espera FOR UPDATE TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins removem lista espera operacional" ON public.excursao_lista_espera;
CREATE POLICY "Admins removem lista espera operacional"
ON public.excursao_lista_espera FOR DELETE TO authenticated
USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.reservar_vagas_excursao(
    p_excursao_id uuid,
    p_passageiros jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id uuid := auth.uid();
    v_exc record;
    v_ativos int;
    v_quantidade int;
    v_item jsonb;
    v_nome text;
    v_documento text;
    v_documento_normalizado text;
    v_whatsapp text;
    v_ponto text;
    v_emergencia_nome text;
    v_emergencia_telefone text;
    v_documentos text[] := ARRAY[]::text[];
    v_ids uuid[] := ARRAY[]::uuid[];
    v_novo_id uuid;
BEGIN
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'motivo', 'nao_autenticado');
    END IF;

    IF jsonb_typeof(p_passageiros) <> 'array'
       OR jsonb_array_length(p_passageiros) < 1
       OR jsonb_array_length(p_passageiros) > 10 THEN
        RETURN jsonb_build_object('ok', false, 'motivo', 'quantidade_invalida');
    END IF;

    v_quantidade := jsonb_array_length(p_passageiros);

    SELECT * INTO v_exc
    FROM public.excursoes
    WHERE id = p_excursao_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'motivo', 'nao_encontrada');
    END IF;

    IF v_exc.status <> 'publicada' OR v_exc.decisao_corte = 'cancelada' THEN
        RETURN jsonb_build_object('ok', false, 'motivo', 'indisponivel');
    END IF;

    SELECT count(*) INTO v_ativos
    FROM public.excursao_passageiros
    WHERE excursao_id = p_excursao_id
      AND status_pagamento <> 'cancelado'
      AND status_aprovacao = 'aprovado';

    IF v_ativos + v_quantidade > COALESCE(v_exc.vagas_totais, v_exc.vagas_disponiveis, 40) THEN
        RETURN jsonb_build_object(
            'ok', false,
            'motivo', 'vagas_insuficientes',
            'vagas_livres', GREATEST(0, COALESCE(v_exc.vagas_totais, v_exc.vagas_disponiveis, 40) - v_ativos)
        );
    END IF;

    FOR v_item IN SELECT value FROM jsonb_array_elements(p_passageiros)
    LOOP
        IF jsonb_typeof(v_item) <> 'object' THEN
            RETURN jsonb_build_object('ok', false, 'motivo', 'passageiro_invalido');
        END IF;

        v_nome := trim(coalesce(v_item->>'nome_completo', ''));
        v_documento := trim(coalesce(v_item->>'documento', ''));
        v_whatsapp := regexp_replace(coalesce(v_item->>'whatsapp', ''), '[^0-9]', '', 'g');
        v_ponto := trim(coalesce(v_item->>'ponto_embarque', ''));
        v_emergencia_nome := trim(coalesce(v_item->>'contato_emergencia_nome', ''));
        v_emergencia_telefone :=
            regexp_replace(coalesce(v_item->>'contato_emergencia_telefone', ''), '[^0-9]', '', 'g');

        IF v_nome = ''
           OR position('@' in v_nome) > 0
           OR array_length(regexp_split_to_array(trim(regexp_replace(v_nome, '\s+', ' ', 'g')), '\s+'), 1) < 2
           OR v_documento = ''
           OR v_whatsapp !~ '^[0-9]{10,11}$'
           OR v_ponto = ''
           OR v_emergencia_nome = ''
           OR v_emergencia_telefone !~ '^[0-9]{10,11}$' THEN
            RETURN jsonb_build_object('ok', false, 'motivo', 'passageiro_invalido');
        END IF;

        v_documento_normalizado :=
            lower(regexp_replace(v_documento, '[^[:alnum:]]', '', 'g'));

        IF v_documento_normalizado = '' OR v_documento_normalizado = ANY(v_documentos) THEN
            RETURN jsonb_build_object('ok', false, 'motivo', 'documento_duplicado');
        END IF;

        IF EXISTS (
            SELECT 1
            FROM public.excursao_passageiros p
            WHERE p.excursao_id = p_excursao_id
              AND p.status_pagamento <> 'cancelado'
              AND p.status_aprovacao IN ('aprovado', 'pendente')
              AND lower(regexp_replace(coalesce(p.documento, ''), '[^[:alnum:]]', '', 'g'))
                  = v_documento_normalizado
        ) THEN
            RETURN jsonb_build_object('ok', false, 'motivo', 'documento_duplicado');
        END IF;

        v_documentos := array_append(v_documentos, v_documento_normalizado);
    END LOOP;

    FOR v_item IN SELECT value FROM jsonb_array_elements(p_passageiros)
    LOOP
        v_nome := trim(v_item->>'nome_completo');
        v_documento := trim(v_item->>'documento');
        v_whatsapp := regexp_replace(coalesce(v_item->>'whatsapp', ''), '[^0-9]', '', 'g');
        v_ponto := trim(v_item->>'ponto_embarque');
        v_emergencia_nome := trim(v_item->>'contato_emergencia_nome');
        v_emergencia_telefone :=
            regexp_replace(coalesce(v_item->>'contato_emergencia_telefone', ''), '[^0-9]', '', 'g');

        INSERT INTO public.excursao_passageiros (
            excursao_id, user_id, nome_completo, documento, whatsapp,
            ponto_embarque, contato_emergencia_nome, contato_emergencia_telefone,
            valor_total, valor_pago, status_pagamento, status_aprovacao, origem
        ) VALUES (
            p_excursao_id, v_user_id, v_nome, v_documento, v_whatsapp,
            v_ponto, v_emergencia_nome, v_emergencia_telefone,
            COALESCE(v_exc.preco, 0), 0, 'pendente',
            CASE WHEN v_exc.aprovacao_passageiros = 'manual' THEN 'pendente' ELSE 'aprovado' END,
            'site'
        )
        RETURNING id INTO v_novo_id;
        v_ids := array_append(v_ids, v_novo_id);
    END LOOP;

    IF v_exc.aprovacao_passageiros = 'automatica' THEN
        UPDATE public.excursoes
        SET vagas_disponiveis =
            GREATEST(0, COALESCE(vagas_totais, vagas_disponiveis, 40) - (v_ativos + v_quantidade))
        WHERE id = p_excursao_id;
    END IF;

    RETURN jsonb_build_object(
        'ok', true,
        'ids', to_jsonb(v_ids),
        'status_aprovacao',
        CASE WHEN v_exc.aprovacao_passageiros = 'manual' THEN 'pendente' ELSE 'aprovado' END
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.decidir_aprovacao_passageiro(
    p_passageiro_id uuid,
    p_decisao text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id uuid := auth.uid();
    v_meu_org_id uuid := public.meu_organizador_id();
    v_pass record;
    v_exc record;
    v_aprovados int;
    v_novo_saldo int;
BEGIN
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'motivo', 'nao_autenticado');
    END IF;
    IF p_decisao NOT IN ('aprovar', 'recusar') THEN
        RETURN jsonb_build_object('ok', false, 'motivo', 'decisao_invalida');
    END IF;

    SELECT * INTO v_pass
    FROM public.excursao_passageiros
    WHERE id = p_passageiro_id
      AND status_aprovacao = 'pendente'
      AND status_pagamento <> 'cancelado'
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'motivo', 'solicitacao_nao_encontrada');
    END IF;

    SELECT * INTO v_exc
    FROM public.excursoes
    WHERE id = v_pass.excursao_id
    FOR UPDATE;

    -- Checagem segura contra NULL: só passa se for admin ou exatamente o organizador dono.
    IF NOT FOUND OR (
        NOT COALESCE(public.is_admin(), false)
        AND (
            v_exc.organizador_id IS NULL
            OR v_meu_org_id IS NULL
            OR v_exc.organizador_id <> v_meu_org_id
        )
    ) THEN
        RETURN jsonb_build_object('ok', false, 'motivo', 'sem_permissao');
    END IF;

    IF p_decisao = 'recusar' THEN
        UPDATE public.excursao_passageiros
        SET status_aprovacao = 'recusado',
            status_pagamento = 'cancelado'
        WHERE id = p_passageiro_id;
        RETURN jsonb_build_object('ok', true);
    END IF;

    IF v_exc.status = 'encerrada' OR v_exc.decisao_corte = 'cancelada' THEN
        RETURN jsonb_build_object('ok', false, 'motivo', 'viagem_encerrada');
    END IF;

    SELECT count(*) INTO v_aprovados
    FROM public.excursao_passageiros
    WHERE excursao_id = v_pass.excursao_id
      AND status_pagamento <> 'cancelado'
      AND status_aprovacao = 'aprovado';

    IF v_aprovados >= COALESCE(v_exc.vagas_totais, v_exc.vagas_disponiveis, 40) THEN
        RETURN jsonb_build_object('ok', false, 'motivo', 'lotada');
    END IF;

    UPDATE public.excursao_passageiros
    SET status_aprovacao = 'aprovado'
    WHERE id = p_passageiro_id;

    v_aprovados := v_aprovados + 1;
    v_novo_saldo := GREATEST(
        0,
        COALESCE(v_exc.vagas_totais, v_exc.vagas_disponiveis, 40) - v_aprovados
    );

    UPDATE public.excursoes
    SET vagas_disponiveis = v_novo_saldo
    WHERE id = v_pass.excursao_id;

    RETURN jsonb_build_object('ok', true, 'vagas_disponiveis', v_novo_saldo);
END;
$$;

CREATE OR REPLACE FUNCTION public.cancelar_minha_reserva(p_passageiro_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id uuid := auth.uid();
    v_pass record;
    v_exc record;
    v_ativos int;
    v_novo_saldo int;
BEGIN
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'motivo', 'nao_autenticado');
    END IF;

    SELECT * INTO v_pass
    FROM public.excursao_passageiros
    WHERE id = p_passageiro_id
      AND user_id = v_user_id
      AND status_pagamento <> 'cancelado'
      AND status_aprovacao IN ('aprovado', 'pendente')
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'motivo', 'reserva_nao_encontrada');
    END IF;

    SELECT * INTO v_exc
    FROM public.excursoes
    WHERE id = v_pass.excursao_id
    FOR UPDATE;

    IF NOT FOUND OR v_exc.status = 'encerrada' OR v_exc.decisao_corte = 'cancelada' THEN
        RETURN jsonb_build_object('ok', false, 'motivo', 'viagem_encerrada');
    END IF;

    UPDATE public.excursao_passageiros
    SET status_pagamento = 'cancelado'
    WHERE id = p_passageiro_id;

    SELECT count(*) INTO v_ativos
    FROM public.excursao_passageiros
    WHERE excursao_id = v_pass.excursao_id
      AND status_pagamento <> 'cancelado'
      AND status_aprovacao = 'aprovado';

    v_novo_saldo :=
        GREATEST(0, COALESCE(v_exc.vagas_totais, v_exc.vagas_disponiveis, 40) - v_ativos);

    UPDATE public.excursoes
    SET vagas_disponiveis = v_novo_saldo
    WHERE id = v_pass.excursao_id;

    RETURN jsonb_build_object('ok', true, 'vagas_disponiveis', v_novo_saldo);
END;
$$;

CREATE OR REPLACE FUNCTION public.obter_contato_organizador_reserva(p_excursao_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id uuid := auth.uid();
    v_exc record;
    v_org record;
BEGIN
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'motivo', 'nao_autenticado');
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.excursao_passageiros
        WHERE excursao_id = p_excursao_id
          AND user_id = v_user_id
          AND status_pagamento <> 'cancelado'
          AND status_aprovacao = 'aprovado'
    ) THEN
        RETURN jsonb_build_object('ok', false, 'motivo', 'sem_reserva_ativa');
    END IF;

    SELECT * INTO v_exc
    FROM public.excursoes
    WHERE id = p_excursao_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'motivo', 'nao_encontrada');
    END IF;

    SELECT nome, whatsapp INTO v_org
    FROM public.organizadores
    WHERE id = v_exc.organizador_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'motivo', 'organizador_nao_encontrado');
    END IF;

    RETURN jsonb_build_object(
        'ok', true,
        'nome', v_org.nome,
        'whatsapp', v_org.whatsapp
    );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.reservar_vagas_excursao(uuid, jsonb) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.cancelar_minha_reserva(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.obter_contato_organizador_reserva(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.decidir_aprovacao_passageiro(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reservar_vagas_excursao(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancelar_minha_reserva(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.obter_contato_organizador_reserva(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.decidir_aprovacao_passageiro(uuid, text) TO authenticated;