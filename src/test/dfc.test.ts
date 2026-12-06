import { describe, it, expect } from "vitest";
import { calcularDfc, parseDfc, MODELOS_DFC, EXEMPLO_DFC } from "../lib/dfc";

describe("DFC", () => {
  it("lê CSV com saídas entre parênteses", () => {
    const l = parseDfc(EXEMPLO_DFC);
    expect(l).toHaveLength(8);
    expect(l[2]?.valor).toBe(-80000);
  });
  it("subtotais somam a seção e o total soma tudo, com saldo final", () => {
    const linhas = parseDfc(EXEMPLO_DFC);
    const m = MODELOS_DFC.indireto.contas;
    const dp = { "1": "i1", "2": "i2", "3": "i4", "4": "i7", "5": "i11", "6": "i15", "7": "i18", "8": "i21" };
    const v = calcularDfc(m, linhas, dp);
    expect(v["i10"]).toBe(260000);
    expect(v["i14"]).toBe(-150000);
    expect(v["i19"]).toBe(50000);
    expect(v["i20"]).toBe(160000);
    expect(v["i22"]).toBe(250000);
  });
});
