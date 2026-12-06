ALTER TABLE public.balanco_contas_usuario
  ADD COLUMN novo_codigo text;

ALTER TABLE public.balanco_contas_usuario
  ADD CONSTRAINT balanco_ajustes_novo_codigo_formato
  CHECK (novo_codigo IS NULL OR novo_codigo ~ '^[1-9][0-9]*(\.[1-9][0-9]*)*$');

COMMENT ON COLUMN public.balanco_contas_usuario.novo_codigo IS 'Código atual da conta no modelo individual; preserva o código original da conta base ou adicionada.';

CREATE OR REPLACE FUNCTION public.validar_ajuste_balanco() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE
  codigo_atual text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::text,0));
  IF TG_OP='UPDATE' AND (NEW.user_id<>OLD.user_id OR NEW.codigo<>OLD.codigo) THEN
    RAISE EXCEPTION 'A identificação da conta não pode ser alterada.';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.balanco_contas_base WHERE codigo=NEW.codigo)
     AND NOT EXISTS(SELECT 1 FROM public.balanco_contas_usuario WHERE user_id=NEW.user_id AND codigo=NEW.codigo) THEN
    RAISE EXCEPTION 'Conta inexistente.';
  END IF;
  codigo_atual := CASE WHEN TG_OP='UPDATE' THEN coalesce(OLD.novo_codigo,OLD.codigo) ELSE NEW.codigo END;
  IF NEW.codigo IN ('1','2') AND (NEW.excluida OR (NEW.novo_codigo IS NOT NULL AND NEW.novo_codigo<>NEW.codigo)) THEN
    RAISE EXCEPTION 'Os códigos dos grupos principais não podem ser alterados ou excluídos.';
  END IF;
  IF NEW.novo_codigo IS NOT NULL AND NEW.novo_codigo<>codigo_atual THEN
    IF starts_with(NEW.novo_codigo,codigo_atual||'.') THEN
      RAISE EXCEPTION 'A conta não pode ser movida para dentro da própria ramificação.';
    END IF;
    IF position('.' IN NEW.novo_codigo)=0 THEN
      RAISE EXCEPTION 'Somente os grupos principais podem ficar sem conta-mãe.';
    END IF;
    IF EXISTS(
      WITH contas AS (
        SELECT codigo FROM public.balanco_contas_base
        UNION ALL
        SELECT codigo FROM public.balanco_contas_usuario WHERE user_id=NEW.user_id
      ), efetivas AS (
        SELECT c.codigo AS original,coalesce(a.novo_codigo,c.codigo) AS codigo,coalesce(a.excluida,false) AS excluida
        FROM contas c LEFT JOIN public.balanco_ajustes_usuario a ON a.user_id=NEW.user_id AND a.codigo=c.codigo
      )
      SELECT 1 FROM efetivas e
      WHERE NOT e.excluida AND e.original<>NEW.codigo AND e.codigo=NEW.novo_codigo
        AND NOT (e.codigo=codigo_atual OR starts_with(e.codigo,codigo_atual||'.'))
    ) THEN
      RAISE EXCEPTION 'Este código já existe no modelo.';
    END IF;
  END IF;
  IF NEW.excluida AND EXISTS(
    WITH contas AS (
      SELECT codigo FROM public.balanco_contas_base
      UNION ALL
      SELECT codigo FROM public.balanco_contas_usuario WHERE user_id=NEW.user_id
    ), efetivas AS (
      SELECT c.codigo AS original,coalesce(a.novo_codigo,c.codigo) AS codigo
      FROM contas c LEFT JOIN public.balanco_ajustes_usuario a ON a.user_id=NEW.user_id AND a.codigo=c.codigo
      WHERE NOT coalesce(a.excluida,false)
    )
    SELECT 1 FROM efetivas e WHERE e.original<>NEW.codigo AND starts_with(e.codigo,codigo_atual||'.')
  ) THEN
    RAISE EXCEPTION 'Exclua primeiro as contas filhas.';
  END IF;
  IF NEW.nome IS NOT NULL THEN NEW.nome:=btrim(NEW.nome); END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.validar_conta_balanco() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::text,0));
  IF EXISTS(SELECT 1 FROM public.balanco_contas_base WHERE codigo=NEW.codigo) THEN
    RAISE EXCEPTION 'Este código já existe no modelo.';
  END IF;
  IF regexp_replace(NEW.codigo,'\.[^.]+$','')<>NEW.codigo_superior OR NEW.codigo=NEW.codigo_superior THEN
    RAISE EXCEPTION 'O código deve ser filho direto da conta-mãe.';
  END IF;
  IF NOT EXISTS(
    WITH contas AS (
      SELECT codigo,grupo FROM public.balanco_contas_base
      UNION ALL
      SELECT codigo,grupo FROM public.balanco_contas_usuario WHERE user_id=NEW.user_id
    )
    SELECT 1 FROM contas c
    LEFT JOIN public.balanco_ajustes_usuario a ON a.user_id=NEW.user_id AND a.codigo=c.codigo
    WHERE coalesce(a.novo_codigo,c.codigo)=NEW.codigo_superior
      AND NOT coalesce(a.excluida,false) AND c.grupo=NEW.grupo
  ) THEN
    RAISE EXCEPTION 'Conta-mãe inexistente ou grupo incompatível.';
  END IF;
  IF EXISTS(
    WITH contas AS (
      SELECT codigo FROM public.balanco_contas_base
      UNION ALL
      SELECT codigo FROM public.balanco_contas_usuario WHERE user_id=NEW.user_id
    )
    SELECT 1 FROM contas c
    LEFT JOIN public.balanco_ajustes_usuario a ON a.user_id=NEW.user_id AND a.codigo=c.codigo
    WHERE coalesce(a.novo_codigo,c.codigo)=NEW.codigo AND NOT coalesce(a.excluida,false)
  ) THEN
    RAISE EXCEPTION 'Este código já existe no modelo.';
  END IF;
  NEW.nome:=btrim(NEW.nome);
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.validar_modelo_balanco_final() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE
  usuario uuid := NEW.user_id;
BEGIN
  IF EXISTS(
    WITH contas AS (
      SELECT codigo,grupo FROM public.balanco_contas_base
      UNION ALL
      SELECT codigo,grupo FROM public.balanco_contas_usuario WHERE user_id=usuario
    ), efetivas AS (
      SELECT coalesce(a.novo_codigo,c.codigo) AS codigo,c.grupo
      FROM contas c LEFT JOIN public.balanco_ajustes_usuario a ON a.user_id=usuario AND a.codigo=c.codigo
      WHERE NOT coalesce(a.excluida,false)
    )
    SELECT codigo FROM efetivas GROUP BY codigo HAVING count(*)>1
  ) THEN
    RAISE EXCEPTION 'O modelo não pode ter códigos duplicados.';
  END IF;
  IF EXISTS(
    WITH contas AS (
      SELECT codigo,grupo FROM public.balanco_contas_base
      UNION ALL
      SELECT codigo,grupo FROM public.balanco_contas_usuario WHERE user_id=usuario
    ), efetivas AS (
      SELECT coalesce(a.novo_codigo,c.codigo) AS codigo,c.grupo
      FROM contas c LEFT JOIN public.balanco_ajustes_usuario a ON a.user_id=usuario AND a.codigo=c.codigo
      WHERE NOT coalesce(a.excluida,false)
    )
    SELECT 1 FROM efetivas e
    LEFT JOIN efetivas p ON p.codigo=regexp_replace(e.codigo,'\.[^.]+$','')
    WHERE e.codigo NOT IN ('1','2') AND (p.codigo IS NULL OR p.grupo<>e.grupo)
  ) THEN
    RAISE EXCEPTION 'Toda conta precisa de uma conta-mãe existente no mesmo grupo.';
  END IF;
  RETURN NEW;
END $$;

REVOKE EXECUTE ON FUNCTION public.validar_ajuste_balanco() FROM public,anon;
REVOKE EXECUTE ON FUNCTION public.validar_conta_balanco() FROM public,anon;
REVOKE EXECUTE ON FUNCTION public.validar_modelo_balanco_final() FROM public,anon;
GRANT EXECUTE ON FUNCTION public.validar_ajuste_balanco() TO authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.validar_conta_balanco() TO authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.validar_modelo_balanco_final() TO authenticated,service_role;

CREATE CONSTRAINT TRIGGER validar_modelo_ajustes_final
AFTER INSERT OR UPDATE ON public.balanco_ajustes_usuario
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
EXECUTE FUNCTION public.validar_modelo_balanco_final();

CREATE CONSTRAINT TRIGGER validar_modelo_contas_final
AFTER INSERT OR UPDATE ON public.balanco_contas_usuario
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
EXECUTE FUNCTION public.validar_modelo_balanco_final();