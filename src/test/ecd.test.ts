import { describe, expect, it } from "vitest";
import { consolidar, conflitosHierarquia, EXEMPLO_ECD, parseEcd } from "../lib/ecd";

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
  it("permite Ativo, Circulante e Disponível mapeados sem duplicidade", () => {
    const mapa = { "1": "1", "1.1": "1.1", "1.1.1": "1.1.1" };
    expect([...conflitosHierarquia(ecd.linhas, mapa)]).toEqual([]);
    const r = consolidar(ecd.linhas, mapa);
    expect(r["1"]).toBe(1000000);
    expect(r["1.1"]).toBe(600000);
    expect(r["1.1.1"]).toBe(200000);
  });
  it("preserva o restante da mãe ao mapear apenas parte das filhas no mesmo destino", () => {
    const mapa = { "1.1.1": "1.1.1", "1.1.1.01": "1.1.1" };
    expect([...conflitosHierarquia(ecd.linhas, mapa)]).toEqual([]);
    expect(consolidar(ecd.linhas, mapa)["1.1.1"]).toBe(200000);
  });
  it("preserva saldos iniciais e finais ao mapear toda a árvore com conta redutora", () => {
    const mapa = {
      "1": "1", "1.1": "1.1", "1.1.1": "1.1.1", "1.1.1.01": "1.1.1", "1.1.1.02": "1.1.1",
      "1.1.2": "1.1.3", "1.1.3": "1.1.4", "1.2": "1.2", "1.2.1": "1.2.3", "1.2.2": "1.2.5",
      "2": "2", "2.1": "2.1", "2.1.1": "2.1.1", "2.1.2": "2.1.4", "2.3": "2.3", "2.3.1": "2.3.1", "2.3.2": "2.3.3",
    };
    const final = consolidar(ecd.linhas, mapa);
    const inicial = consolidar(ecd.linhas, mapa, "vlIni");
    expect(final["1"]).toBe(1000000);
    expect(final["2"]).toBe(1000000);
    expect(final["1.2"]).toBe(400000);
    expect(final["1.2.5"]).toBe(-120000);
    expect(inicial["1"]).toBe(900000);
    expect(inicial["2"]).toBe(900000);
    expect(inicial["1.1.1"]).toBe(150000);
  });
  it("segue a relação superior da ECD mesmo com códigos sem prefixos e níveis intermediários não mapeados", () => {
    const linhas = ecd.linhas.map((l) => ({ ...l, id: `conta-${l.ordem}`, codSup: ecd.linhas.find((p) => p.id === l.codSup)?.ordem === undefined ? "" : `conta-${ecd.linhas.find((p) => p.id === l.codSup)!.ordem}` }));
    const mapa = { "conta-0": "1", "conta-3": "1.1.1" };
    expect(consolidar(linhas, mapa)["1"]).toBe(1000000);
    expect(consolidar(linhas, mapa)["1.1.1"]).toBe(20000);
    expect([...conflitosHierarquia(linhas, mapa)]).toEqual([]);
  });
  it("sinaliza destino fora da hierarquia em vez de confundir mãe e filha com duplicidade", () => {
    const mapa = { "1.1": "1.1", "1.1.1": "1.2.3" };
    expect([...conflitosHierarquia(ecd.linhas, mapa)]).toEqual(["1.1.1"]);
    expect(consolidar(ecd.linhas, mapa)["1"]).toBe(600000);
  });
});
