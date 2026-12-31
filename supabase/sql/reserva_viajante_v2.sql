-- Reserva de múltiplas vagas, passageiros salvos e cancelamento seguro.
-- Pode rodar várias vezes.

CREATE TABLE IF NOT EXISTS public.viajante_passageiros_salvos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    nome_completo text NOT NULL,
    documento text NOT NULL,
    whatsapp text NOT NULL,
    contato_emergencia_nome text NOT NULL,
    contato_emergencia_telefone text NOT NULL,
    eh_titular boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_viajante_passageiros_salvos_user_id
    ON public.viajante_passageiros_salvos(user_id);

ALTER TABLE public.viajante_passageiros_salvos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.viajante_passageiros_salvos FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.viajante_passageiros_salvos TO authenticated;

DROP POLICY IF EXISTS "Viajante gerencia passageiros salvos" ON public.viajante_passageiros_salvos;
CREATE POLICY "Viajante gerencia passageiros salvos"
ON public.viajante_passageiros_salvos
FOR ALL
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

-- O viajante só pode marcar 'desistiu' ou remover a própria entrada da fila.
DROP POLICY IF EXISTS "Viajante sai da propria lista de espera" ON public.excursao_lista_espera;
CREATE POLICY "Viajante sai da propria lista de espera"
ON public.excursao_lista_espera
FOR UPDATE
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid() AND status = 'desistiu');

DROP POLICY IF EXISTS "Viajante remove propria lista de espera" ON public.excursao_lista_espera;
CREATE POLICY "Viajante remove propria lista de espera"
ON public.excursao_lista_espera
FOR DELETE
TO authenticated
USING (user_id = auth.uid());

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
      AND status_pagamento <> 'cancelado';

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
            valor_total, valor_pago, status_pagamento, origem
        ) VALUES (
            p_excursao_id, v_user_id, v_nome, v_documento, v_whatsapp,
            v_ponto, v_emergencia_nome, v_emergencia_telefone,
            COALESCE(v_exc.preco, 0), 0, 'pendente', 'site'
        )
        RETURNING id INTO v_novo_id;
        v_ids := array_append(v_ids, v_novo_id);
    END LOOP;

    UPDATE public.excursoes
    SET vagas_disponiveis =
        GREATEST(0, COALESCE(vagas_totais, vagas_disponiveis, 40) - (v_ativos + v_quantidade))
    WHERE id = p_excursao_id;

    RETURN jsonb_build_object('ok', true, 'ids', to_jsonb(v_ids));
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
      AND status_pagamento <> 'cancelado';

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
GRANT EXECUTE ON FUNCTION public.reservar_vagas_excursao(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancelar_minha_reserva(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.obter_contato_organizador_reserva(uuid) TO authenticated;