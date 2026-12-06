import { describe, it, expect } from "vitest";
import { calcularDfc, parseDfc, MODELOS_DFC, EXEMPLO_DFC } from "../lib/dfc";

describe("DFC (método direto)", () => {
  it("lê CSV com saídas entre parênteses", () => {
    const l = parseDfc(EXEMPLO_DFC);
    expect(l).toHaveLength(8);
    expect(l[1]?.valor).toBe(-500000);
  });
  it("subtotais somam a seção e o total soma tudo, com saldo final", () => {
    const linhas = parseDfc(EXEMPLO_DFC);
    const dp = { "1": "d1", "2": "d2", "3": "d3", "4": "d4", "5": "d8", "6": "d12", "7": "d15", "8": "d18" };
    const v = calcularDfc(MODELOS_DFC.direto.contas, linhas, dp);
    expect(v["d7"]).toBe(260000);
    expect(v["d11"]).toBe(-150000);
    expect(v["d16"]).toBe(50000);
    expect(v["d17"]).toBe(160000);
    expect(v["d19"]).toBe(250000);
  });
});
