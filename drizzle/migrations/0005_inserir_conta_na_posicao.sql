CREATE OR REPLACE FUNCTION public.inserir_conta_balanco_posicao(etapas jsonb, p_identidade text, p_superior text, p_codigo text, p_nome text, p_grupo text) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Não autenticado.'; END IF;
  PERFORM public.aplicar_ajustes_balanco(etapas);
  INSERT INTO public.balanco_contas_usuario(user_id,codigo,nome,grupo,codigo_superior)
  VALUES (auth.uid(), p_identidade, p_nome, p_grupo, p_superior);
  IF p_identidade<>p_codigo THEN
    PERFORM public.aplicar_ajustes_balanco(jsonb_build_array(jsonb_build_array(jsonb_build_object('codigo',p_identidade,'nome',p_nome,'novo_codigo',p_codigo))));
  END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.inserir_conta_balanco_posicao(jsonb,text,text,text,text,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.inserir_conta_balanco_posicao(jsonb,text,text,text,text,text) TO authenticated, service_role;