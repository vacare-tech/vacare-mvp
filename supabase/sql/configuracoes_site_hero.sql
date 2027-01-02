-- Configurações públicas do site e imagem do Hero.
-- Pode rodar várias vezes.

CREATE TABLE IF NOT EXISTS public.configuracoes_site (
    chave text PRIMARY KEY,
    valor text,
    atualizado_em timestamptz NOT NULL DEFAULT now(),
    atualizado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.configuracoes_site ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Configurações públicas para leitura" ON public.configuracoes_site;
CREATE POLICY "Configurações públicas para leitura"
ON public.configuracoes_site FOR SELECT TO public
USING (true);

DROP POLICY IF EXISTS "Bloquear escrita direta configurações" ON public.configuracoes_site;
CREATE POLICY "Bloquear escrita direta configurações"
ON public.configuracoes_site FOR INSERT TO authenticated
WITH CHECK (false);

DROP POLICY IF EXISTS "Bloquear atualização direta configurações" ON public.configuracoes_site;
CREATE POLICY "Bloquear atualização direta configurações"
ON public.configuracoes_site FOR UPDATE TO authenticated
USING (false)
WITH CHECK (false);

DROP POLICY IF EXISTS "Bloquear exclusão direta configurações" ON public.configuracoes_site;
CREATE POLICY "Bloquear exclusão direta configurações"
ON public.configuracoes_site FOR DELETE TO authenticated
USING (false);

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'site-assets',
    'site-assets',
    true,
    5242880,
    ARRAY['image/jpeg','image/png','image/webp']::text[]
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Leitura pública site-assets" ON storage.objects;
CREATE POLICY "Leitura pública site-assets"
ON storage.objects FOR SELECT TO public
USING (bucket_id = 'site-assets');
