import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { MODELOS_DRE, type ContaDre, type ModeloDreBase } from "./dre";

const contasSchema = z.array(z.object({
  id: z.string().min(1).max(64),
  nome: z.string().trim().min(1).max(200),
  tipo: z.enum(["S", "A"]),
})).min(1).max(300).refine((l) => new Set(l.map((c) => c.id)).size === l.length, "Linhas repetidas no modelo.");

export interface ModeloDreSalvo { modeloBase: ModeloDreBase; contas: ContaDre[] }

export const obterModeloDre = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ModeloDreSalvo> => {
    const { data, error } = await context.supabase.from("dre_modelos_usuario").select("modelo_base,contas").maybeSingle();
    if (error) throw new Error("Não foi possível carregar seu modelo de DRE.");
    if (!data) return { modeloBase: "simplificada", contas: MODELOS_DRE.simplificada.contas };
    const base: ModeloDreBase = data.modelo_base === "completa" ? "completa" : "simplificada";
    const contas = contasSchema.safeParse(data.contas);
    return { modeloBase: base, contas: contas.success ? contas.data : MODELOS_DRE[base].contas };
  });

export const salvarModeloDre = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ modeloBase: z.enum(["simplificada", "completa"]), contas: contasSchema }))
  .handler(async ({ data, context }): Promise<ModeloDreSalvo> => {
    const { error } = await context.supabase.from("dre_modelos_usuario").upsert({
      user_id: context.userId, modelo_base: data.modeloBase, contas: data.contas, updated_at: new Date().toISOString(),
    });
    if (error) throw new Error("Não foi possível salvar seu modelo de DRE.");
    return data;
  });
