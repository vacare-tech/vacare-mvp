-- Nacionalidade, documento dinâmico, PcD e unicidade dos passageiros salvos.
-- Pode rodar várias vezes.

ALTER TABLE public.viajante_passageiros_salvos
    ADD COLUMN IF NOT EXISTS nacionalidade text DEFAULT 'brasileiro' NOT NULL,
    ADD COLUMN IF NOT EXISTS tipo_documento text DEFAULT 'cpf' NOT NULL,
    ADD COLUMN IF NOT EXISTS eh_pcd boolean DEFAULT false NOT NULL,
    ADD COLUMN IF NOT EXISTS pcd_tipos text[] DEFAULT '{}'::text[] NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'viajante_passageiros_salvos_nacionalidade_check'
          AND conrelid = 'public.viajante_passageiros_salvos'::regclass
    ) THEN
        ALTER TABLE public.viajante_passageiros_salvos
            ADD CONSTRAINT viajante_passageiros_salvos_nacionalidade_check
            CHECK (nacionalidade IN ('brasileiro', 'estrangeiro'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'viajante_passageiros_salvos_tipo_documento_check'
          AND conrelid = 'public.viajante_passageiros_salvos'::regclass
    ) THEN
        ALTER TABLE public.viajante_passageiros_salvos
            ADD CONSTRAINT viajante_passageiros_salvos_tipo_documento_check
            CHECK (tipo_documento IN ('cpf', 'passaporte'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'viajante_passageiros_salvos_coerencia_documento_check'
          AND conrelid = 'public.viajante_passageiros_salvos'::regclass
    ) THEN
        ALTER TABLE public.viajante_passageiros_salvos
            ADD CONSTRAINT viajante_passageiros_salvos_coerencia_documento_check
            CHECK (
                (nacionalidade = 'brasileiro' AND tipo_documento = 'cpf')
                OR (nacionalidade = 'estrangeiro' AND tipo_documento = 'passaporte')
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'viajante_passageiros_salvos_coerencia_pcd_check'
          AND conrelid = 'public.viajante_passageiros_salvos'::regclass
    ) THEN
        ALTER TABLE public.viajante_passageiros_salvos
            ADD CONSTRAINT viajante_passageiros_salvos_coerencia_pcd_check
            CHECK (
                (eh_pcd = false AND coalesce(array_length(pcd_tipos, 1), 0) = 0)
                OR (eh_pcd = true AND coalesce(array_length(pcd_tipos, 1), 0) >= 1)
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'viajante_passageiros_salvos_pcd_tipos_check'
          AND conrelid = 'public.viajante_passageiros_salvos'::regclass
    ) THEN
        ALTER TABLE public.viajante_passageiros_salvos
            ADD CONSTRAINT viajante_passageiros_salvos_pcd_tipos_check
            CHECK (
                pcd_tipos <@
                ARRAY['fisica_motora', 'intelectual', 'visual', 'auditiva']::text[]
            );
    END IF;
END $$;

CREATE OR REPLACE FUNCTION public.trg_fn_validar_passageiro_salvo()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_documento_normalizado text;
    v_cpf_titular text;
    v_existe boolean;
BEGIN
    IF NEW.tipo_documento = 'cpf' THEN
        v_documento_normalizado :=
            regexp_replace(coalesce(NEW.documento, ''), '[^0-9]', '', 'g');
        IF NOT public.validar_cpf(v_documento_normalizado) THEN
            RAISE EXCEPTION 'CPF inválido.';
        END IF;
    ELSE
        v_documento_normalizado :=
            upper(regexp_replace(coalesce(NEW.documento, ''), '[^[:alnum:]]', '', 'g'));
        IF length(v_documento_normalizado) < 5 OR length(v_documento_normalizado) > 20 THEN
            RAISE EXCEPTION 'Passaporte inválido.';
        END IF;
    END IF;

    IF NEW.tipo_documento = 'cpf' THEN
        SELECT regexp_replace(coalesce(cpf, ''), '[^0-9]', '', 'g')
        INTO v_cpf_titular
        FROM public.perfis
        WHERE id = NEW.user_id;

        IF v_cpf_titular = v_documento_normalizado THEN
            RAISE EXCEPTION 'Você já é o titular da conta e não precisa se cadastrar como acompanhante.';
        END IF;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        SELECT EXISTS (
            SELECT 1
            FROM public.viajante_passageiros_salvos p
            WHERE p.user_id = NEW.user_id
              AND p.id <> OLD.id
              AND CASE
                    WHEN p.tipo_documento = 'cpf'
                    THEN regexp_replace(coalesce(p.documento, ''), '[^0-9]', '', 'g')
                    ELSE upper(regexp_replace(coalesce(p.documento, ''), '[^[:alnum:]]', '', 'g'))
                  END = v_documento_normalizado
        ) INTO v_existe;
    ELSE
        SELECT EXISTS (
            SELECT 1
            FROM public.viajante_passageiros_salvos p
            WHERE p.user_id = NEW.user_id
              AND CASE
                    WHEN p.tipo_documento = 'cpf'
                    THEN regexp_replace(coalesce(p.documento, ''), '[^0-9]', '', 'g')
                    ELSE upper(regexp_replace(coalesce(p.documento, ''), '[^[:alnum:]]', '', 'g'))
                  END = v_documento_normalizado
        ) INTO v_existe;
    END IF;

    IF v_existe THEN
        RAISE EXCEPTION 'Já existe um passageiro cadastrado com este documento.';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validar_passageiro_salvo
ON public.viajante_passageiros_salvos;

CREATE TRIGGER trg_validar_passageiro_salvo
BEFORE INSERT OR UPDATE ON public.viajante_passageiros_salvos
FOR EACH ROW EXECUTE FUNCTION public.trg_fn_validar_passageiro_salvo();
