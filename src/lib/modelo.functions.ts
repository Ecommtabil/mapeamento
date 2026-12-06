import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { adicionarContaPadrao, editarContaPadrao, excluirContaPadrao, moverContaPadrao, checarNiveis, niveisPadrao, sugestoesFaltantes, nivelConta, inserirContaNaPosicao, contasDeslocadas, codigoSeguinte, type ContaPadrao } from "./ecd";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

interface ContaBruta extends ContaPadrao {
  codigoOriginal: string;
}

const ordenar = (contas: ContaPadrao[]) => contas.sort((a, b) => a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true }));

async function lerContasBrutas(client: SupabaseClient<Database>): Promise<ContaBruta[]> {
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
  const ajustes = new Map<string, { nome: string | null; excluida: boolean; novo_codigo: string | null }>();
  for (let inicio = 0; ; inicio += 1000) {
    const { data, error: erro } = await client.from("balanco_ajustes_usuario")
      .select("codigo,nome,excluida,novo_codigo").order("codigo").range(inicio, inicio + 999);
    if (erro) throw new Error("Não foi possível carregar os ajustes do seu modelo.");
    for (const ajuste of data ?? []) ajustes.set(ajuste.codigo, ajuste);
    if ((data?.length ?? 0) < 1000) break;
  }
  return contas.filter((c) => !ajustes.get(c.codigo)?.excluida).map((c) => {
    if (c.grupo !== "A" && c.grupo !== "P") throw new Error("Grupo inválido no modelo.");
    const ajuste = ajustes.get(c.codigo);
    return {
      codigoOriginal: c.codigo,
      codigo: ajuste?.novo_codigo ?? c.codigo,
      nome: ajuste?.nome ?? c.nome,
      grupo: c.grupo,
    };
  });
}

async function lerNiveis(client: SupabaseClient<Database>): Promise<number> {
  const salvo = await lerNiveisSalvos(client);
  return salvo ?? niveisPadrao(await lerModelo(client));
}

async function lerNiveisSalvos(client: SupabaseClient<Database>): Promise<number | null> {
  const { data, error } = await client.from("balanco_config_usuario").select("niveis").maybeSingle();
  if (error) throw new Error("Não foi possível carregar os níveis do seu modelo.");
  return data?.niveis ?? null;
}

/** Identidades já usadas (inclusive contas excluídas), para não repetir a chave de uma conta removida. */
async function lerExcluidas(client: SupabaseClient<Database>): Promise<Set<string>> {
  const { data, error } = await client.from("balanco_ajustes_usuario").select("codigo").eq("excluida", true);
  if (error) throw new Error("Não foi possível carregar os ajustes do seu modelo.");
  return new Set((data ?? []).map((e) => e.codigo));
}

async function lerModelo(client: SupabaseClient<Database>): Promise<ContaPadrao[]> {
  return ordenar(await lerContasBrutas(client));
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
    checarNiveis(atualizado, await lerNiveis(context.supabase));
    const conta = atualizado.find((c) => c.codigo === data.codigo);
    if (!conta) throw new Error("Conta inválida.");
    const brutas = await lerContasBrutas(context.supabase);
    const excluidas = await lerExcluidas(context.supabase);
    const ocupadas = new Set(brutas.map((c) => c.codigoOriginal));
    let error;
    if (excluidas.has(conta.codigo)) {
      ({ error } = await context.supabase.from("balanco_ajustes_usuario").upsert({
        user_id: context.userId, codigo: conta.codigo, nome: conta.nome, excluida: false, novo_codigo: null,
      }));
    } else if (ocupadas.has(conta.codigo)) {
      let identidade = conta.codigo;
      for (let n = 900000000; ocupadas.has(identidade) || excluidas.has(identidade); n += 1) identidade = `${data.superior}.${n}`;
      ({ error } = await context.supabase.rpc("inserir_conta_balanco_posicao", {
        etapas: [], p_identidade: identidade, p_superior: data.superior, p_codigo: conta.codigo, p_nome: conta.nome, p_grupo: conta.grupo,
      }));
    } else {
      ({ error } = await context.supabase.from("balanco_contas_usuario").insert({
        user_id: context.userId, codigo: conta.codigo, nome: conta.nome, grupo: conta.grupo, codigo_superior: data.superior,
      }));
    }
    if (error) throw new Error(error.code === "23505" ? "Este código já existe no seu modelo. Atualize a página." : "Não foi possível salvar a conta. Confira os dados e tente novamente.");
    return conta;
  });

export const editarContaModelo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    codigo: z.string().min(1).max(100),
    nome: z.string().trim().min(1).max(200),
    novoCodigo: z.string().trim().min(1).max(100),
    superior: z.string().max(100),
  }))
  .handler(async ({ data, context }) => {
    const brutas = await lerContasBrutas(context.supabase);
    const modelo = ordenar(brutas);
    const atualizado = editarContaPadrao(modelo, data.codigo, data.nome, data.novoCodigo, data.superior);
    checarNiveis(atualizado, await lerNiveis(context.supabase));
    const nomes = new Map(atualizado.map((c) => [c.codigo, c.nome]));
    const afetadas = brutas.filter((c) => c.codigo === data.codigo || c.codigo.startsWith(`${data.codigo}.`));
    const ajustes = afetadas.map((conta) => {
      const novoCodigo = data.novoCodigo + conta.codigo.slice(data.codigo.length);
      return {
        user_id: context.userId,
        codigo: conta.codigoOriginal,
        nome: nomes.get(novoCodigo) ?? conta.nome,
        excluida: false,
        novo_codigo: novoCodigo === conta.codigoOriginal ? null : novoCodigo,
      };
    });
    const { error } = await context.supabase.from("balanco_ajustes_usuario").upsert(ajustes);
    if (error) throw new Error("Não foi possível editar a conta. Confira o código, a conta-mãe e as contas filhas.");
    return lerModelo(context.supabase);
  });

export const excluirContaModelo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ codigo: z.string().min(1).max(100) }))
  .handler(async ({ data, context }) => {
    const brutas = await lerContasBrutas(context.supabase);
    const modelo = ordenar(brutas);
    excluirContaPadrao(modelo, data.codigo);
    const conta = brutas.find((c) => c.codigo === data.codigo);
    if (!conta) throw new Error("Conta não encontrada. Atualize o modelo.");
    const { error } = await context.supabase.from("balanco_ajustes_usuario").upsert({
      user_id: context.userId,
      codigo: conta.codigoOriginal,
      excluida: true,
      novo_codigo: conta.codigo === conta.codigoOriginal ? null : conta.codigo,
    });
    if (error) throw new Error("Não foi possível excluir a conta. Confira se há contas filhas e atualize o modelo.");
    return lerModelo(context.supabase);
  });

export const moverContaModelo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ codigo: z.string().min(1).max(100), direcao: z.enum(["subir", "descer"]) }))
  .handler(async ({ data, context }) => {
    const brutas = await lerContasBrutas(context.supabase);
    const { vizinha } = moverContaPadrao(ordenar([...brutas]), data.codigo, data.direcao);
    const naRamificacao = (c: string, r: string) => c === r || c.startsWith(`${r}.`);
    const mae = data.codigo.slice(0, data.codigo.lastIndexOf("."));
    let n = 900000000;
    while (brutas.some((c) => naRamificacao(c.codigo, `${mae}.${n}`))) n += 1;
    const temporario = `${mae}.${n}`;
    const ajuste = (c: ContaBruta, novo: string) => ({
      codigo: c.codigoOriginal, nome: c.nome, novo_codigo: novo === c.codigoOriginal ? null : novo,
    });
    const ramoA = brutas.filter((c) => naRamificacao(c.codigo, data.codigo));
    const ramoB = brutas.filter((c) => naRamificacao(c.codigo, vizinha));
    const etapas = [
      ramoA.map((c) => ajuste(c, temporario + c.codigo.slice(data.codigo.length))),
      ramoB.map((c) => ajuste(c, data.codigo + c.codigo.slice(vizinha.length))),
      ramoA.map((c) => ajuste(c, vizinha + c.codigo.slice(data.codigo.length))),
    ];
    const { error } = await context.supabase.rpc("aplicar_ajustes_balanco", { etapas });
    if (error) throw new Error("Não foi possível mover a conta. Atualize o modelo e tente novamente.");
    return { modelo: await lerModelo(context.supabase), vizinha };
  });

export const inserirContaPosicao = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ superior: z.string().min(1), codigo: z.string().trim().min(1).max(100), nome: z.string().trim().min(1).max(200) }))
  .handler(async ({ data, context }) => {
    const brutas = await lerContasBrutas(context.supabase);
    const modelo = ordenar(brutas.map((c) => ({ codigo: c.codigo, nome: c.nome, grupo: c.grupo })));
    const atualizado = inserirContaNaPosicao(modelo, data.superior, data.codigo, data.nome);
    checarNiveis(atualizado, await lerNiveis(context.supabase));
    const conta = atualizado.find((c) => c.codigo === data.codigo);
    if (!conta) throw new Error("Conta inválida.");
    const deslocadas = contasDeslocadas(modelo, data.codigo);
    const naRamificacao = (c: string, r: string) => c === r || c.startsWith(`${r}.`);
    const etapas = [...deslocadas].reverse().map((r) => {
      const novo = codigoSeguinte(r);
      return brutas.filter((c) => naRamificacao(c.codigo, r)).map((c) => {
        const cod = novo + c.codigo.slice(r.length);
        return { codigo: c.codigoOriginal, nome: c.nome, novo_codigo: cod === c.codigoOriginal ? null : cod };
      });
    });
    const usados = new Set([...brutas.flatMap((c) => [c.codigo, c.codigoOriginal]), ...await lerExcluidas(context.supabase)]);
    let identidade = data.codigo;
    for (let n = 900000000; usados.has(identidade) || deslocadas.length > 0 && identidade === data.codigo; n += 1) identidade = `${data.superior}.${n}`;
    const { error } = await context.supabase.rpc("inserir_conta_balanco_posicao", {
      etapas, p_identidade: identidade, p_superior: data.superior, p_codigo: conta.codigo, p_nome: conta.nome, p_grupo: conta.grupo,
    });
    if (error) throw new Error("Não foi possível inserir a conta nesta posição. Atualize o modelo e tente novamente.");
    return { modelo: await lerModelo(context.supabase), deslocadas };
  });

export const obterNiveis = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) => lerNiveis(context.supabase));

export const definirNiveis = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ niveis: z.union([z.literal(3), z.literal(4), z.literal(5)]), removerExcedentes: z.boolean().optional() }))
  .handler(async ({ data, context }) => {
    if (data.removerExcedentes) {
      const atuais = await lerContasBrutas(context.supabase);
      for (const nivel of [5, 4]) {
        if (nivel <= data.niveis) continue;
        const lote = atuais.filter((c) => nivelConta(c.codigo) === nivel).map((c) => ({
          user_id: context.userId, codigo: c.codigoOriginal, excluida: true,
          novo_codigo: c.codigo === c.codigoOriginal ? null : c.codigo,
        }));
        if (lote.length === 0) continue;
        const { error: erro } = await context.supabase.from("balanco_ajustes_usuario").upsert(lote);
        if (erro) throw new Error("Não foi possível remover as contas dos níveis excedentes.");
      }
    }
    checarNiveis(await lerModelo(context.supabase), data.niveis);
    const { error } = await context.supabase.from("balanco_config_usuario")
      .upsert({ user_id: context.userId, niveis: data.niveis, updated_at: new Date().toISOString() });
    if (error) throw new Error("Não foi possível salvar os níveis do modelo.");
    const brutas = await lerContasBrutas(context.supabase);
    const originais = new Set(brutas.map((c) => c.codigoOriginal));
    const atual = new Map(brutas.map((c) => [c.codigoOriginal, c.codigo]));
    const novas = sugestoesFaltantes(ordenar(brutas.map((c) => ({ codigo: c.codigo, nome: c.nome, grupo: c.grupo }))), data.niveis, atual)
      .filter((c) => !originais.has(c.codigo));
    const removidas = await lerExcluidas(context.supabase);
    for (const nivel of [4, 5]) {
      const doNivel = novas.filter((c) => nivelConta(c.codigo) === nivel);
      const reativar = doNivel.filter((c) => removidas.has(c.codigo)).map((c) => ({
        user_id: context.userId, codigo: c.codigo, nome: c.nome, excluida: false, novo_codigo: null,
      }));
      if (reativar.length > 0) {
        const { error: erro } = await context.supabase.from("balanco_ajustes_usuario").upsert(reativar);
        if (erro) throw new Error("Os níveis foram salvos, mas não foi possível criar as contas sugeridas.");
      }
      const lote = doNivel.filter((c) => !removidas.has(c.codigo)).map((c) => ({
        user_id: context.userId, codigo: c.codigo, nome: c.nome, grupo: c.grupo, codigo_superior: c.superior,
      }));
      if (lote.length === 0) continue;
      const { error: erro } = await context.supabase.from("balanco_contas_usuario").insert(lote);
      if (erro) throw new Error("Os níveis foram salvos, mas não foi possível criar as contas sugeridas.");
    }
    return { niveis: data.niveis, criadas: novas.length, modelo: await lerModelo(context.supabase) };
  });
