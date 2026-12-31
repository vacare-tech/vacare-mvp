-- CPF obrigatório para ações sensíveis, preservando contas antigas.
-- Pode rodar várias vezes.

ALTER TABLE public.perfis ADD COLUMN IF NOT EXISTS cpf text;

CREATE OR REPLACE FUNCTION public.validar_cpf(p_cpf text)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
    v text := regexp_replace(coalesce(p_cpf, ''), '[^0-9]', '', 'g');
    i int;
    soma int := 0;
    digito int;
BEGIN
    IF length(v) <> 11 OR v ~ '^([0-9])\1{10}$' THEN RETURN false; END IF;
    FOR i IN 1..9 LOOP soma := soma + (substr(v,i,1)::int * (11-i)); END LOOP;
    digito := 11 - (soma % 11);
    IF digito >= 10 THEN digito := 0; END IF;
    IF digito <> substr(v,10,1)::int THEN RETURN false; END IF;
    soma := 0;
    FOR i IN 1..10 LOOP soma := soma + (substr(v,i,1)::int * (12-i)); END LOOP;
    digito := 11 - (soma % 11);
    IF digito >= 10 THEN digito := 0; END IF;
    RETURN digito = substr(v,11,1)::int;
END;
$$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'perfis_cpf_check' AND conrelid = 'public.perfis'::regclass
    ) THEN
        ALTER TABLE public.perfis
            ADD CONSTRAINT perfis_cpf_check
            CHECK (cpf IS NULL OR (cpf ~ '^[0-9]{11}$' AND public.validar_cpf(cpf)));
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_perfis_cpf_unico
    ON public.perfis(cpf) WHERE cpf IS NOT NULL;

CREATE OR REPLACE FUNCTION public.usuario_tem_cpf(p_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.perfis
        WHERE id = p_user_id
          AND cpf IS NOT NULL
          AND cpf ~ '^[0-9]{11}$'
          AND public.validar_cpf(cpf)
    );
$$;

REVOKE EXECUTE ON FUNCTION public.validar_cpf(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.validar_cpf(text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.usuario_tem_cpf(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.usuario_tem_cpf(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.trg_fn_exigir_cpf_cadastro()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF auth.uid() IS NOT NULL
       AND NOT COALESCE(public.is_admin(), false)
       AND NOT public.usuario_tem_cpf(auth.uid()) THEN
        RAISE EXCEPTION 'Complete seu cadastro informando seu CPF antes de realizar esta ação.';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_exigir_cpf_lista_espera ON public.excursao_lista_espera;
CREATE TRIGGER trg_exigir_cpf_lista_espera
    BEFORE INSERT ON public.excursao_lista_espera
    FOR EACH ROW EXECUTE FUNCTION public.trg_fn_exigir_cpf_cadastro();

DROP TRIGGER IF EXISTS trg_exigir_cpf_passageiros_salvos ON public.viajante_passageiros_salvos;
CREATE TRIGGER trg_exigir_cpf_passageiros_salvos
    BEFORE INSERT ON public.viajante_passageiros_salvos
    FOR EACH ROW EXECUTE FUNCTION public.trg_fn_exigir_cpf_cadastro();

DROP TRIGGER IF EXISTS trg_exigir_cpf_organizador ON public.organizadores;
CREATE TRIGGER trg_exigir_cpf_organizador
    BEFORE INSERT ON public.organizadores
    FOR EACH ROW EXECUTE FUNCTION public.trg_fn_exigir_cpf_cadastro();

DROP TRIGGER IF EXISTS trg_exigir_cpf_excursao ON public.excursoes;
CREATE TRIGGER trg_exigir_cpf_excursao
    BEFORE INSERT ON public.excursoes
    FOR EACH ROW EXECUTE FUNCTION public.trg_fn_exigir_cpf_cadastro();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_cpf text;
    v_cadastro_organizador text;
BEGIN
    IF TG_OP = 'INSERT' THEN
        v_cpf := regexp_replace(coalesce(NEW.raw_user_meta_data->>'cpf', ''), '[^0-9]', '', 'g');
        IF v_cpf <> '' AND NOT public.validar_cpf(v_cpf) THEN
            RAISE EXCEPTION 'CPF inválido.';
        END IF;

        INSERT INTO public.perfis (id, nome, role, cpf)
        VALUES (
            NEW.id,
            coalesce(NEW.raw_user_meta_data->>'full_name', ''),
            'viajante',
            NULLIF(v_cpf, '')
        )
        ON CONFLICT (id) DO NOTHING;

        v_cadastro_organizador := NEW.raw_user_meta_data->>'cadastro_organizador';
        IF v_cadastro_organizador = 'true' THEN
            INSERT INTO public.organizadores (user_id, nome, email, whatsapp, cidade, experiencia, status)
            VALUES (
                NEW.id,
                coalesce(NEW.raw_user_meta_data->>'full_name', ''),
                NEW.email,
                coalesce(NEW.raw_user_meta_data->>'whatsapp', ''),
                coalesce(NEW.raw_user_meta_data->>'cidade', ''),
                coalesce(NEW.raw_user_meta_data->>'experiencia', ''),
                'pendente'
            )
            ON CONFLICT (user_id) DO NOTHING;
        END IF;

    ELSIF TG_OP = 'UPDATE' THEN
        -- Só sincroniza CPF se os metadados mudaram e veio um CPF preenchido (nunca apaga CPF já salvo nem roda em login comum).
        IF NEW.raw_user_meta_data IS DISTINCT FROM OLD.raw_user_meta_data
           AND NEW.raw_user_meta_data ? 'cpf' THEN
            v_cpf := regexp_replace(coalesce(NEW.raw_user_meta_data->>'cpf', ''), '[^0-9]', '', 'g');
            IF v_cpf <> '' THEN
                IF NOT public.validar_cpf(v_cpf) THEN
                    RAISE EXCEPTION 'CPF inválido.';
                END IF;
                UPDATE public.perfis SET cpf = v_cpf WHERE id = NEW.id;
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT OR UPDATE ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.reservar_vagas_excursao(p_excursao_id uuid, p_passageiros jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_user_id uuid := auth.uid();
    v_exc record;
    v_ativos int;
    v_quantidade int;
    v_item jsonb;
    v_nome text; v_documento text; v_documento_normalizado text;
    v_whatsapp text; v_ponto text; v_emergencia_nome text; v_emergencia_telefone text;
    v_documentos text[] := ARRAY[]::text[];
    v_ids uuid[] := ARRAY[]::uuid[];
    v_novo_id uuid;
BEGIN
    IF v_user_id IS NULL THEN RETURN jsonb_build_object('ok',false,'motivo','nao_autenticado'); END IF;
    IF NOT public.usuario_tem_cpf(v_user_id) THEN
        RETURN jsonb_build_object('ok',false,'motivo','cpf_pendente');
    END IF;
    IF jsonb_typeof(p_passageiros) <> 'array' OR jsonb_array_length(p_passageiros)<1 OR jsonb_array_length(p_passageiros)>10 THEN
        RETURN jsonb_build_object('ok',false,'motivo','quantidade_invalida');
    END IF;
    v_quantidade := jsonb_array_length(p_passageiros);
    SELECT * INTO v_exc FROM public.excursoes WHERE id=p_excursao_id FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'motivo','nao_encontrada'); END IF;
    IF v_exc.status <> 'publicada' OR v_exc.decisao_corte='cancelada' THEN RETURN jsonb_build_object('ok',false,'motivo','indisponivel'); END IF;
    SELECT count(*) INTO v_ativos FROM public.excursao_passageiros
      WHERE excursao_id=p_excursao_id AND status_pagamento <> 'cancelado' AND status_aprovacao='aprovado';
    IF v_ativos + v_quantidade > COALESCE(v_exc.vagas_totais,v_exc.vagas_disponiveis,40) THEN
        RETURN jsonb_build_object('ok',false,'motivo','vagas_insuficientes','vagas_livres',GREATEST(0,COALESCE(v_exc.vagas_totais,v_exc.vagas_disponiveis,40)-v_ativos));
    END IF;
    FOR v_item IN SELECT value FROM jsonb_array_elements(p_passageiros) LOOP
        IF jsonb_typeof(v_item) <> 'object' THEN RETURN jsonb_build_object('ok',false,'motivo','passageiro_invalido'); END IF;
        v_nome:=trim(coalesce(v_item->>'nome_completo','')); v_documento:=trim(coalesce(v_item->>'documento',''));
        v_whatsapp:=regexp_replace(coalesce(v_item->>'whatsapp',''),'[^0-9]','','g');
        v_ponto:=trim(coalesce(v_item->>'ponto_embarque','')); v_emergencia_nome:=trim(coalesce(v_item->>'contato_emergencia_nome',''));
        v_emergencia_telefone:=regexp_replace(coalesce(v_item->>'contato_emergencia_telefone',''),'[^0-9]','','g');
        IF v_nome='' OR position('@' in v_nome)>0 OR array_length(regexp_split_to_array(trim(regexp_replace(v_nome,'\s+',' ','g')),'\s+'),1)<2 OR v_documento='' OR v_whatsapp !~ '^[0-9]{10,11}$' OR v_ponto='' OR v_emergencia_nome='' OR v_emergencia_telefone !~ '^[0-9]{10,11}$' THEN
            RETURN jsonb_build_object('ok',false,'motivo','passageiro_invalido');
        END IF;
        v_documento_normalizado:=lower(regexp_replace(v_documento,'[^[:alnum:]]','','g'));
        IF v_documento_normalizado='' OR v_documento_normalizado=ANY(v_documentos) THEN RETURN jsonb_build_object('ok',false,'motivo','documento_duplicado'); END IF;
        IF EXISTS(SELECT 1 FROM public.excursao_passageiros p WHERE p.excursao_id=p_excursao_id AND p.status_pagamento <> 'cancelado' AND p.status_aprovacao IN ('aprovado','pendente') AND lower(regexp_replace(coalesce(p.documento,''),'[^[:alnum:]]','','g'))=v_documento_normalizado) THEN
            RETURN jsonb_build_object('ok',false,'motivo','documento_duplicado');
        END IF;
        v_documentos:=array_append(v_documentos,v_documento_normalizado);
    END LOOP;
    FOR v_item IN SELECT value FROM jsonb_array_elements(p_passageiros) LOOP
        v_nome:=trim(v_item->>'nome_completo'); v_documento:=trim(v_item->>'documento'); v_whatsapp:=regexp_replace(coalesce(v_item->>'whatsapp',''),'[^0-9]','','g');
        v_ponto:=trim(v_item->>'ponto_embarque'); v_emergencia_nome:=trim(v_item->>'contato_emergencia_nome'); v_emergencia_telefone:=regexp_replace(coalesce(v_item->>'contato_emergencia_telefone',''),'[^0-9]','','g');
        INSERT INTO public.excursao_passageiros(excursao_id,user_id,nome_completo,documento,whatsapp,ponto_embarque,contato_emergencia_nome,contato_emergencia_telefone,valor_total,valor_pago,status_pagamento,status_aprovacao,origem)
        VALUES(p_excursao_id,v_user_id,v_nome,v_documento,v_whatsapp,v_ponto,v_emergencia_nome,v_emergencia_telefone,COALESCE(v_exc.preco,0),0,'pendente',CASE WHEN v_exc.aprovacao_passageiros='manual' THEN 'pendente' ELSE 'aprovado' END,'site')
        RETURNING id INTO v_novo_id; v_ids:=array_append(v_ids,v_novo_id);
    END LOOP;
    IF v_exc.aprovacao_passageiros='automatica' THEN
        UPDATE public.excursoes SET vagas_disponiveis=GREATEST(0,COALESCE(vagas_totais,vagas_disponiveis,40)-(v_ativos+v_quantidade)) WHERE id=p_excursao_id;
    END IF;
    RETURN jsonb_build_object('ok',true,'ids',to_jsonb(v_ids),'status_aprovacao',CASE WHEN v_exc.aprovacao_passageiros='manual' THEN 'pendente' ELSE 'aprovado' END);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.reservar_vagas_excursao(uuid,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reservar_vagas_excursao(uuid,jsonb) TO authenticated;