-- Unicidade por pessoa ativa em cada excursão.
-- Pode rodar várias vezes.

-- Remove constraints UNIQUE antigas por usuário, caso existam.
DO $$
DECLARE
    r record;
BEGIN
    FOR r IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_namespace n ON n.oid = t.relnamespace
        WHERE n.nspname = 'public'
          AND t.relname = 'excursao_passageiros'
          AND c.contype = 'u'
          AND (
            (SELECT array_agg(a.attname::text ORDER BY a.attname::text)
             FROM unnest(c.conkey) WITH ORDINALITY k(attnum, ord)
             JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum)
             = ARRAY['excursao_id','user_id']::text[]
            OR
            (SELECT array_agg(a.attname::text ORDER BY a.attname::text)
             FROM unnest(c.conkey) WITH ORDINALITY k(attnum, ord)
             JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum)
             = ARRAY['excursao_id','viajante_id']::text[]
          )
    LOOP
        EXECUTE format('ALTER TABLE public.excursao_passageiros DROP CONSTRAINT %I', r.conname);
    END LOOP;
END $$;

-- Remove indexes UNIQUE antigos por usuário, caso existam.
DO $$
DECLARE
    r record;
BEGIN
    FOR r IN
        SELECT ic.relname AS index_name
        FROM pg_index i
        JOIN pg_class ic ON ic.oid = i.indexrelid
        WHERE i.indrelid = 'public.excursao_passageiros'::regclass
          AND i.indisunique
          AND NOT i.indisprimary
          AND i.indnkeyatts = 2
          AND (
            (SELECT array_agg(a.attname::text ORDER BY a.attname::text)
             FROM unnest(i.indkey::smallint[]) WITH ORDINALITY k(attnum, ord)
             JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum)
             = ARRAY['excursao_id','user_id']::text[]
            OR
            (SELECT array_agg(a.attname::text ORDER BY a.attname::text)
             FROM unnest(i.indkey::smallint[]) WITH ORDINALITY k(attnum, ord)
             JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum)
             = ARRAY['excursao_id','viajante_id']::text[]
          )
    LOOP
        EXECUTE format('DROP INDEX IF EXISTS public.%I', r.index_name);
    END LOOP;
END $$;

-- Impede corrida simultânea: mesma pessoa ativa na mesma excursão.
CREATE UNIQUE INDEX IF NOT EXISTS idx_excursao_passageiros_documento_ativo_unique
ON public.excursao_passageiros (
    excursao_id,
    (regexp_replace(upper(trim(coalesce(documento, ''))), '[^A-Z0-9]', '', 'g'))
)
WHERE regexp_replace(upper(trim(coalesce(documento, ''))), '[^A-Z0-9]', '', 'g') <> ''
  AND status_pagamento IS DISTINCT FROM 'cancelado'
  AND status_aprovacao IS DISTINCT FROM 'recusado';

CREATE OR REPLACE FUNCTION public.bloquear_documento_duplicado_ativo()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_documento_normalizado text;
BEGIN
    v_documento_normalizado :=
        regexp_replace(upper(trim(coalesce(NEW.documento, ''))), '[^A-Z0-9]', '', 'g');

    IF v_documento_normalizado = '' THEN
        RETURN NEW;
    END IF;

    IF NEW.status_pagamento IS DISTINCT FROM 'cancelado'
       AND NEW.status_aprovacao IS DISTINCT FROM 'recusado'
       AND EXISTS (
           SELECT 1
           FROM public.excursao_passageiros p
           WHERE p.id IS DISTINCT FROM NEW.id
             AND p.excursao_id = NEW.excursao_id
             AND p.status_pagamento IS DISTINCT FROM 'cancelado'
             AND p.status_aprovacao IS DISTINCT FROM 'recusado'
             AND regexp_replace(
                   upper(trim(coalesce(p.documento, ''))),
                   '[^A-Z0-9]',
                   '',
                   'g'
                 ) = v_documento_normalizado
       ) THEN
        RAISE EXCEPTION 'Já existe uma reserva ativa para este documento nesta excursão.'
            USING ERRCODE = '23505';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_bloquear_documento_duplicado_ativo
ON public.excursao_passageiros;

CREATE TRIGGER trg_bloquear_documento_duplicado_ativo
BEFORE INSERT OR UPDATE OF documento, status_pagamento, status_aprovacao
ON public.excursao_passageiros
FOR EACH ROW
EXECUTE FUNCTION public.bloquear_documento_duplicado_ativo();