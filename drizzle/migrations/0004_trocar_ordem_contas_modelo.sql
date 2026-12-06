CREATE OR REPLACE FUNCTION public.aplicar_ajustes_balanco(etapas jsonb) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE
  etapa jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Não autenticado.'; END IF;
  FOR etapa IN SELECT value FROM jsonb_array_elements(etapas) LOOP
    INSERT INTO public.balanco_ajustes_usuario(user_id,codigo,nome,excluida,novo_codigo)
    SELECT auth.uid(), x.codigo, x.nome, false, x.novo_codigo
    FROM jsonb_to_recordset(etapa) AS x(codigo text, nome text, novo_codigo text)
    ON CONFLICT (user_id,codigo) DO UPDATE SET nome=EXCLUDED.nome, excluida=false, novo_codigo=EXCLUDED.novo_codigo;
  END LOOP;
END $$;
REVOKE EXECUTE ON FUNCTION public.aplicar_ajustes_balanco(jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.aplicar_ajustes_balanco(jsonb) TO authenticated, service_role;