-- Avaliações públicas de organizadores.
-- Pode rodar várias vezes.

CREATE TABLE IF NOT EXISTS public.avaliacoes_organizadores (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organizador_id uuid NOT NULL REFERENCES public.organizadores(id) ON DELETE RESTRICT,
    excursao_id uuid NOT NULL REFERENCES public.excursoes(id) ON DELETE RESTRICT,
    viajante_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    nota integer NOT NULL CHECK (nota >= 0 AND nota <= 5),
    comentario text NOT NULL,
    palavras_chave text[] NOT NULL DEFAULT '{}'::text[],
    criado_em timestamptz NOT NULL DEFAULT now(),
    atualizado_em timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT avaliacoes_organizadores_excursao_viajante_key UNIQUE (excursao_id, viajante_id)
);

CREATE INDEX IF NOT EXISTS idx_avaliacoes_organizadores_organizador_id
    ON public.avaliacoes_organizadores(organizador_id);
CREATE INDEX IF NOT EXISTS idx_avaliacoes_organizadores_viajante_id
    ON public.avaliacoes_organizadores(viajante_id);

ALTER TABLE public.avaliacoes_organizadores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Avaliações públicas para leitura" ON public.avaliacoes_organizadores;
CREATE POLICY "Avaliações públicas para leitura"
ON public.avaliacoes_organizadores FOR SELECT TO public
USING (true);

DROP POLICY IF EXISTS "Bloquear escrita direta avaliações" ON public.avaliacoes_organizadores;
CREATE POLICY "Bloquear escrita direta avaliações"
ON public.avaliacoes_organizadores FOR INSERT TO authenticated
WITH CHECK (false);

DROP POLICY IF EXISTS "Bloquear atualização direta avaliações" ON public.avaliacoes_organizadores;
CREATE POLICY "Bloquear atualização direta avaliações"
ON public.avaliacoes_organizadores FOR UPDATE TO authenticated
USING (false)
WITH CHECK (false);

DROP POLICY IF EXISTS "Bloquear exclusão direta avaliações" ON public.avaliacoes_organizadores;
CREATE POLICY "Bloquear exclusão direta avaliações"
ON public.avaliacoes_organizadores FOR DELETE TO authenticated
USING (false);
