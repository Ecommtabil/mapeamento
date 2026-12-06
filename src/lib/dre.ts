import { parseValor } from "./ecd";

/** Linha J150 da ECD, transcrita literalmente. */
export interface LinhaDre {
  id: string;
  ordem: number;
  nivel: number;
  tipo: "T" | "D" | "";
  descricao: string;
  valor: number; // valor final assinado: receita/positivo (+), despesa/negativo (-)
  indicador: string;
  linhaOriginal: string;
}

/** Linha do modelo de DRE: "S" = totalizadora (soma tudo acima), "A" = recebe valores do De-Para. */
export interface ContaDre {
  id: string;
  nome: string;
  tipo: "S" | "A";
}

export type ModeloDreBase = "simplificada" | "completa";

const sinal = (ind: string) => (ind === "D" || ind === "N" ? -1 : 1);

/** Lê os registros J150 (layouts antigo, intermediário e atual). */
export function parseDre(texto: string): LinhaDre[] {
  const linhas: LinhaDre[] = [];
  for (const raw of texto.split(/\r?\n/)) {
    const l = raw.trim();
    if (!l.startsWith("|J150|")) continue;
    const f = l.split("|").slice(1, -1);
    let id: string, tipo: "T" | "D" | "", nivel: number, descricao: string, vl: string | undefined, ind: string;
    if (f.length >= 11 && (f[3] === "T" || f[3] === "D")) {
      id = f[2] ?? ""; tipo = f[3]; nivel = Number(f[4]) || 1; descricao = f[6] ?? ""; vl = f[9]; ind = f[10] ?? "";
    } else if (f[2] === "T" || f[2] === "D") {
      id = f[1] ?? ""; tipo = f[2]; nivel = Number(f[3]) || 1; descricao = f[5] ?? ""; vl = f[6]; ind = f[7] ?? "";
    } else {
      id = f[1] ?? ""; tipo = ""; nivel = Number(f[2]) || 1; descricao = f[3] ?? ""; vl = f[4]; ind = f[5] ?? "";
    }
    const i = linhas.length;
    linhas.push({ id: id || String(i + 1), ordem: i, nivel, tipo, descricao, valor: sinal(ind) * Math.abs(parseValor(vl)), indicador: ind, linhaOriginal: l });
  }
  // códigos repetidos ficam únicos para o De-Para
  const vistos = new Map<string, number>();
  return linhas.map((l) => {
    const n = (vistos.get(l.id) ?? 0) + 1;
    vistos.set(l.id, n);
    return n > 1 ? { ...l, id: `${l.id}#${n}` } : l;
  });
}

const m = (prefixo: string, itens: [string, "S" | "A"][]): ContaDre[] =>
  itens.map(([nome, tipo], i) => ({ id: `${prefixo}${i + 1}`, nome, tipo }));

export const MODELOS_DRE: Record<ModeloDreBase, { titulo: string; descricao: string; contas: ContaDre[] }> = {
  simplificada: {
    titulo: "DRE Simplificada",
    descricao: "Estrutura enxuta: receita, custos, despesas e resultado.",
    contas: m("s", [
      ["Receita Operacional Bruta", "A"],
      ["(-) Deduções da Receita Bruta", "A"],
      ["= Receita Operacional Líquida", "S"],
      ["(-) Custos das Vendas e Serviços", "A"],
      ["= Lucro Bruto", "S"],
      ["(-) Despesas Operacionais", "A"],
      ["(+/-) Resultado Financeiro", "A"],
      ["(+/-) Outras Receitas e Despesas", "A"],
      ["= Resultado antes do IR e CSLL", "S"],
      ["(-) IRPJ e CSLL", "A"],
      ["= Lucro (Prejuízo) Líquido do Exercício", "S"],
    ]),
  },
  completa: {
    titulo: "DRE Completa (Lei 6.404/76)",
    descricao: "Detalha deduções, despesas operacionais, resultado financeiro e participações.",
    contas: m("c", [
      ["Receita Bruta de Vendas de Mercadorias", "A"],
      ["Receita Bruta de Prestação de Serviços", "A"],
      ["= Receita Operacional Bruta", "S"],
      ["(-) Devoluções e Abatimentos", "A"],
      ["(-) Impostos sobre Vendas e Serviços", "A"],
      ["= Receita Operacional Líquida", "S"],
      ["(-) Custo das Mercadorias Vendidas", "A"],
      ["(-) Custo dos Serviços Prestados", "A"],
      ["= Lucro Bruto", "S"],
      ["(-) Despesas com Vendas", "A"],
      ["(-) Despesas Administrativas", "A"],
      ["(-) Despesas com Pessoal", "A"],
      ["(-) Despesas Tributárias", "A"],
      ["(+) Receitas Financeiras", "A"],
      ["(-) Despesas Financeiras", "A"],
      ["(+/-) Outras Receitas e Despesas Operacionais", "A"],
      ["= Resultado Operacional", "S"],
      ["(+/-) Resultado Não Operacional", "A"],
      ["= Resultado antes do IR e CSLL", "S"],
      ["(-) Contribuição Social sobre o Lucro", "A"],
      ["(-) Imposto de Renda Pessoa Jurídica", "A"],
      ["= Resultado após IR e CSLL", "S"],
      ["(-) Participações e Contribuições", "A"],
      ["= Lucro (Prejuízo) Líquido do Exercício", "S"],
    ]),
  },
};

function validarNome(nome: string): string {
  const n = nome.trim();
  if (!n || n.length > 200) throw new Error("Informe um nome de 1 a 200 caracteres.");
  return n;
}

/** Insere uma linha na posição (1 = primeira); as seguintes descem. */
export function adicionarContaDre(modelo: ContaDre[], posicao: number, nome: string, tipo: "S" | "A", id: string): ContaDre[] {
  if (modelo.length >= 300) throw new Error("O modelo de DRE pode ter no máximo 300 linhas.");
  if (modelo.some((c) => c.id === id)) throw new Error("Identificador repetido. Tente novamente.");
  const p = Math.min(Math.max(1, Math.trunc(posicao) || modelo.length + 1), modelo.length + 1);
  const novo = [...modelo];
  novo.splice(p - 1, 0, { id, nome: validarNome(nome), tipo });
  return novo;
}

export function editarContaDre(modelo: ContaDre[], id: string, nome: string, tipo?: "S" | "A"): ContaDre[] {
  if (!modelo.some((c) => c.id === id)) throw new Error("Linha não encontrada. Atualize o modelo.");
  const n = validarNome(nome);
  return modelo.map((c) => (c.id === id ? { ...c, nome: n, tipo: tipo ?? c.tipo } : c));
}

export function excluirContaDre(modelo: ContaDre[], id: string): ContaDre[] {
  if (!modelo.some((c) => c.id === id)) throw new Error("Linha não encontrada. Atualize o modelo.");
  if (modelo.length <= 1) throw new Error("O modelo precisa ter pelo menos uma linha.");
  return modelo.filter((c) => c.id !== id);
}

export function moverContaDre(modelo: ContaDre[], id: string, direcao: "subir" | "descer"): ContaDre[] {
  const i = modelo.findIndex((c) => c.id === id);
  if (i < 0) throw new Error("Linha não encontrada. Atualize o modelo.");
  const j = direcao === "subir" ? i - 1 : i + 1;
  if (j < 0 || j >= modelo.length) throw new Error(direcao === "subir" ? "A linha já é a primeira." : "A linha já é a última.");
  const novo = [...modelo];
  const a = novo[i];
  const b = novo[j];
  if (!a || !b) return modelo;
  novo[i] = b; novo[j] = a;
  return novo;
}

/**
 * Valores da DRE padronizada: linhas de valor somam as linhas J150 vinculadas;
 * totalizadoras acumulam todas as linhas de valor acima delas. Sem hierarquia.
 */
export function calcularDre(modelo: ContaDre[], linhas: LinhaDre[], dePara: Record<string, string>): Record<string, number> {
  const somas: Record<string, number> = {};
  for (const l of linhas) {
    const destino = dePara[l.id];
    if (destino) somas[destino] = (somas[destino] ?? 0) + l.valor;
  }
  const r: Record<string, number> = {};
  let acumulado = 0;
  for (const c of modelo) {
    if (c.tipo === "A") { r[c.id] = somas[c.id] ?? 0; acumulado += r[c.id] ?? 0; }
    else r[c.id] = acumulado;
  }
  return r;
}

export const EXEMPLO_J150 = `|J150|1|3.01|T|1||RECEITA BRUTA|0,00|C|1500000,00|C|R|
|J150|2|3.01.1|D|2|3.01|Vendas de Mercadorias|0,00|C|1200000,00|C|R|
|J150|3|3.01.2|D|2|3.01|Prestacao de Servicos|0,00|C|300000,00|C|R|
|J150|4|3.02|D|1||(-) Impostos sobre Vendas|0,00|D|250000,00|D|D|
|J150|5|3.03|D|1||(-) Custo das Mercadorias Vendidas|0,00|D|700000,00|D|D|
|J150|6|3.04|D|1||(-) Despesas Administrativas|0,00|D|200000,00|D|D|
|J150|7|3.05|D|1||Receitas Financeiras|0,00|C|20000,00|C|R|
|J150|8|3.06|D|1||(-) Despesas Financeiras|0,00|D|40000,00|D|D|
|J150|9|3.07|D|1||(-) IRPJ e CSLL|0,00|D|80000,00|D|D|
|J150|10|3.08|T|1||LUCRO LIQUIDO DO EXERCICIO|0,00|C|250000,00|C|R|
`;
