-- =========================================================================
-- RLS do painel administrativo
-- =========================================================================
-- Adiciona acesso de SELECT para admins em mensagens_contato.
-- Mantém o envio público/anônimo de mensagens do formulário de contato.
-- Idempotente: pode ser executado várias vezes.
-- =========================================================================

ALTER TABLE public.mensagens_contato ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.mensagens_contato TO authenticated;
GRANT INSERT ON public.mensagens_contato TO anon, authenticated;

DROP POLICY IF EXISTS "Admins podem listar mensagens de contato" ON public.mensagens_contato;
CREATE POLICY "Admins podem listar mensagens de contato"
ON public.mensagens_contato
FOR SELECT
TO authenticated
USING (public.is_admin());

DROP POLICY IF EXISTS "Qualquer pessoa pode enviar mensagem de contato" ON public.mensagens_contato;
CREATE POLICY "Qualquer pessoa pode enviar mensagem de contato"
ON public.mensagens_contato
FOR INSERT
TO anon, authenticated
WITH CHECK (true);
