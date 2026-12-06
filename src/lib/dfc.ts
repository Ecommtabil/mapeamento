import { parseValor } from "./ecd";

/** Linha da DFC importada, transcrita literalmente. */
export interface LinhaDfc {
  id: string;
  ordem: number;
  nivel: number;
  tipo: "T" | "D" | "";
  descricao: string;
  valor: number; // entrada de caixa (+), saída (-)
  indicador: string;
  linhaOriginal: string;
}

/** "A" = recebe De-Para; "P" = subtotal da seção (soma desde o último subtotal/total); "S" = total (soma tudo acima). */
export type TipoDfc = "S" | "P" | "A";
export interface ContaDfc { id: string; nome: string; tipo: TipoDfc }
export type ModeloDfcBase = "indireto" | "direto";

/**
 * A ECD não traz a DFC em registro estruturado (vai em J800/RTF). Aceita:
 * - CSV/TXT "código;descrição;valor" (valor negativo com "-" ou entre parênteses), ou
 * - linhas no layout J150 (|J150|...| ou |DFC|...|) exportadas do sistema contábil.
 */
export function parseDfc(texto: string): LinhaDfc[] {
  const linhas: LinhaDfc[] = [];
  for (const raw of texto.split(/\r?\n/)) {
    const l = raw.trim();
    if (!l) continue;
    if (l.startsWith("|")) {
      const f = l.split("|").slice(1, -1);
      if (f[0] !== "DFC") continue;
      const [, id = "", nivel = "1", descricao = "", vl, ind = ""] = f;
      const v = Math.abs(parseValor(vl));
      linhas.push({ id: id || String(linhas.length + 1), ordem: linhas.length, nivel: Number(nivel) || 1, tipo: "", descricao, valor: ind === "D" || ind === "N" ? -v : v, indicador: ind, linhaOriginal: l });
      continue;
    }
    const f = l.split(";");
    if (f.length < 3) continue;
    const [id = "", descricao = "", vlRaw = ""] = f.map((x) => x.trim());
    const vl = vlRaw.replace(/\s/g, "");
    const neg = vl.startsWith("-") || /^\(.*\)$/.test(vl);
    const num = parseValor(vl.replace(/[()\-]/g, ""));
    if (!Number.isFinite(num) || (num === 0 && !/\d/.test(vl))) continue; // cabeçalho
    linhas.push({ id: id || String(linhas.length + 1), ordem: linhas.length, nivel: 1, tipo: "", descricao, valor: neg ? -num : num, indicador: neg ? "-" : "+", linhaOriginal: l });
  }
  const vistos = new Map<string, number>();
  return linhas.map((l) => {
    const n = (vistos.get(l.id) ?? 0) + 1;
    vistos.set(l.id, n);
    return n > 1 ? { ...l, id: `${l.id}#${n}` } : l;
  });
}

const m = (p: string, itens: [string, TipoDfc][]): ContaDfc[] => itens.map(([nome, tipo], i) => ({ id: `${p}${i + 1}`, nome, tipo }));

export const MODELOS_DFC: Record<ModeloDfcBase, { titulo: string; descricao: string; contas: ContaDfc[] }> = {
  indireto: {
    titulo: "DFC Método Indireto",
    descricao: "Parte do lucro líquido e ajusta itens sem efeito caixa e variações de capital de giro.",
    contas: m("i", [
      ["Lucro (Prejuízo) Líquido do Exercício", "A"],
      ["(+) Depreciação e Amortização", "A"],
      ["(+/-) Outros Ajustes sem Efeito Caixa", "A"],
      ["(+/-) Variação de Clientes", "A"],
      ["(+/-) Variação de Estoques", "A"],
      ["(+/-) Variação de Outros Ativos Operacionais", "A"],
      ["(+/-) Variação de Fornecedores", "A"],
      ["(+/-) Variação de Obrigações Fiscais e Trabalhistas", "A"],
      ["(+/-) Variação de Outros Passivos Operacionais", "A"],
      ["= Caixa Líquido das Atividades Operacionais", "P"],
      ["(-) Aquisição de Imobilizado e Intangível", "A"],
      ["(+) Venda de Ativo Imobilizado", "A"],
      ["(+/-) Investimentos", "A"],
      ["= Caixa Líquido das Atividades de Investimento", "P"],
      ["(+) Captação de Empréstimos e Financiamentos", "A"],
      ["(-) Pagamento de Empréstimos e Financiamentos", "A"],
      ["(+) Integralização de Capital", "A"],
      ["(-) Dividendos e Juros sobre Capital Próprio Pagos", "A"],
      ["= Caixa Líquido das Atividades de Financiamento", "P"],
      ["= Aumento (Redução) Líquido de Caixa", "S"],
      ["Caixa e Equivalentes no Início do Período", "A"],
      ["= Caixa e Equivalentes no Fim do Período", "S"],
    ]),
  },
  direto: {
    titulo: "DFC Método Direto",
    descricao: "Mostra recebimentos e pagamentos de caixa por natureza.",
    contas: m("d", [
      ["(+) Recebimentos de Clientes", "A"],
      ["(-) Pagamentos a Fornecedores", "A"],
      ["(-) Pagamentos a Empregados", "A"],
      ["(-) Impostos e Contribuições Pagos", "A"],
      ["(-) Juros Pagos", "A"],
      ["(+/-) Outros Recebimentos e Pagamentos Operacionais", "A"],
      ["= Caixa Líquido das Atividades Operacionais", "P"],
      ["(-) Aquisição de Imobilizado e Intangível", "A"],
      ["(+) Venda de Ativo Imobilizado", "A"],
      ["(+/-) Investimentos", "A"],
      ["= Caixa Líquido das Atividades de Investimento", "P"],
      ["(+) Captação de Empréstimos e Financiamentos", "A"],
      ["(-) Pagamento de Empréstimos e Financiamentos", "A"],
      ["(+) Integralização de Capital", "A"],
      ["(-) Dividendos Pagos", "A"],
      ["= Caixa Líquido das Atividades de Financiamento", "P"],
      ["= Aumento (Redução) Líquido de Caixa", "S"],
      ["Caixa e Equivalentes no Início do Período", "A"],
      ["= Caixa e Equivalentes no Fim do Período", "S"],
    ]),
  },
};

function validarNome(nome: string): string {
  const n = nome.trim();
  if (!n || n.length > 200) throw new Error("Informe um nome de 1 a 200 caracteres.");
  return n;
}

export function adicionarContaDfc(modelo: ContaDfc[], posicao: number, nome: string, tipo: TipoDfc, id: string): ContaDfc[] {
  if (modelo.length >= 300) throw new Error("O modelo de DFC pode ter no máximo 300 linhas.");
  if (modelo.some((c) => c.id === id)) throw new Error("Identificador repetido. Tente novamente.");
  const p = Math.min(Math.max(1, Math.trunc(posicao) || modelo.length + 1), modelo.length + 1);
  const novo = [...modelo];
  novo.splice(p - 1, 0, { id, nome: validarNome(nome), tipo });
  return novo;
}

export function editarContaDfc(modelo: ContaDfc[], id: string, nome: string, tipo?: TipoDfc): ContaDfc[] {
  if (!modelo.some((c) => c.id === id)) throw new Error("Linha não encontrada. Atualize o modelo.");
  const n = validarNome(nome);
  return modelo.map((c) => (c.id === id ? { ...c, nome: n, tipo: tipo ?? c.tipo } : c));
}

export function excluirContaDfc(modelo: ContaDfc[], id: string): ContaDfc[] {
  if (!modelo.some((c) => c.id === id)) throw new Error("Linha não encontrada. Atualize o modelo.");
  if (modelo.length <= 1) throw new Error("O modelo precisa ter pelo menos uma linha.");
  return modelo.filter((c) => c.id !== id);
}

export function moverContaDfc(modelo: ContaDfc[], id: string, direcao: "subir" | "descer"): ContaDfc[] {
  const i = modelo.findIndex((c) => c.id === id);
  if (i < 0) throw new Error("Linha não encontrada. Atualize o modelo.");
  const j = direcao === "subir" ? i - 1 : i + 1;
  if (j < 0 || j >= modelo.length) throw new Error(direcao === "subir" ? "A linha já é a primeira." : "A linha já é a última.");
  const novo = [...modelo];
  const a = novo[i]; const b = novo[j];
  if (!a || !b) return modelo;
  novo[i] = b; novo[j] = a;
  return novo;
}

/** Linhas de valor somam o De-Para; subtotais (P) somam desde o último P/S; totais (S) acumulam tudo acima. */
export function calcularDfc(modelo: ContaDfc[], linhas: LinhaDfc[], dePara: Record<string, string>): Record<string, number> {
  const somas: Record<string, number> = {};
  for (const l of linhas) { const d = dePara[l.id]; if (d) somas[d] = (somas[d] ?? 0) + l.valor; }
  const r: Record<string, number> = {};
  let total = 0; let secao = 0;
  for (const c of modelo) {
    if (c.tipo === "A") { const v = somas[c.id] ?? 0; r[c.id] = v; total += v; secao += v; }
    else if (c.tipo === "P") { r[c.id] = secao; secao = 0; }
    else { r[c.id] = total; secao = 0; }
  }
  return r;
}

export const EXEMPLO_DFC = `codigo;descricao;valor
1;Lucro liquido do exercicio;250000,00
2;Depreciacao;60000,00
3;Aumento de clientes;(80000,00)
4;Aumento de fornecedores;30000,00
5;Compra de imobilizado;(150000,00)
6;Emprestimos captados;100000,00
7;Dividendos pagos;(50000,00)
8;Caixa no inicio do periodo;90000,00
`;
