CREATE TABLE public.dfc_modelos_usuario (
  user_id uuid PRIMARY KEY,
  modelo_base text NOT NULL CHECK (modelo_base IN ('indireto','direto')),
  contas jsonb NOT NULL CHECK (jsonb_typeof(contas) = 'array' AND jsonb_array_length(contas) BETWEEN 1 AND 300),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.dfc_modelos_usuario TO authenticated;
GRANT ALL ON public.dfc_modelos_usuario TO service_role;
ALTER TABLE public.dfc_modelos_usuario ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Usuário lê seu modelo de DFC" ON public.dfc_modelos_usuario FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Usuário cria seu modelo de DFC" ON public.dfc_modelos_usuario FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Usuário altera seu modelo de DFC" ON public.dfc_modelos_usuario FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);