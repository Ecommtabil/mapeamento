import { describe, expect, it } from "vitest";
import { consolidar, duplicidades, EXEMPLO_ECD, parseEcd } from "../lib/ecd";

describe("ECD", () => {
  const ecd = parseEcd(EXEMPLO_ECD);
  it("classifica grupo, subgrupo, sintética e analítica", () => {
    const c = Object.fromEntries(ecd.linhas.map((l) => [l.id, l.classe]));
    expect(c["1"]).toBe("Grupo");
    expect(c["1.1"]).toBe("Subgrupo");
    expect(c["1.1.1"]).toBe("Sintética");
    expect(c["1.1.1.01"]).toBe("Analítica");
    expect(ecd.empresa).toBe("EMPRESA EXEMPLO LTDA");
  });
  it("consolida o de-para com sinal da natureza e soma nas contas-mãe", () => {
    const r = consolidar(ecd.linhas, { "1.2.1": "1.2.3", "1.2.2": "1.2.5", "1.1.1": "1.1.1" });
    expect(r["1.2.5"]).toBe(-120000);
    expect(r["1.2"]).toBe(400000);
    expect(r["1"]).toBe(600000);
  });
  it("aponta duplicidade quando conta e sua mãe estão mapeadas", () => {
    const d = duplicidades(ecd.linhas, { "1.1.1": "1.1.1", "1.1.1.01": "1.1.1" });
    expect([...d]).toEqual(["1.1.1.01"]);
  });
});
