-- Governança, auditoria, blocklist e proteção de histórico.
-- Pode rodar várias vezes.

ALTER TABLE public.perfis DROP CONSTRAINT IF EXISTS perfis_status_conta_check;
ALTER TABLE public.perfis
    ADD CONSTRAINT perfis_status_conta_check
    CHECK (status_conta IN ('ativa', 'suspensa', 'banida', 'encerrada'));

DO $$
DECLARE r record;
BEGIN
    FOR r IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
        WHERE c.conrelid = 'public.excursoes'::regclass
          AND c.contype = 'f' AND a.attname = 'organizador_id'
          AND c.confrelid = 'public.organizadores'::regclass
    LOOP
        EXECUTE format('ALTER TABLE public.excursoes DROP CONSTRAINT %I', r.conname);
    END LOOP;
    ALTER TABLE public.excursoes
        ADD CONSTRAINT excursoes_organizador_id_fkey
        FOREIGN KEY (organizador_id) REFERENCES public.organizadores(id) ON DELETE RESTRICT;

    FOR r IN
        SELECT c.conname FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=ANY(c.conkey)
        WHERE c.conrelid='public.excursao_passageiros'::regclass
          AND c.contype='f' AND a.attname='user_id'
          AND c.confrelid='auth.users'::regclass
    LOOP EXECUTE format('ALTER TABLE public.excursao_passageiros DROP CONSTRAINT %I', r.conname); END LOOP;
    ALTER TABLE public.excursao_passageiros
        ADD CONSTRAINT excursao_passageiros_user_id_fkey
        FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE RESTRICT;

    FOR r IN
        SELECT c.conname FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=ANY(c.conkey)
        WHERE c.conrelid='public.excursao_lista_espera'::regclass
          AND c.contype='f' AND a.attname='user_id'
          AND c.confrelid='auth.users'::regclass
    LOOP EXECUTE format('ALTER TABLE public.excursao_lista_espera DROP CONSTRAINT %I', r.conname); END LOOP;
    ALTER TABLE public.excursao_lista_espera
        ADD CONSTRAINT excursao_lista_espera_user_id_fkey
        FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE RESTRICT;

    FOR r IN
        SELECT c.conname FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=ANY(c.conkey)
        WHERE c.conrelid='public.excursao_passageiros'::regclass
          AND c.contype='f' AND a.attname='excursao_id'
          AND c.confrelid='public.excursoes'::regclass
    LOOP EXECUTE format('ALTER TABLE public.excursao_passageiros DROP CONSTRAINT %I', r.conname); END LOOP;
    ALTER TABLE public.excursao_passageiros
        ADD CONSTRAINT excursao_passageiros_excursao_id_fkey
        FOREIGN KEY (excursao_id) REFERENCES public.excursoes(id) ON DELETE RESTRICT;

    FOR r IN
        SELECT c.conname FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=ANY(c.conkey)
        WHERE c.conrelid='public.excursao_lista_espera'::regclass
          AND c.contype='f' AND a.attname='excursao_id'
          AND c.confrelid='public.excursoes'::regclass
    LOOP EXECUTE format('ALTER TABLE public.excursao_lista_espera DROP CONSTRAINT %I', r.conname); END LOOP;
    ALTER TABLE public.excursao_lista_espera
        ADD CONSTRAINT excursao_lista_espera_excursao_id_fkey
        FOREIGN KEY (excursao_id) REFERENCES public.excursoes(id) ON DELETE RESTRICT;
END $$;

CREATE TABLE IF NOT EXISTS public.cpfs_bloqueados (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    cpf_hash text NOT NULL UNIQUE,
    motivo text NOT NULL,
    admin_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    ativo boolean DEFAULT true NOT NULL,
    criado_em timestamptz DEFAULT now() NOT NULL,
    atualizado_em timestamptz DEFAULT now() NOT NULL
);
ALTER TABLE public.cpfs_bloqueados ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cpfs_bloqueados FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    admin_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    acao text NOT NULL,
    alvo_tipo text NOT NULL,
    alvo_id text NOT NULL,
    motivo text,
    detalhes jsonb DEFAULT '{}'::jsonb NOT NULL,
    criado_em timestamptz DEFAULT now() NOT NULL
);
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE UPDATE, DELETE ON public.admin_audit_logs FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.trg_fn_audit_immutable()
RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    RAISE EXCEPTION 'Logs de auditoria são imutáveis.';
END $$;
DROP TRIGGER IF EXISTS trg_audit_immutable ON public.admin_audit_logs;
CREATE TRIGGER trg_audit_immutable
BEFORE UPDATE OR DELETE ON public.admin_audit_logs
FOR EACH ROW EXECUTE FUNCTION public.trg_fn_audit_immutable();

DROP POLICY IF EXISTS "Admins leem auditoria" ON public.admin_audit_logs;
CREATE POLICY "Admins leem auditoria" ON public.admin_audit_logs
FOR SELECT TO authenticated USING (public.is_admin());

ALTER TABLE public.viajante_passageiros_salvos
    ADD COLUMN IF NOT EXISTS pcd_consentimento_em timestamptz;
