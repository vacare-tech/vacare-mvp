-- =========================================================================
-- SCRIPT SQL: Função e Trigger public.handle_new_user()
-- =========================================================================
-- ATENÇÃO: Revise esta função contra a função atual do banco antes de aplicar,
-- para garantir que não haja conflitos com triggers ou metadados existentes.
-- =========================================================================

-- Cria ou substitui a função do trigger para novos usuários
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_cadastro_organizador TEXT;
BEGIN
    -- 1. Insere sempre o perfil básico do usuário com role FIXO 'viajante' (IGNORANDO qualquer tentativa externa de definir role)
    INSERT INTO public.perfis (id, nome, role)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
        'viajante' -- FIXO: NUNCA lido de raw_user_meta_data
    )
    ON CONFLICT (id) DO NOTHING;

    -- 2. Verifica se a requisição veio do fluxo de cadastro de organizador
    v_cadastro_organizador := NEW.raw_user_meta_data->>'cadastro_organizador';

    IF v_cadastro_organizador = 'true' THEN
        -- Insere na tabela public.organizadores com status FIXO 'pendente' (IGNORANDO qualquer status enviado externamente)
        INSERT INTO public.organizadores (user_id, nome, email, whatsapp, cidade, experiencia, status)
        VALUES (
            NEW.id,
            COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
            NEW.email,
            COALESCE(NEW.raw_user_meta_data->>'whatsapp', ''),
            COALESCE(NEW.raw_user_meta_data->>'cidade', ''),
            COALESCE(NEW.raw_user_meta_data->>'experiencia', ''),
            'pendente' -- FIXO: Sempre pendente na criação inicial
        )
        ON CONFLICT (user_id) DO NOTHING;
    END IF;

    RETURN NEW;
END;
$$;

-- Garante que o trigger está acoplado corretamente em auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();
