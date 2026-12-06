CREATE TABLE public.balanco_ajustes_usuario (
 user_id uuid NOT NULL, codigo text NOT NULL, nome text CHECK (nome IS NULL OR (length(btrim(nome)) BETWEEN 1 AND 200)), excluida boolean NOT NULL DEFAULT false, PRIMARY KEY(user_id,codigo)
);
GRANT SELECT,INSERT,UPDATE ON public.balanco_ajustes_usuario TO authenticated;
GRANT ALL ON public.balanco_ajustes_usuario TO service_role;
ALTER TABLE public.balanco_ajustes_usuario ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Consultar meus ajustes" ON public.balanco_ajustes_usuario FOR SELECT TO authenticated USING (user_id=(SELECT auth.uid()));
CREATE POLICY "Adicionar meus ajustes" ON public.balanco_ajustes_usuario FOR INSERT TO authenticated WITH CHECK (user_id=(SELECT auth.uid()));
CREATE POLICY "Editar meus ajustes" ON public.balanco_ajustes_usuario FOR UPDATE TO authenticated USING (user_id=(SELECT auth.uid())) WITH CHECK (user_id=(SELECT auth.uid()));
CREATE FUNCTION public.validar_ajuste_balanco() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::text,0));
 IF TG_OP='UPDATE' AND (NEW.user_id<>OLD.user_id OR NEW.codigo<>OLD.codigo) THEN RAISE EXCEPTION 'A identificação da conta não pode ser alterada.'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.balanco_contas_base WHERE codigo=NEW.codigo) AND NOT EXISTS(SELECT 1 FROM public.balanco_contas_usuario WHERE user_id=NEW.user_id AND codigo=NEW.codigo) THEN RAISE EXCEPTION 'Conta inexistente.'; END IF;
 IF NEW.excluida THEN
  IF NEW.codigo IN ('1','2') THEN RAISE EXCEPTION 'Os grupos principais não podem ser excluídos.'; END IF;
  IF EXISTS(SELECT 1 FROM (SELECT codigo FROM public.balanco_contas_base UNION SELECT codigo FROM public.balanco_contas_usuario WHERE user_id=NEW.user_id) c WHERE starts_with(c.codigo,NEW.codigo||'.') AND NOT EXISTS(SELECT 1 FROM public.balanco_ajustes_usuario a WHERE a.user_id=NEW.user_id AND a.codigo=c.codigo AND a.excluida)) THEN RAISE EXCEPTION 'Exclua primeiro as contas filhas.'; END IF;
 ELSE
  IF EXISTS(SELECT 1 FROM public.balanco_ajustes_usuario WHERE user_id=NEW.user_id AND codigo=regexp_replace(NEW.codigo,'\.[^.]+$','') AND excluida) THEN RAISE EXCEPTION 'A conta-mãe foi excluída.'; END IF;
 END IF;
 IF NEW.nome IS NOT NULL THEN NEW.nome:=btrim(NEW.nome); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER validar_ajuste_balanco BEFORE INSERT OR UPDATE ON public.balanco_ajustes_usuario FOR EACH ROW EXECUTE FUNCTION public.validar_ajuste_balanco();
CREATE OR REPLACE FUNCTION public.validar_conta_balanco() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE grupo_mae text;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::text,0));
 IF EXISTS(SELECT 1 FROM public.balanco_contas_base WHERE codigo=NEW.codigo) THEN RAISE EXCEPTION 'Este código já existe no modelo.'; END IF;
 IF regexp_replace(NEW.codigo,'\.[^.]+$','')<>NEW.codigo_superior OR NEW.codigo=NEW.codigo_superior THEN RAISE EXCEPTION 'O código deve ser filho direto da conta-mãe.'; END IF;
 IF EXISTS(SELECT 1 FROM public.balanco_ajustes_usuario WHERE user_id=NEW.user_id AND codigo=NEW.codigo_superior AND excluida) THEN RAISE EXCEPTION 'A conta-mãe foi excluída.'; END IF;
 SELECT grupo INTO grupo_mae FROM public.balanco_contas_base WHERE codigo=NEW.codigo_superior;
 IF grupo_mae IS NULL THEN SELECT grupo INTO grupo_mae FROM public.balanco_contas_usuario WHERE user_id=NEW.user_id AND codigo=NEW.codigo_superior; END IF;
 IF grupo_mae IS NULL OR grupo_mae<>NEW.grupo THEN RAISE EXCEPTION 'Conta-mãe inexistente ou grupo incompatível.'; END IF;
 NEW.nome:=btrim(NEW.nome);
 RETURN NEW;
END $$;