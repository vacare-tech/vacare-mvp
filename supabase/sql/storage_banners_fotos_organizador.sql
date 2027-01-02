-- Upload de banners de excursões e fotos de organizadores.
-- Pode rodar várias vezes.

ALTER TABLE public.organizadores
    ADD COLUMN IF NOT EXISTS foto_url text,
    ADD COLUMN IF NOT EXISTS bio text;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'excursoes-banners',
    'excursoes-banners',
    true,
    4194304,
    ARRAY['image/jpeg','image/png','image/webp']::text[]
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'organizadores-fotos',
    'organizadores-fotos',
    true,
    4194304,
    ARRAY['image/jpeg','image/png','image/webp']::text[]
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Leitura pública banners" ON storage.objects;
CREATE POLICY "Leitura pública banners"
ON storage.objects FOR SELECT TO public
USING (bucket_id = 'excursoes-banners');

DROP POLICY IF EXISTS "Leitura pública fotos organizador" ON storage.objects;
CREATE POLICY "Leitura pública fotos organizador"
ON storage.objects FOR SELECT TO public
USING (bucket_id = 'organizadores-fotos');

DROP POLICY IF EXISTS "Usuário envia banner na própria pasta" ON storage.objects;
CREATE POLICY "Usuário envia banner na própria pasta"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
    bucket_id = 'excursoes-banners'
    AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "Usuário atualiza banner na própria pasta" ON storage.objects;
CREATE POLICY "Usuário atualiza banner na própria pasta"
ON storage.objects FOR UPDATE TO authenticated
USING (
    bucket_id = 'excursoes-banners'
    AND (storage.foldername(name))[1] = auth.uid()::text
)
WITH CHECK (
    bucket_id = 'excursoes-banners'
    AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "Usuário envia foto na própria pasta" ON storage.objects;
CREATE POLICY "Usuário envia foto na própria pasta"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
    bucket_id = 'organizadores-fotos'
    AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "Usuário atualiza foto na própria pasta" ON storage.objects;
CREATE POLICY "Usuário atualiza foto na própria pasta"
ON storage.objects FOR UPDATE TO authenticated
USING (
    bucket_id = 'organizadores-fotos'
    AND (storage.foldername(name))[1] = auth.uid()::text
)
WITH CHECK (
    bucket_id = 'organizadores-fotos'
    AND (storage.foldername(name))[1] = auth.uid()::text
);
