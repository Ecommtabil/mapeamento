CREATE TABLE public.balanco_contas_base (
 codigo text PRIMARY KEY,
 nome text NOT NULL,
 grupo text NOT NULL CHECK (grupo IN ('A','P'))
);
GRANT SELECT ON public.balanco_contas_base TO anon, authenticated;
GRANT ALL ON public.balanco_contas_base TO service_role;
ALTER TABLE public.balanco_contas_base ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Consultar plano inicial" ON public.balanco_contas_base FOR SELECT TO anon, authenticated USING (true);
INSERT INTO public.balanco_contas_base (codigo,nome,grupo) VALUES
('1','ATIVO','A'),
('1.1','Ativo Circulante','A'),
('1.1.1','Caixa e Equivalentes de Caixa','A'),
('1.1.2','Aplicações Financeiras','A'),
('1.1.3','Clientes / Contas a Receber','A'),
('1.1.4','Estoques','A'),
('1.1.5','Tributos a Recuperar','A'),
('1.1.6','Adiantamentos','A'),
('1.1.9','Outros Ativos Circulantes','A'),
('1.2','Ativo Não Circulante','A'),
('1.2.1','Realizável a Longo Prazo','A'),
('1.2.2','Investimentos','A'),
('1.2.3','Imobilizado','A'),
('1.2.4','Intangível','A'),
('1.2.5','(-) Depreciação e Amortização Acumuladas','A'),
('2','PASSIVO E PATRIMÔNIO LÍQUIDO','P'),
('2.1','Passivo Circulante','P'),
('2.1.1','Fornecedores','P'),
('2.1.2','Empréstimos e Financiamentos CP','P'),
('2.1.3','Obrigações Trabalhistas','P'),
('2.1.4','Obrigações Tributárias','P'),
('2.1.9','Outros Passivos Circulantes','P'),
('2.2','Passivo Não Circulante','P'),
('2.2.1','Empréstimos e Financiamentos LP','P'),
('2.2.9','Outros Passivos Não Circulantes','P'),
('2.3','Patrimônio Líquido','P'),
('2.3.1','Capital Social','P'),
('2.3.2','Reservas','P'),
('2.3.3','Lucros ou Prejuízos Acumulados','P');
CREATE TABLE public.balanco_contas_usuario (
 user_id uuid NOT NULL,
 codigo text NOT NULL CHECK (codigo ~ '^[1-9][0-9]*(\.[1-9][0-9]*)*$'),
 nome text NOT NULL CHECK (char_length(btrim(nome)) BETWEEN 1 AND 200),
 grupo text NOT NULL CHECK (grupo IN ('A','P')),
 codigo_superior text NOT NULL,
 PRIMARY KEY (user_id,codigo)
);
GRANT SELECT, INSERT ON public.balanco_contas_usuario TO authenticated;
GRANT ALL ON public.balanco_contas_usuario TO service_role;
ALTER TABLE public.balanco_contas_usuario ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Consultar minhas contas" ON public.balanco_contas_usuario FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Adicionar minhas contas" ON public.balanco_contas_usuario FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE FUNCTION public.validar_conta_balanco() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE grupo_mae text;
BEGIN
 IF EXISTS (SELECT 1 FROM public.balanco_contas_base WHERE codigo = NEW.codigo) THEN
  RAISE EXCEPTION 'Este código já existe no modelo.';
 END IF;
 IF regexp_replace(NEW.codigo, '\.[^.]+$', '') <> NEW.codigo_superior OR NEW.codigo = NEW.codigo_superior THEN
  RAISE EXCEPTION 'O código deve ser filho direto da conta-mãe.';
 END IF;
 SELECT grupo INTO grupo_mae FROM public.balanco_contas_base WHERE codigo = NEW.codigo_superior;
 IF grupo_mae IS NULL THEN
  SELECT grupo INTO grupo_mae FROM public.balanco_contas_usuario WHERE user_id = NEW.user_id AND codigo = NEW.codigo_superior;
 END IF;
 IF grupo_mae IS NULL OR grupo_mae <> NEW.grupo THEN
  RAISE EXCEPTION 'Conta-mãe inexistente ou grupo incompatível.';
 END IF;
 NEW.nome := btrim(NEW.nome);
 RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.validar_conta_balanco() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.validar_conta_balanco() TO authenticated, service_role;
CREATE TRIGGER validar_conta_balanco BEFORE INSERT OR UPDATE ON public.balanco_contas_usuario FOR EACH ROW EXECUTE FUNCTION public.validar_conta_balanco();