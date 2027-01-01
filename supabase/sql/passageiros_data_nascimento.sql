-- Data de nascimento dos passageiros salvos.
-- Pode rodar várias vezes.

ALTER TABLE public.viajante_passageiros_salvos
    ADD COLUMN IF NOT EXISTS data_nascimento date;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'viajante_passageiros_salvos_data_nascimento_check'
          AND conrelid = 'public.viajante_passageiros_salvos'::regclass
    ) THEN
        ALTER TABLE public.viajante_passageiros_salvos
            ADD CONSTRAINT viajante_passageiros_salvos_data_nascimento_check
            CHECK (
                data_nascimento IS NULL
                OR (
                    data_nascimento >= DATE '1900-01-01'
                    AND data_nascimento <= CURRENT_DATE
                )
            );
    END IF;
END $$;

-- Permite que cada usuário autenticado leia somente o próprio perfil.
-- Isso corrige telas que consultam public.perfis.cpf diretamente.
ALTER TABLE public.perfis ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.perfis TO authenticated;

DROP POLICY IF EXISTS "Usuário lê próprio perfil" ON public.perfis;
CREATE POLICY "Usuário lê próprio perfil"
ON public.perfis
FOR SELECT
TO authenticated
USING (auth.uid() = id);
