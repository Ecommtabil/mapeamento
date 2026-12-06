import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { adicionarContaPadrao, type ContaPadrao } from "./ecd";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

async function lerModelo(client: SupabaseClient<Database>): Promise<ContaPadrao[]> {
  const { data: base, error } = await client.from("balanco_contas_base").select("codigo,nome,grupo");
  if (error) throw new Error("Não foi possível carregar o plano inicial.");
  const contas = [...(base ?? [])];
  for (let inicio = 0; ; inicio += 1000) {
    const { data, error: erro } = await client.from("balanco_contas_usuario")
      .select("codigo,nome,grupo").order("codigo").range(inicio, inicio + 999);
    if (erro) throw new Error("Não foi possível carregar seu modelo de balanço.");
    contas.push(...(data ?? []));
    if ((data?.length ?? 0) < 1000) break;
  }
  return contas.map((c) => {
    if (c.grupo !== "A" && c.grupo !== "P") throw new Error("Grupo inválido no modelo.");
    return { ...c, grupo: c.grupo } as ContaPadrao;
  }).sort((a, b) => a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true }));
}

export const obterModelo = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) => lerModelo(context.supabase));

export const incluirContaModelo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ superior: z.string().min(1), codigo: z.string().trim().min(1).max(100), nome: z.string().trim().min(1).max(200) }))
  .handler(async ({ data, context }) => {
    const modelo = await lerModelo(context.supabase);
    const atualizado = adicionarContaPadrao(modelo, data.superior, data.codigo, data.nome);
    const conta = atualizado.find((c) => c.codigo === data.codigo);
    if (!conta) throw new Error("Conta inválida.");
    const { error } = await context.supabase.from("balanco_contas_usuario").insert({
      user_id: context.userId, codigo: conta.codigo, nome: conta.nome, grupo: conta.grupo, codigo_superior: data.superior,
    });
    if (error) throw new Error(error.code === "23505" ? "Este código já existe no seu modelo. Atualize a página." : "Não foi possível salvar a conta. Confira os dados e tente novamente.");
    return conta;
  });