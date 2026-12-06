import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { obterModeloDre, salvarModeloDre, type ModeloDreSalvo } from "../lib/dre.functions";
import { MODELOS_DRE } from "../lib/dre";
import { useConta } from "./conta-provider";

export function useModeloDre() {
  const { user } = useConta();
  const qc = useQueryClient();
  const ler = useServerFn(obterModeloDre);
  const salvar = useServerFn(salvarModeloDre);
  const chave = ["modelo-dre", user?.id];
  const query = useQuery({ queryKey: chave, queryFn: () => ler(), enabled: !!user, retry: 1 });
  const mutation = useMutation({
    mutationFn: (d: ModeloDreSalvo) => salvar({ data: d }),
    onSuccess: (r) => { qc.setQueryData(chave, r); },
  });
  const atual: ModeloDreSalvo = query.data ?? { modeloBase: "simplificada", contas: MODELOS_DRE.simplificada.contas };
  return { ...atual, carregando: !!user && query.isPending, falha: !!user && query.isError, salvar: mutation.mutateAsync, logado: !!user };
}
