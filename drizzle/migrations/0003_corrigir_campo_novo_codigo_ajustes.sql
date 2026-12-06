ALTER TABLE public.balanco_ajustes_usuario
  ADD COLUMN novo_codigo text;

ALTER TABLE public.balanco_ajustes_usuario
  ADD CONSTRAINT balanco_ajustes_usuario_novo_codigo_formato
  CHECK (novo_codigo IS NULL OR novo_codigo ~ '^[1-9][0-9]*(\.[1-9][0-9]*)*$');

COMMENT ON COLUMN public.balanco_ajustes_usuario.novo_codigo IS 'Código atual da conta no modelo individual; preserva o código original da conta base ou adicionada.';
COMMENT ON COLUMN public.balanco_contas_usuario.novo_codigo IS 'DEPRECATED: não utilizado; o código editado é mantido em balanco_ajustes_usuario.novo_codigo.';