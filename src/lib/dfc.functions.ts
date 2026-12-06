import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { MODELOS_DFC, type ContaDfc, type ModeloDfcBase } from "./dfc";

const contasSchema = z.array(z.object({
  id: z.string().min(1).max(64),
  nome: z.string().trim().min(1).max(200),
  tipo: z.enum(["S", "P", "A"]),
})).min(1).max(300).refine((l) => new Set(l.map((c) => c.id)).size === l.length, "Linhas repetidas no modelo.");

export interface ModeloDfcSalvo { modeloBase: ModeloDfcBase; contas: ContaDfc[] }

export const obterModeloDfc = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ModeloDfcSalvo> => {
    const { data, error } = await context.supabase.from("dfc_modelos_usuario").select("modelo_base,contas").maybeSingle();
    if (error) throw new Error("Não foi possível carregar seu modelo de DFC.");
    if (!data) return { modeloBase: "direto", contas: MODELOS_DFC.direto.contas };
    if (data.modelo_base !== "direto") return { modeloBase: "direto", contas: MODELOS_DFC.direto.contas };
    const base: ModeloDfcBase = "direto";
    const contas = contasSchema.safeParse(data.contas);
    return { modeloBase: base, contas: contas.success ? contas.data : MODELOS_DFC[base].contas };
  });

export const salvarModeloDfc = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ modeloBase: z.enum(["direto"]), contas: contasSchema }))
  .handler(async ({ data, context }): Promise<ModeloDfcSalvo> => {
    const { error } = await context.supabase.from("dfc_modelos_usuario").upsert({
      user_id: context.userId, modelo_base: data.modeloBase, contas: data.contas, updated_at: new Date().toISOString(),
    });
    if (error) throw new Error("Não foi possível salvar seu modelo de DFC.");
    return data;
  });
