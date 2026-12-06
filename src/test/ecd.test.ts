import { describe, expect, it } from "vitest";
import { adicionarContaPadrao, editarContaPadrao, excluirContaPadrao, remapearDePara, deParaDoModelo, consolidar, conflitosHierarquia, EXEMPLO_ECD, MODELO_PADRAO, parseEcd } from "../lib/ecd";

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

describe("Modelo de balanço ajustável", () => {
  it("edita o nome de uma conta inicial preservando código, grupo e saldos", () => {
    const modelo = editarContaPadrao(MODELO_PADRAO, "1.1.1", "Disponível");
    expect(modelo.find((c) => c.codigo === "1.1.1")).toEqual({ codigo: "1.1.1", nome: "Disponível", grupo: "A" });
    expect(MODELO_PADRAO.find((c) => c.codigo === "1.1.1")?.nome).toBe("Caixa e Equivalentes de Caixa");
    expect(consolidar(parseEcd(EXEMPLO_ECD).linhas, { "1.1.1": "1.1.1" }, "vlFin", modelo)["1.1.1"]).toBe(200000);
  });
  it("recusa edição sem nome e de conta inexistente", () => {
    expect(() => editarContaPadrao(MODELO_PADRAO, "1.1", " ")).toThrow("nome");
    expect(() => editarContaPadrao(MODELO_PADRAO, "1.9", "Conta")).toThrow("não encontrada");
  });
  it("exclui conta inicial sem filhas apenas do modelo fornecido", () => {
    const modelo = excluirContaPadrao(MODELO_PADRAO, "1.1.9");
    expect(modelo.some((c) => c.codigo === "1.1.9")).toBe(false);
    expect(MODELO_PADRAO.some((c) => c.codigo === "1.1.9")).toBe(true);
  });
  it("protege grupos principais e contas com filhas contra exclusão", () => {
    expect(() => excluirContaPadrao(MODELO_PADRAO, "1")).toThrow("grupos principais");
    expect(() => excluirContaPadrao(MODELO_PADRAO, "2")).toThrow("grupos principais");
    expect(() => excluirContaPadrao(MODELO_PADRAO, "1.1")).toThrow("contas filhas");
    const modelo = adicionarContaPadrao(MODELO_PADRAO, "1.1.1", "1.1.1.1", "Caixa filial");
    expect(() => excluirContaPadrao(modelo, "1.1.1")).toThrow("contas filhas");
  });
  it("retira destinos excluídos do de-para e preserva o restante no grupo mapeado", () => {
    const modelo = excluirContaPadrao(MODELO_PADRAO, "1.1.1");
    const mapa = { "1": "1", "1.1": "1.1", "1.1.1": "1.1.1" };
    expect(deParaDoModelo(mapa, modelo)).toEqual({ "1": "1", "1.1": "1.1" });
    const saldo = consolidar(parseEcd(EXEMPLO_ECD).linhas, mapa, "vlFin", modelo);
    expect(saldo["1"]).toBe(1000000);
    expect(saldo["1.1"]).toBe(600000);
    expect(saldo["1.1.1"]).toBeUndefined();
  });
  it("adiciona uma conta sob a mãe escolhida sem modificar o plano inicial", () => {
    const modelo = adicionarContaPadrao(MODELO_PADRAO, "1.1.1", "1.1.1.1", "Caixa da filial");
    expect(modelo.find((c) => c.codigo === "1.1.1.1")).toEqual({ codigo: "1.1.1.1", nome: "Caixa da filial", grupo: "A" });
    expect(MODELO_PADRAO.some((c) => c.codigo === "1.1.1.1")).toBe(false);
  });
  it("permite adicionar filhas de contas novas herdando o grupo", () => {
    const modelo = adicionarContaPadrao(MODELO_PADRAO, "2.1", "2.1.10", "Obrigações diversas");
    const novo = adicionarContaPadrao(modelo, "2.1.10", "2.1.10.1", "Outras obrigações");
    expect(novo.find((c) => c.codigo === "2.1.10.1")?.grupo).toBe("P");
  });
  it("recusa código repetido", () => {
    expect(() => adicionarContaPadrao(MODELO_PADRAO, "1.1", "1.1.1", "Outra conta")).toThrow("Este código já existe");
  });
  it("recusa código fora da hierarquia e conta-mãe inexistente", () => {
    expect(() => adicionarContaPadrao(MODELO_PADRAO, "1.1", "2.1.10", "Conta")).toThrow("conta filha de 1.1");
    expect(() => adicionarContaPadrao(MODELO_PADRAO, "1.8", "1.8.1", "Conta")).toThrow("conta-mãe existente");
  });
  it("recusa nomes vazios e códigos não numéricos", () => {
    expect(() => adicionarContaPadrao(MODELO_PADRAO, "1.1", "1.1.10", "  ")).toThrow("nome");
    expect(() => adicionarContaPadrao(MODELO_PADRAO, "1.1", "1.1.x", "Conta")).toThrow("código numérico");
  });
  it("altera código e conta-mãe levando as filhas e os vínculos do de-para", () => {
    const comFilha = adicionarContaPadrao(MODELO_PADRAO, "1.1.1", "1.1.1.1", "Caixa da filial");
    const modelo = editarContaPadrao(comFilha, "1.1.1", "Disponibilidades", "1.2.6", "1.2");
    expect(modelo.some((c) => c.codigo === "1.1.1")).toBe(false);
    expect(modelo.find((c) => c.codigo === "1.2.6")).toEqual({ codigo: "1.2.6", nome: "Disponibilidades", grupo: "A" });
    expect(modelo.find((c) => c.codigo === "1.2.6.1")?.nome).toBe("Caixa da filial");
    const mapa = remapearDePara({ "1": "1", "1.1": "1.1", "1.1.1": "1.1.1", "1.1.1.01": "1.1.1.1" }, "1.1.1", "1.2.6");
    expect(mapa["1.1.1"]).toBe("1.2.6");
    expect(mapa["1.1.1.01"]).toBe("1.2.6.1");
    const saldo = consolidar(parseEcd(EXEMPLO_ECD).linhas, mapa, "vlFin", modelo);
    expect(saldo["1.2.6.1"]).toBe(20000);
    expect(saldo["1.2.6"]).toBe(200000);
    expect(saldo["1"]).toBe(1000000);
    expect(saldo["1.1"]).toBe(400000);
  });
  it("permite renomear uma conta para outra mãe sem perder o saldo próprio", () => {
    const modelo = editarContaPadrao(MODELO_PADRAO, "1.1.9", "Outros ativos", "1.2.6", "1.2");
    const saldo = consolidar(parseEcd(EXEMPLO_ECD).linhas, { "1.1.1": "1.2.6" }, "vlFin", modelo);
    expect(saldo["1.2.6"]).toBe(200000);
    expect(saldo["1.2"]).toBe(200000);
  });
  it("recusa códigos duplicados e mudança entre Ativo e Passivo", () => {
    expect(() => editarContaPadrao(MODELO_PADRAO, "1.1.1", "Disponível", "1.1.2", "1.1")).toThrow("já existe");
    expect(() => editarContaPadrao(MODELO_PADRAO, "1.1.9", "Outros", "2.1.8", "2.1")).toThrow("mesmo grupo");
  });
  it("recusa mover uma conta para a própria ramificação ou para uma mãe inexistente", () => {
    expect(() => editarContaPadrao(MODELO_PADRAO, "1.1", "Circulante", "1.1.1.9", "1.1.1")).toThrow("própria ramificação");
    expect(() => editarContaPadrao(MODELO_PADRAO, "1.1.9", "Outros", "1.8.1", "1.8")).toThrow("conta-mãe existente");
  });
  it("mantém código e conta-mãe dos grupos principais durante a edição do nome", () => {
    expect(editarContaPadrao(MODELO_PADRAO, "1", "Ativo total", "1", "")[0]?.nome).toBe("Ativo total");
    expect(() => editarContaPadrao(MODELO_PADRAO, "1", "Ativo", "3", "")).toThrow("grupos principais");
    expect(() => editarContaPadrao(MODELO_PADRAO, "2", "Passivo", "2.1", "2")).toThrow("grupos principais");
  });
  it("consolida nas contas adicionadas sem duplicar saldo nas mães", () => {
    const modelo = adicionarContaPadrao(MODELO_PADRAO, "1.1.1", "1.1.1.1", "Caixa da filial");
    const linhas = parseEcd(EXEMPLO_ECD).linhas;
    const mapa = { "1": "1", "1.1": "1.1", "1.1.1": "1.1.1", "1.1.1.01": "1.1.1.1" };
    const saldo = consolidar(linhas, mapa, "vlFin", modelo);
    expect(saldo["1.1.1.1"]).toBe(20000);
    expect(saldo["1.1.1"]).toBe(200000);
    expect(saldo["1.1"]).toBe(600000);
    expect(saldo["1"]).toBe(1000000);
    expect(consolidar(linhas, mapa, "vlIni", modelo)["1.1.1.1"]).toBe(10000);
    expect([...conflitosHierarquia(linhas, mapa)]).toEqual([]);
  });
});

import { moverContaPadrao as moverTeste, trocarDePara as trocarTeste } from "../lib/ecd";
describe("subir/descer contas", () => {
  const modelo = [
    { codigo: "1", nome: "Ativo", grupo: "A" as const },
    { codigo: "1.1", nome: "AC", grupo: "A" as const },
    { codigo: "1.1.1", nome: "Disp", grupo: "A" as const },
    { codigo: "1.1.2", nome: "Clientes", grupo: "A" as const },
    { codigo: "1.1.2.1", nome: "Duplicatas", grupo: "A" as const },
    { codigo: "1.1.3", nome: "Nova", grupo: "A" as const },
  ];
  it("subir troca o código com a irmã acima e leva as filhas", () => {
    const r = moverTeste(modelo, "1.1.3", "subir").modelo;
    expect(r.find((c) => c.nome === "Nova")?.codigo).toBe("1.1.2");
    expect(r.find((c) => c.nome === "Clientes")?.codigo).toBe("1.1.3");
    expect(r.find((c) => c.nome === "Duplicatas")?.codigo).toBe("1.1.3.1");
  });
  it("não sobe a primeira conta do nível", () => {
    expect(() => moverTeste(modelo, "1.1.1", "subir")).toThrow();
  });
  it("De-Para acompanha a troca", () => {
    expect(trocarTeste({ a: "1.1.2.1", b: "1.1.3" }, "1.1.3", "1.1.2")).toEqual({ a: "1.1.3.1", b: "1.1.2" });
  });
});

import { inserirContaNaPosicao as inserirTeste, deParaAposInsercao as depTeste } from "../lib/ecd";
describe("inserir conta na posição", () => {
  const modelo = [
    { codigo: "1", nome: "Ativo", grupo: "A" as const },
    { codigo: "1.1", nome: "AC", grupo: "A" as const },
    { codigo: "1.1.1", nome: "Disp", grupo: "A" as const },
    { codigo: "1.1.2", nome: "Clientes", grupo: "A" as const },
    { codigo: "1.1.2.1", nome: "Duplicatas", grupo: "A" as const },
    { codigo: "1.1.3", nome: "Estoques", grupo: "A" as const },
    { codigo: "1.1.9", nome: "Outros", grupo: "A" as const },
  ];
  it("insere em 1.1.2 e desce Clientes e a sequência seguinte", () => {
    const r = inserirTeste(modelo, "1.1", "1.1.2", "Nova");
    const cod = (n: string) => r.find((c) => c.nome === n)?.codigo;
    expect(cod("Nova")).toBe("1.1.2");
    expect(cod("Clientes")).toBe("1.1.3");
    expect(cod("Duplicatas")).toBe("1.1.3.1");
    expect(cod("Estoques")).toBe("1.1.4");
    expect(cod("Outros")).toBe("1.1.9");
  });
  it("De-Para desce junto", () => {
    expect(depTeste({ a: "1.1.2.1", b: "1.1.3" }, ["1.1.2", "1.1.3"])).toEqual({ a: "1.1.3.1", b: "1.1.4" });
  });
});

import { checarNiveis as niveisTeste } from "../lib/ecd";
describe("níveis do modelo", () => {
  const m = [{ codigo: "1", nome: "A", grupo: "A" as const }, { codigo: "1.1.1.1", nome: "B", grupo: "A" as const }];
  it("aceita conta de 4º nível com 4 níveis", () => { expect(() => niveisTeste(m, 4)).not.toThrow(); });
  it("rejeita conta de 4º nível com 3 níveis", () => { expect(() => niveisTeste(m, 3)).toThrow(); });
});

import { sugestoesFaltantes as sugTeste, MODELO_PADRAO as BASE } from "../lib/ecd";
describe("contas sugeridas por nível", () => {
  it("com 4 níveis cria só contas do 4º nível", () => {
    const s = sugTeste(BASE, 4);
    expect(s.some((c) => c.codigo === "1.1.1.1" && c.nome === "Caixa")).toBe(true);
    expect(s.every((c) => c.codigo.split(".").length === 4)).toBe(true);
  });
  it("com 5 níveis inclui o 5º nível sob as sugestões do 4º", () => {
    expect(sugTeste(BASE, 5).some((c) => c.codigo === "1.1.1.2.1")).toBe(true);
  });
  it("com 3 níveis não sugere nada", () => { expect(sugTeste(BASE, 3)).toEqual([]); });
});

describe("sugestões seguem a conta movida", () => {
  it("Estoques movida para 1.1.5 recebe suas próprias sugestões", () => {
    const m = BASE.map((c) => c.codigo === "1.1.4" ? { ...c, codigo: "1.1.5" } : c.codigo === "1.1.5" ? { ...c, codigo: "1.1.6" } : c);
    const atual = new Map(BASE.map((c) => [c.codigo, c.codigo === "1.1.4" ? "1.1.5" : c.codigo === "1.1.5" ? "1.1.6" : c.codigo]));
    const s = sugTeste(m, 4, atual);
    expect(s.find((c) => c.nome === "Mercadorias para Revenda")?.superior).toBe("1.1.5");
    expect(s.find((c) => c.nome === "Impostos Estaduais a Recuperar")?.superior).toBe("1.1.6");
  });
});

import { parseDre, calcularDre, MODELOS_DRE, adicionarContaDre, EXEMPLO_J150 } from "../lib/dre";
describe("DRE", () => {
  it("transcreve J150 com sinal: receita positiva, despesa negativa", () => {
    const l = parseDre(EXEMPLO_J150);
    expect(l).toHaveLength(10);
    expect(l.find((x) => x.id === "3.01.1")?.valor).toBe(1200000);
    expect(l.find((x) => x.id === "3.02")?.valor).toBe(-250000);
  });
  it("totalizadoras somam tudo acima, sem hierarquia", () => {
    const m = MODELOS_DRE.simplificada.contas;
    const v = calcularDre(m, parseDre(EXEMPLO_J150), { "3.01.1": "s1", "3.01.2": "s1", "3.02": "s2", "3.03": "s4" });
    expect(v["s3"]).toBe(1250000);
    expect(v["s5"]).toBe(550000);
  });
  it("inserir na posição desce as seguintes", () => {
    const r = adicionarContaDre(MODELOS_DRE.simplificada.contas, 2, "Nova", "A", "x");
    expect(r[1]?.id).toBe("x");
    expect(r[2]?.id).toBe("s2");
  });
});
