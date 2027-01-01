-- Gestão de contas, banimento e excursões órfãs/pausadas.
-- Pode rodar várias vezes.

ALTER TABLE public.perfis
    ADD COLUMN IF NOT EXISTS status_conta text DEFAULT 'ativa' NOT NULL,
    ADD COLUMN IF NOT EXISTS motivo_bloqueio text,
    ADD COLUMN IF NOT EXISTS encerrada_em timestamptz;

DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'perfis_status_conta_check'
          AND conrelid = 'public.perfis'::regclass
    ) THEN
        ALTER TABLE public.perfis
            ADD CONSTRAINT perfis_status_conta_check
            CHECK (status_conta IN ('ativa', 'banida', 'encerrada'));
    END IF;
END $$;

ALTER TABLE public.excursoes
    ADD COLUMN IF NOT EXISTS reservas_pausadas boolean DEFAULT false NOT NULL,
    ADD COLUMN IF NOT EXISTS motivo_pausa text;

CREATE OR REPLACE FUNCTION public.trg_fn_pausar_excursao_orfa()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF OLD.organizador_id IS NOT NULL
       AND NEW.organizador_id IS NULL
       AND NEW.reservas_pausadas IS DISTINCT FROM true THEN
        NEW.reservas_pausadas := true;
        NEW.motivo_pausa := coalesce(
            NEW.motivo_pausa,
            'Conta do organizador removida — aguardando definição da plataforma'
        );
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pausar_excursao_orfa ON public.excursoes;
CREATE TRIGGER trg_pausar_excursao_orfa
BEFORE UPDATE ON public.excursoes
FOR EACH ROW EXECUTE FUNCTION public.trg_fn_pausar_excursao_orfa();

CREATE OR REPLACE FUNCTION public.trg_fn_bloquear_reserva_pausada()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_exc record;
BEGIN
    SELECT organizador_id, reservas_pausadas INTO v_exc
    FROM public.excursoes WHERE id = NEW.excursao_id;
    IF NOT FOUND OR v_exc.organizador_id IS NULL OR COALESCE(v_exc.reservas_pausadas, false) THEN
        RAISE EXCEPTION 'As reservas para esta excursão estão temporariamente pausadas.';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_bloquear_reserva_pausada ON public.excursao_passageiros;
CREATE TRIGGER trg_bloquear_reserva_pausada
BEFORE INSERT ON public.excursao_passageiros
FOR EACH ROW EXECUTE FUNCTION public.trg_fn_bloquear_reserva_pausada();

DROP TRIGGER IF EXISTS trg_bloquear_espera_pausada ON public.excursao_lista_espera;
CREATE TRIGGER trg_bloquear_espera_pausada
BEFORE INSERT ON public.excursao_lista_espera
FOR EACH ROW EXECUTE FUNCTION public.trg_fn_bloquear_reserva_pausada();
