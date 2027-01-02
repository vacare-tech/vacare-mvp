-- Foto de perfil centralizada para viajantes, organizadores e admins.
-- Pode rodar várias vezes.

ALTER TABLE public.perfis
    ADD COLUMN IF NOT EXISTS foto_url text;

UPDATE public.perfis p
SET foto_url = o.foto_url
FROM public.organizadores o
WHERE o.user_id = p.id
  AND p.foto_url IS NULL
  AND o.foto_url IS NOT NULL;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'perfis-fotos',
    'perfis-fotos',
    true,
    4194304,
    ARRAY['image/jpeg','image/png','image/webp']::text[]
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Leitura pública fotos de perfis" ON storage.objects;
CREATE POLICY "Leitura pública fotos de perfis"
ON storage.objects FOR SELECT TO public
USING (bucket_id = 'perfis-fotos');
