import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { obterModeloDfc, salvarModeloDfc, type ModeloDfcSalvo } from "../lib/dfc.functions";
import { MODELOS_DFC } from "../lib/dfc";
import { useConta } from "./conta-provider";

export function useModeloDfc() {
  const { user } = useConta();
  const qc = useQueryClient();
  const ler = useServerFn(obterModeloDfc);
  const salvar = useServerFn(salvarModeloDfc);
  const chave = ["modelo-dfc", user?.id];
  const query = useQuery({ queryKey: chave, queryFn: () => ler(), enabled: !!user, retry: 1 });
  const mutation = useMutation({
    mutationFn: (d: ModeloDfcSalvo) => salvar({ data: d }),
    onSuccess: (r) => { qc.setQueryData(chave, r); },
  });
  const atual: ModeloDfcSalvo = query.data ?? { modeloBase: "indireto", contas: MODELOS_DFC.indireto.contas };
  return { ...atual, carregando: !!user && query.isPending, falha: !!user && query.isError, salvar: mutation.mutateAsync, logado: !!user };
}
