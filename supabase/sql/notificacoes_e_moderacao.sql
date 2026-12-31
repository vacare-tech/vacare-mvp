-- Moderação v2 e notificações automáticas.
-- Pode rodar várias vezes.

-- 1) Status da excursão: ajustes_solicitados entra na constraint.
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
    CHECK (status IN (
        'rascunho', 'em_analise', 'ajustes_solicitados',
        'publicada', 'rejeitada', 'encerrada'
    ));

-- 2) Trigger de moderação v2 (com separação estrita entre INSERT e UPDATE).
CREATE OR REPLACE FUNCTION public.trg_fn_aprovacao_excursao()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF auth.uid() IS NOT NULL AND NOT COALESCE(public.is_admin(), false) THEN
        IF TG_OP = 'INSERT' THEN
            NEW.verificada := false;
            NEW.motivo_rejeicao := NULL;

            IF NEW.status IN ('ajustes_solicitados', 'rejeitada') THEN
                NEW.status := 'rascunho';
            END IF;

            IF NEW.visibilidade = 'publica' AND NEW.status = 'publicada' THEN
                NEW.status := 'em_analise';
                NEW.verificada := false;
            END IF;

            IF NEW.visibilidade = 'link' THEN
                NEW.verificada := false;
                IF NEW.status NOT IN ('publicada', 'rascunho', 'encerrada') THEN
                    NEW.status := 'rascunho';
                END IF;
            END IF;
        ELSE
            -- Rejeição definitiva: organizador comum não altera nem reenvia.
            IF OLD.status = 'rejeitada' THEN
                RAISE EXCEPTION 'Excursão rejeitada definitivamente não pode ser alterada ou reenviada.';
            END IF;

            IF NEW.status = 'em_analise' OR NEW.visibilidade = 'link' THEN
                NEW.verificada := false;
            ELSE
                NEW.verificada := OLD.verificada;
            END IF;

            IF NEW.status IN ('ajustes_solicitados', 'rejeitada')
               AND NEW.status IS DISTINCT FROM OLD.status THEN
                NEW.status := OLD.status;
            END IF;

            IF NEW.motivo_rejeicao IS DISTINCT FROM OLD.motivo_rejeicao
               AND NOT (
                   (NEW.status = 'em_analise' OR NEW.visibilidade = 'link')
                   AND NEW.motivo_rejeicao IS NULL
               ) THEN
                NEW.motivo_rejeicao := OLD.motivo_rejeicao;
            END IF;

            IF NEW.visibilidade = 'publica' AND NEW.status = 'publicada' THEN
                IF OLD.status = 'publicada'
                   AND OLD.visibilidade = 'publica'
                   AND COALESCE(OLD.verificada, false) = true THEN
                    NULL;
                ELSE
                    NEW.status := 'em_analise';
                    NEW.verificada := false;
                END IF;
            END IF;

            IF NEW.visibilidade = 'link' THEN
                NEW.verificada := false;
                IF NEW.status NOT IN ('publicada', 'rascunho', 'encerrada') THEN
                    NEW.status := 'rascunho';
                END IF;
            END IF;

            IF OLD.status = 'ajustes_solicitados'
               AND (NEW.status = 'em_analise' OR NEW.visibilidade = 'link') THEN
                NEW.motivo_rejeicao := NULL;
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

-- 3) Tabela de notificações.
CREATE TABLE IF NOT EXISTS public.notificacoes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    tipo text NOT NULL,
    titulo text NOT NULL,
    mensagem text NOT NULL,
    link text,
    lida boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notificacoes_user_lida_created
    ON public.notificacoes(user_id, lida, created_at DESC);

ALTER TABLE public.notificacoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notificacoes FROM PUBLIC, anon;
GRANT SELECT, UPDATE, DELETE ON public.notificacoes TO authenticated;

DROP POLICY IF EXISTS "Usuário lê suas notificações" ON public.notificacoes;
CREATE POLICY "Usuário lê suas notificações"
ON public.notificacoes FOR SELECT TO authenticated
USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Usuário marca suas notificações" ON public.notificacoes;
CREATE POLICY "Usuário marca suas notificações"
ON public.notificacoes FOR UPDATE TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Usuário exclui suas notificações" ON public.notificacoes;
CREATE POLICY "Usuário exclui suas notificações"
ON public.notificacoes FOR DELETE TO authenticated
USING (user_id = auth.uid());

-- 4) Helper de inserção usado apenas pelas funções SECURITY DEFINER.
CREATE OR REPLACE FUNCTION public.inserir_notificacao(
    p_user_id uuid,
    p_tipo text,
    p_titulo text,
    p_mensagem text,
    p_link text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF p_user_id IS NULL THEN
        RETURN;
    END IF;
    INSERT INTO public.notificacoes(user_id, tipo, titulo, mensagem, link)
    VALUES (p_user_id, p_tipo, p_titulo, p_mensagem, p_link);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.inserir_notificacao(uuid, text, text, text, text)
    FROM PUBLIC, anon, authenticated;

-- 5) Funções de trigger de notificações (INSERT e UPDATE separados).
CREATE OR REPLACE FUNCTION public.trg_notificar_excursao()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_org_user uuid;
    v_pass record;
    v_admin record;
    v_titulo text := COALESCE(NEW.titulo, 'sua excursão');
BEGIN
    SELECT user_id INTO v_org_user
    FROM public.organizadores
    WHERE id = NEW.organizador_id;

    IF TG_OP = 'INSERT' THEN
        IF NEW.status = 'publicada' AND COALESCE(NEW.verificada, false) = true THEN
            PERFORM public.inserir_notificacao(
                v_org_user, 'excursao_aprovada',
                'Excursão aprovada na vitrine!',
                'A excursão "' || v_titulo || '" foi aprovada e publicada na vitrine Vacare.',
                '/organizador/excursoes/' || NEW.id::text
            );
        END IF;

        IF NEW.status = 'ajustes_solicitados' THEN
            PERFORM public.inserir_notificacao(
                v_org_user, 'excursao_ajustes',
                'Ajustes solicitados em "' || v_titulo || '"',
                COALESCE(NEW.motivo_rejeicao, 'A equipe Vacare solicitou ajustes.'),
                '/organizador/excursoes/' || NEW.id::text
            );
        END IF;

        IF NEW.status = 'rejeitada' THEN
            PERFORM public.inserir_notificacao(
                v_org_user, 'excursao_rejeitada',
                'Excursão rejeitada definitivamente',
                '"' || v_titulo || '": ' || COALESCE(NEW.motivo_rejeicao, 'A equipe Vacare rejeitou esta excursão.'),
                '/organizador/excursoes/' || NEW.id::text
            );
        END IF;

        IF NEW.visibilidade = 'publica' AND NEW.status = 'em_analise' THEN
            FOR v_admin IN SELECT user_id FROM public.admins LOOP
                PERFORM public.inserir_notificacao(
                    v_admin.user_id, 'admin_nova_analise',
                    'Nova excursão para análise',
                    'A excursão pública "' || v_titulo || '" entrou na fila de análise.',
                    '/admin'
                );
            END LOOP;
        END IF;

    ELSIF TG_OP = 'UPDATE' THEN
        IF NEW.status = 'publicada'
           AND COALESCE(NEW.verificada, false) = true
           AND (
               OLD.status IS DISTINCT FROM NEW.status
               OR OLD.verificada IS DISTINCT FROM NEW.verificada
           ) THEN
            PERFORM public.inserir_notificacao(
                v_org_user, 'excursao_aprovada',
                'Excursão aprovada na vitrine!',
                'A excursão "' || v_titulo || '" foi aprovada e publicada na vitrine Vacare.',
                '/organizador/excursoes/' || NEW.id::text
            );
        END IF;

        IF NEW.status = 'ajustes_solicitados'
           AND OLD.status IS DISTINCT FROM NEW.status THEN
            PERFORM public.inserir_notificacao(
                v_org_user, 'excursao_ajustes',
                'Ajustes solicitados em "' || v_titulo || '"',
                COALESCE(NEW.motivo_rejeicao, 'A equipe Vacare solicitou ajustes.'),
                '/organizador/excursoes/' || NEW.id::text
            );
        END IF;

        IF NEW.status = 'rejeitada'
           AND OLD.status IS DISTINCT FROM NEW.status THEN
            PERFORM public.inserir_notificacao(
                v_org_user, 'excursao_rejeitada',
                'Excursão rejeitada definitivamente',
                '"' || v_titulo || '": ' || COALESCE(NEW.motivo_rejeicao, 'A equipe Vacare rejeitou esta excursão.'),
                '/organizador/excursoes/' || NEW.id::text
            );
        END IF;

        IF OLD.decisao_corte IS DISTINCT FROM NEW.decisao_corte
           AND NEW.decisao_corte IN ('confirmada', 'cancelada') THEN
            FOR v_pass IN
                SELECT DISTINCT user_id
                FROM public.excursao_passageiros
                WHERE excursao_id = NEW.id
                  AND user_id IS NOT NULL
                  AND status_pagamento <> 'cancelado'
                  AND status_aprovacao = 'aprovado'
            LOOP
                PERFORM public.inserir_notificacao(
                    v_pass.user_id,
                    CASE WHEN NEW.decisao_corte = 'confirmada'
                         THEN 'viagem_confirmada' ELSE 'viagem_cancelada' END,
                    CASE WHEN NEW.decisao_corte = 'confirmada'
                         THEN 'Viagem confirmada!' ELSE 'Viagem cancelada pelo organizador' END,
                    CASE WHEN NEW.decisao_corte = 'confirmada'
                         THEN 'A saída de "' || v_titulo || '" foi confirmada pelo organizador.'
                         ELSE 'A excursão "' || v_titulo || '" foi cancelada pelo organizador.' END,
                    '/excursoes/' || NEW.id::text
                );
            END LOOP;
        END IF;

        IF NEW.visibilidade = 'publica'
           AND NEW.status = 'em_analise'
           AND OLD.status IS DISTINCT FROM NEW.status THEN
            FOR v_admin IN SELECT user_id FROM public.admins LOOP
                PERFORM public.inserir_notificacao(
                    v_admin.user_id, 'admin_nova_analise',
                    'Excursão enviada para análise',
                    'A excursão pública "' || v_titulo || '" está aguardando análise.',
                    '/admin'
                );
            END LOOP;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notificar_excursao ON public.excursoes;
CREATE TRIGGER trg_notificar_excursao
    AFTER INSERT OR UPDATE ON public.excursoes
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_notificar_excursao();

CREATE OR REPLACE FUNCTION public.trg_notificar_passageiro()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_org_user uuid;
    v_titulo text;
BEGIN
    SELECT o.user_id, COALESCE(e.titulo, 'sua excursão')
      INTO v_org_user, v_titulo
    FROM public.excursoes e
    LEFT JOIN public.organizadores o ON o.id = e.organizador_id
    WHERE e.id = NEW.excursao_id;

    IF TG_OP = 'INSERT' THEN
        IF NEW.origem = 'site' THEN
            PERFORM public.inserir_notificacao(
                v_org_user,
                CASE WHEN NEW.status_aprovacao = 'pendente'
                     THEN 'solicitacao_pendente' ELSE 'nova_reserva' END,
                CASE WHEN NEW.status_aprovacao = 'pendente'
                     THEN 'Nova solicitação aguardando aprovação'
                     ELSE 'Nova reserva recebida!' END,
                CASE WHEN NEW.status_aprovacao = 'pendente'
                     THEN COALESCE(NEW.nome_completo, 'Um viajante') || ' pediu vaga em "' || v_titulo || '".'
                     ELSE COALESCE(NEW.nome_completo, 'Um viajante') || ' reservou vaga em "' || v_titulo || '".' END,
                '/organizador/excursoes/' || NEW.excursao_id::text
            );
        END IF;

    ELSIF TG_OP = 'UPDATE' THEN
        IF OLD.status_aprovacao = 'pendente'
           AND NEW.status_aprovacao = 'aprovado' THEN
            PERFORM public.inserir_notificacao(
                NEW.user_id, 'solicitacao_aprovada',
                'Sua vaga foi aprovada!',
                'O organizador aprovou sua vaga em "' || v_titulo || '".',
                '/excursoes/' || NEW.excursao_id::text
            );
        END IF;

        IF OLD.status_aprovacao = 'pendente'
           AND NEW.status_aprovacao = 'recusado' THEN
            PERFORM public.inserir_notificacao(
                NEW.user_id, 'solicitacao_recusada',
                'Solicitação de vaga recusada',
                'O organizador recusou a solicitação para "' || v_titulo || '".',
                '/minha-conta/viagens'
            );
        END IF;

        IF OLD.status_pagamento IS DISTINCT FROM NEW.status_pagamento
           AND NEW.status_pagamento IN ('sinal', 'quitado')
           AND NEW.status_aprovacao = 'aprovado' THEN
            PERFORM public.inserir_notificacao(
                NEW.user_id, 'pagamento_atualizado',
                'Pagamento atualizado pelo organizador',
                'Seu pagamento em "' || v_titulo || '" foi marcado como ' || NEW.status_pagamento || '.',
                '/minha-conta/viagens'
            );
        END IF;

        IF OLD.status_pagamento IS DISTINCT FROM NEW.status_pagamento
           AND NEW.status_pagamento = 'cancelado'
           AND COALESCE(OLD.status_aprovacao, '') <> 'recusado'
           AND COALESCE(NEW.status_aprovacao, '') <> 'recusado' THEN
            PERFORM public.inserir_notificacao(
                v_org_user, 'reserva_cancelada',
                'Uma reserva foi cancelada',
                'A reserva de ' || COALESCE(NEW.nome_completo, 'um passageiro') || ' em "' || v_titulo || '" foi cancelada.',
                '/organizador/excursoes/' || NEW.excursao_id::text
            );
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notificar_passageiro ON public.excursao_passageiros;
CREATE TRIGGER trg_notificar_passageiro
    AFTER INSERT OR UPDATE ON public.excursao_passageiros
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_notificar_passageiro();

CREATE OR REPLACE FUNCTION public.trg_notificar_lista_espera()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_org_user uuid;
    v_titulo text;
BEGIN
    SELECT o.user_id, COALESCE(e.titulo, 'sua excursão')
      INTO v_org_user, v_titulo
    FROM public.excursoes e
    LEFT JOIN public.organizadores o ON o.id = e.organizador_id
    WHERE e.id = NEW.excursao_id;

    IF TG_OP = 'INSERT' THEN
        PERFORM public.inserir_notificacao(
            v_org_user, 'lista_espera_nova',
            'Novo interessado na lista de espera',
            COALESCE(NEW.nome_completo, 'Um viajante') || ' entrou na lista de espera de "' || v_titulo || '".',
            '/organizador/excursoes/' || NEW.excursao_id::text
        );

    ELSIF TG_OP = 'UPDATE' THEN
        IF OLD.status IS DISTINCT FROM NEW.status
           AND NEW.status = 'convidado' THEN
            PERFORM public.inserir_notificacao(
                NEW.user_id, 'lista_espera_convite',
                'Surgiu vaga! O organizador chamou você',
                'Você foi chamado na lista de espera de "' || v_titulo || '".',
                '/excursoes/' || NEW.excursao_id::text
            );
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notificar_lista_espera ON public.excursao_lista_espera;
CREATE TRIGGER trg_notificar_lista_espera
    AFTER INSERT OR UPDATE ON public.excursao_lista_espera
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_notificar_lista_espera();