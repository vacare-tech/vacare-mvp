-- Validações novas para excursões (idempotente: pode rodar várias vezes).
-- NOT VALID preserva registros antigos na aplicação do script, mas qualquer
-- INSERT ou UPDATE futuro passa a ser validado.

ALTER TABLE public.excursoes DROP CONSTRAINT IF EXISTS validacoes_excursoes_titulo_check;
ALTER TABLE public.excursoes
    ADD CONSTRAINT validacoes_excursoes_titulo_check
    CHECK (
        char_length(btrim(titulo)) >= 5
        AND char_length(btrim(titulo)) <= 100
        AND btrim(titulo) ~* '^[[:alnum:]À-ÿºª\s,.:/()&+''!?-]+$'
        AND titulo ~* '([A-Za-zÀ-ÿ].*){3}'
    )
    NOT VALID;

ALTER TABLE public.excursoes DROP CONSTRAINT IF EXISTS validacoes_excursoes_datas_check;
ALTER TABLE public.excursoes
    ADD CONSTRAINT validacoes_excursoes_datas_check
    CHECK (
        data_volta >= data_ida
        AND (data_volta - data_ida) <= 90
    )
    NOT VALID;

ALTER TABLE public.excursoes DROP CONSTRAINT IF EXISTS validacoes_excursoes_data_ida_check;
ALTER TABLE public.excursoes
    ADD CONSTRAINT validacoes_excursoes_data_ida_check
    CHECK (
        data_ida >= DATE '2025-01-01'
    )
    NOT VALID;

ALTER TABLE public.excursoes DROP CONSTRAINT IF EXISTS validacoes_excursoes_data_corte_check;
ALTER TABLE public.excursoes
    ADD CONSTRAINT validacoes_excursoes_data_corte_check
    CHECK (
        data_corte IS NULL
        OR data_corte <= data_ida
    )
    NOT VALID;

-- Trigger para regras dependentes da data de hoje (horário de Brasília) e anti-duplicidade.
CREATE OR REPLACE FUNCTION public.trg_fn_validar_nova_excursao()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
    v_limite_futuro date := ((now() AT TIME ZONE 'America/Sao_Paulo')::date + INTERVAL '2 years')::date;
BEGIN
    -- Limite máximo no futuro (2 anos) para cadastro ou alteração de datas
    IF (TG_OP = 'INSERT' OR NEW.data_ida IS DISTINCT FROM OLD.data_ida)
       AND NEW.data_ida > v_limite_futuro THEN
        RAISE EXCEPTION 'data_ida pode ser no máximo 2 anos à frente';
    END IF;

    IF NEW.data_corte IS NOT NULL
       AND (TG_OP = 'INSERT' OR NEW.data_corte IS DISTINCT FROM OLD.data_corte)
       AND NEW.data_corte > v_limite_futuro THEN
        RAISE EXCEPTION 'data_corte pode ser no máximo 2 anos à frente';
    END IF;

    -- Em novos cadastros, ida e data de corte não podem estar no passado
    IF TG_OP = 'INSERT' AND NEW.data_ida < v_hoje THEN
        RAISE EXCEPTION 'data_ida deve ser hoje ou uma data futura';
    END IF;

    IF TG_OP = 'INSERT' AND NEW.data_corte IS NOT NULL AND NEW.data_corte < v_hoje THEN
        RAISE EXCEPTION 'data_corte deve ser hoje ou uma data futura';
    END IF;

    -- Anti-duplicidade por organizador + título + data_ida em excursões ativas
    IF NEW.organizador_id IS NOT NULL
       AND (
           TG_OP = 'INSERT'
           OR NEW.organizador_id IS DISTINCT FROM OLD.organizador_id
           OR NEW.titulo IS DISTINCT FROM OLD.titulo
           OR NEW.data_ida IS DISTINCT FROM OLD.data_ida
           OR NEW.status IS DISTINCT FROM OLD.status
           OR NEW.decisao_corte IS DISTINCT FROM OLD.decisao_corte
       )
       AND COALESCE(NEW.status, 'publicada') <> 'encerrada'
       AND COALESCE(NEW.decisao_corte, 'aberta') <> 'cancelada'
       AND EXISTS (
           SELECT 1
           FROM public.excursoes e
           WHERE e.organizador_id = NEW.organizador_id
             AND e.id IS DISTINCT FROM NEW.id
             AND COALESCE(e.status, 'publicada') <> 'encerrada'
             AND COALESCE(e.decisao_corte, 'aberta') <> 'cancelada'
             AND lower(btrim(e.titulo)) = lower(btrim(NEW.titulo))
             AND e.data_ida = NEW.data_ida
       ) THEN
        RAISE EXCEPTION 'este organizador já tem uma excursão ativa com o mesmo título e data de ida';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validar_nova_excursao ON public.excursoes;
CREATE TRIGGER trg_validar_nova_excursao
    BEFORE INSERT OR UPDATE ON public.excursoes
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_fn_validar_nova_excursao();