CREATE TABLE public.balanco_config_usuario (
  user_id uuid PRIMARY KEY,
  niveis smallint NOT NULL DEFAULT 3 CHECK (niveis BETWEEN 3 AND 5),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.balanco_config_usuario TO authenticated;
GRANT ALL ON public.balanco_config_usuario TO service_role;
ALTER TABLE public.balanco_config_usuario ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Usuário lê sua configuração" ON public.balanco_config_usuario FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Usuário cria sua configuração" ON public.balanco_config_usuario FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Usuário altera sua configuração" ON public.balanco_config_usuario FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);