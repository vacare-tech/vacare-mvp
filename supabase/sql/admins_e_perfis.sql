-- =========================================================================
-- SCRIPT SQL: Gerenciamento de Administradores, Perfis e Organizadores (RLS)
-- =========================================================================
-- Este script configura a tabela de administradores, função de verificação de admin,
-- políticas de segurança (RLS), permissões granulares de colunas e o trigger seguro
-- para novos usuários no Supabase.
-- =========================================================================

-- 1. Tabela public.admins e função public.is_admin()
-------------------------------------------------------------------------

-- Cria a tabela de administradores
CREATE TABLE IF NOT EXISTS public.admins (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ativa Row Level Security (RLS) na tabela admins
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;

-- Fecha a tabela admins por completo (nenhum acesso direto para PUBLIC, anon ou authenticated)
REVOKE ALL ON public.admins FROM PUBLIC, anon, authenticated;

-- Cria a função public.is_admin() com SECURITY DEFINER e search_path vazio (segurança contra SQL injection / search_path spoofing)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    -- Verifica se o usuário autenticado atual (auth.uid()) está presente na tabela public.admins
    RETURN EXISTS (
        SELECT 1 
        FROM public.admins 
        WHERE user_id = auth.uid()
    );
END;
$$;

-- Revoga EXECUTE de PUBLIC e anon, concedendo apenas para authenticated
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;


-- 2. Permissões e Políticas em public.perfis
-------------------------------------------------------------------------

-- Garante que RLS está ativo em public.perfis
ALTER TABLE public.perfis ENABLE ROW LEVEL SECURITY;

-- Revoga o UPDATE geral de authenticated em public.perfis
REVOKE UPDATE ON public.perfis FROM authenticated;

-- Concede UPDATE APENAS na coluna nome para usuários autenticados (impedindo alteração de role, id, etc.)
GRANT UPDATE (nome) ON public.perfis TO authenticated;

-- Remove política de update anterior se existir para evitar conflitos
DROP POLICY IF EXISTS "Usuários podem editar seu próprio perfil" ON public.perfis;
DROP POLICY IF EXISTS "Permitir update apenas do próprio perfil" ON public.perfis;

-- Adiciona policy de UPDATE em public.perfis permitindo que cada usuário edite apenas a própria linha
CREATE POLICY "Permitir update apenas do próprio perfil"
ON public.perfis
FOR UPDATE
TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);


-- 3. Permissões e Políticas em public.organizadores
-------------------------------------------------------------------------

-- Garante que RLS está ativo em public.organizadores
ALTER TABLE public.organizadores ENABLE ROW LEVEL SECURITY;

-- Garante que organizadoras comuns NÃO possam alterar a própria linha (sem UPDATE para não-admins).
-- Revoga UPDATE e DELETE de authenticated em organizadores
REVOKE UPDATE, DELETE ON public.organizadores FROM authenticated;

-- Concede UPDATE na coluna status para authenticated (necessário para aprovação de cadastros via app por admins)
GRANT UPDATE (status) ON public.organizadores TO authenticated;

-- Remove policies antigas de organizadores se existirem (preservando "Organizador ve proprio cadastro")
DROP POLICY IF EXISTS "Apenas admins podem listar todos os organizadores" ON public.organizadores;
DROP POLICY IF EXISTS "Apenas admins podem atualizar status de organizadores" ON public.organizadores;

-- Policy de SELECT: Apenas admins podem listar todos os organizadores
CREATE POLICY "Apenas admins podem listar todos os organizadores"
ON public.organizadores
FOR SELECT
TO authenticated
USING (public.is_admin());

-- Policy de UPDATE: Apenas public.is_admin() pode atualizar o status em public.organizadores
CREATE POLICY "Apenas admins podem atualizar status de organizadores"
ON public.organizadores
FOR UPDATE
TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());


-- =========================================================================
-- 4. COMO SE CADASTRAR COMO ADMINISTRADOR NO SQL EDITOR
-- =========================================================================
-- Para se tornar administrador do sistema, execute o comando abaixo no 
-- SQL Editor do Supabase, substituindo 'SEU-UUID-AQUI' pelo seu UUID real 
-- de usuário (encontrado na tabela auth.users ou após fazer login no site):
--
-- INSERT INTO public.admins (user_id) 
-- VALUES ('SEU-UUID-AQUI');
--
-- Exemplo:
-- INSERT INTO public.admins (user_id) 
-- VALUES ('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11');
-- =========================================================================
