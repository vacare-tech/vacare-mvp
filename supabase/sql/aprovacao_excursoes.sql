-- Aprovação obrigatória para excursões da vitrine pública.
-- Este arquivo pode rodar várias vezes.

ALTER TABLE public.excursoes
    ADD COLUMN IF NOT EXISTS motivo_rejeicao text;

-- Remove a constraint antiga de status de forma segura, mesmo se o nome variar.
DO $$
DECLARE
    r record;
BEGIN
    FOR r IN (
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'public.excursoes'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) ILIKE '%status%'
          AND pg_get_constraintdef(oid) ILIKE '%rascunho%'
    ) LOOP
        EXECUTE 'ALTER TABLE public.excursoes DROP CONSTRAINT IF EXISTS '
            || quote_ident(r.conname);
    END LOOP;
END $$;

ALTER TABLE public.excursoes DROP CONSTRAINT IF EXISTS excursoes_status_check;
ALTER TABLE public.excursoes
    ADD CONSTRAINT excursoes_status_check
    CHECK (status IN ('rascunho', 'em_analise', 'publicada', 'rejeitada', 'encerrada'));

-- Trigger novo com nome posterior ao trg_proteger_excursao, para rodar por último.
CREATE OR REPLACE FUNCTION public.trg_fn_aprovacao_excursao()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Admin tem permissão total. Organizador comum segue as regras abaixo.
    IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
        IF TG_OP = 'INSERT' THEN
            NEW.verificada := false;
            NEW.motivo_rejeicao := NULL;
            IF NEW.status = 'rejeitada' THEN
                NEW.status := 'rascunho';
            END IF;
        ELSE
            IF NEW.status = 'em_analise' OR NEW.visibilidade = 'link' THEN
                NEW.verificada := false;
            ELSE
                NEW.verificada := OLD.verificada;
            END IF;

            -- Organizador não pode escolher rejeitada diretamente.
            IF NEW.status = 'rejeitada' AND OLD.status <> 'rejeitada' THEN
                NEW.status := OLD.status;
            END IF;

            -- Motivo só pode ser limpo ao reenviar para análise ou trocar para só por link.
            IF NEW.motivo_rejeicao IS DISTINCT FROM OLD.motivo_rejeicao
               AND NOT (
                   (NEW.status = 'em_analise' OR NEW.visibilidade = 'link')
                   AND NEW.motivo_rejeicao IS NULL
               ) THEN
                NEW.motivo_rejeicao := OLD.motivo_rejeicao;
            END IF;
        END IF;

        -- Regra principal da vitrine pública.
        IF NEW.visibilidade = 'publica' AND NEW.status = 'publicada' THEN
            IF TG_OP = 'UPDATE'
               AND OLD.status = 'publicada'
               AND OLD.visibilidade = 'publica'
               AND COALESCE(OLD.verificada, false) = true THEN
                -- Mantém publicada porque já era publicada, pública e verificada.
                NULL;
            ELSE
                NEW.status := 'em_analise';
                NEW.verificada := false;
            END IF;
        END IF;

        -- Só por link: publicação instantânea, sem verificação.
        IF NEW.visibilidade = 'link' THEN
            NEW.verificada := false;
            IF NEW.status NOT IN ('publicada', 'rascunho', 'encerrada') THEN
                NEW.status := 'rascunho';
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_zz_aprovacao_excursao ON public.excursoes;
CREATE TRIGGER trg_zz_aprovacao_excursao
    BEFORE INSERT OR UPDATE ON public.excursoes
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_fn_aprovacao_excursao();

-- Conferir policies de leitura/edição.
ALTER TABLE public.excursoes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Excursões publicadas visíveis para todos" ON public.excursoes;
CREATE POLICY "Excursões publicadas visíveis para todos"
ON public.excursoes
FOR SELECT
TO anon, authenticated
USING (status = 'publicada');

DROP POLICY IF EXISTS "Organizadores veem suas próprias excursões" ON public.excursoes;
CREATE POLICY "Organizadores veem suas próprias excursões"
ON public.excursoes
FOR SELECT
TO authenticated
USING (organizador_id = public.meu_organizador_id());

DROP POLICY IF EXISTS "Admins veem todas as excursões" ON public.excursoes;
CREATE POLICY "Admins veem todas as excursões"
ON public.excursoes
FOR SELECT
TO authenticated
USING (public.is_admin());

DROP POLICY IF EXISTS "Organizadores e admins podem atualizar excursões" ON public.excursoes;
CREATE POLICY "Organizadores e admins podem atualizar excursões"
ON public.excursoes
FOR UPDATE
TO authenticated
USING (organizador_id = public.meu_organizador_id() OR public.is_admin())
WITH CHECK (organizador_id = public.meu_organizador_id() OR public.is_admin());