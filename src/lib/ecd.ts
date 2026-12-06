export type Classe = "Grupo" | "Subgrupo" | "Sintética" | "Analítica";

export interface LinhaBalanco {
  id: string; // código de aglutinação (COD_AGL)
  ordem: number;
  nivel: number;
  tipo: "T" | "D"; // T = totalizador (sintética), D = detalhe (analítica)
  codSup: string;
  grupoBal: "A" | "P" | string;
  descricao: string;
  vlIni: number;
  dcIni: string;
  vlFin: number;
  dcFin: string;
  classe: Classe;
  linhaOriginal: string;
}

export interface Ecd {
  empresa: string;
  cnpj: string;
  dtIni: string;
  dtFin: string;
  linhas: LinhaBalanco[];
}

export function parseValor(v: string | undefined): number {
  if (!v) return 0;
  const n = Number(v.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

export function classificar(nivel: number, tipo: "T" | "D"): Classe {
  if (nivel <= 1) return "Grupo";
  if (nivel === 2) return "Subgrupo";
  return tipo === "T" ? "Sintética" : "Analítica";
}

/** Valor com sinal na natureza do grupo: Ativo devedor (+), Passivo/PL credor (+). */
export function valorNatural(grupo: string, valor: number, dc: string): number {
  const natureza = grupo === "A" ? "D" : "C";
  return dc && dc !== natureza ? -valor : valor;
}

export function parseEcd(texto: string): Ecd {
  const ecd: Ecd = { empresa: "", cnpj: "", dtIni: "", dtFin: "", linhas: [] };
  const brutas: { f: string[]; raw: string }[] = [];
  for (const raw of texto.split(/\r?\n/)) {
    const l = raw.trim();
    if (!l.startsWith("|")) continue;
    const f = l.split("|").slice(1, -1);
    const reg = f[0];
    if (reg === "0000") {
      ecd.dtIni = f[2] ?? "";
      ecd.dtFin = f[3] ?? "";
      ecd.empresa = f[4] ?? "";
      ecd.cnpj = f[5] ?? "";
    } else if (reg === "J100") {
      brutas.push({ f, raw: l });
    }
  }
  const pilha: string[] = [];
  brutas.forEach(({ f, raw }, i) => {
    const novo = f.length >= 11;
    const nivel = Number(novo ? f[3] : f[2]) || 1;
    let tipo: "T" | "D";
    let codSup: string;
    if (novo) {
      tipo = f[2] === "T" ? "T" : "D";
      codSup = f[4] ?? "";
    } else {
      const prox = brutas[i + 1];
      const nivelProx = prox ? Number(prox.f[2]) || 1 : 0;
      tipo = nivelProx > nivel ? "T" : "D";
      codSup = nivel > 1 ? (pilha[nivel - 2] ?? "") : "";
    }
    const id = f[1] ?? String(i);
    pilha[nivel - 1] = id;
    pilha.length = nivel;
    ecd.linhas.push({
      id,
      ordem: i,
      nivel,
      tipo,
      codSup,
      grupoBal: (novo ? f[5] : f[3]) ?? "",
      descricao: (novo ? f[6] : f[4]) ?? "",
      vlIni: parseValor(novo ? f[7] : f[7]),
      dcIni: (novo ? f[8] : f[8]) ?? "",
      vlFin: parseValor(novo ? f[9] : f[5]),
      dcFin: (novo ? f[10] : f[6]) ?? "",
      classe: classificar(nivel, tipo),
      linhaOriginal: raw,
    });
  });
  return ecd;
}

export interface ContaPadrao {
  codigo: string;
  nome: string;
  grupo: "A" | "P";
}

export const MODELO_PADRAO: ContaPadrao[] = [
  { codigo: "1", nome: "ATIVO", grupo: "A" },
  { codigo: "1.1", nome: "Ativo Circulante", grupo: "A" },
  { codigo: "1.1.1", nome: "Caixa e Equivalentes de Caixa", grupo: "A" },
  { codigo: "1.1.2", nome: "Aplicações Financeiras", grupo: "A" },
  { codigo: "1.1.3", nome: "Clientes / Contas a Receber", grupo: "A" },
  { codigo: "1.1.4", nome: "Estoques", grupo: "A" },
  { codigo: "1.1.5", nome: "Tributos a Recuperar", grupo: "A" },
  { codigo: "1.1.6", nome: "Adiantamentos", grupo: "A" },
  { codigo: "1.1.9", nome: "Outros Ativos Circulantes", grupo: "A" },
  { codigo: "1.2", nome: "Ativo Não Circulante", grupo: "A" },
  { codigo: "1.2.1", nome: "Realizável a Longo Prazo", grupo: "A" },
  { codigo: "1.2.2", nome: "Investimentos", grupo: "A" },
  { codigo: "1.2.3", nome: "Imobilizado", grupo: "A" },
  { codigo: "1.2.4", nome: "Intangível", grupo: "A" },
  { codigo: "1.2.5", nome: "(-) Depreciação e Amortização Acumuladas", grupo: "A" },
  { codigo: "2", nome: "PASSIVO E PATRIMÔNIO LÍQUIDO", grupo: "P" },
  { codigo: "2.1", nome: "Passivo Circulante", grupo: "P" },
  { codigo: "2.1.1", nome: "Fornecedores", grupo: "P" },
  { codigo: "2.1.2", nome: "Empréstimos e Financiamentos CP", grupo: "P" },
  { codigo: "2.1.3", nome: "Obrigações Trabalhistas", grupo: "P" },
  { codigo: "2.1.4", nome: "Obrigações Tributárias", grupo: "P" },
  { codigo: "2.1.9", nome: "Outros Passivos Circulantes", grupo: "P" },
  { codigo: "2.2", nome: "Passivo Não Circulante", grupo: "P" },
  { codigo: "2.2.1", nome: "Empréstimos e Financiamentos LP", grupo: "P" },
  { codigo: "2.2.9", nome: "Outros Passivos Não Circulantes", grupo: "P" },
  { codigo: "2.3", nome: "Patrimônio Líquido", grupo: "P" },
  { codigo: "2.3.1", nome: "Capital Social", grupo: "P" },
  { codigo: "2.3.2", nome: "Reservas", grupo: "P" },
  { codigo: "2.3.3", nome: "Lucros ou Prejuízos Acumulados", grupo: "P" },
];

export const NIVEIS_MODELO = [3, 4, 5] as const;
export const nivelConta = (codigo: string) => codigo.split(".").length;

/** Garante que nenhuma conta do modelo passe da quantidade de níveis escolhida. */
export function checarNiveis(modelo: ContaPadrao[], niveis: number): void {
  const funda = modelo.find((c) => nivelConta(c.codigo) > niveis);
  if (funda) throw new Error(`O modelo está limitado a ${niveis} níveis; a conta ${funda.codigo} ficaria no ${nivelConta(funda.codigo)}º nível. Aumente os níveis do modelo ou escolha outra conta-mãe.`);
}

/** Níveis padrão quando o usuário ainda não escolheu: no mínimo 3, ou a profundidade atual. */
export const niveisPadrao = (modelo: ContaPadrao[]) => Math.min(5, Math.max(3, ...modelo.map((c) => nivelConta(c.codigo))));

/** Plano pronto do 4º e 5º níveis (padrão contábil brasileiro), por código da conta-mãe. */
export const SUGESTOES_NIVEIS: Record<string, string[]> = {
  "1.1.1": ["Caixa", "Bancos Conta Movimento", "Aplicações de Liquidez Imediata"],
  "1.1.2": ["Aplicações em Renda Fixa", "Aplicações em Renda Variável"],
  "1.1.3": ["Clientes Nacionais", "Clientes Estrangeiros", "(-) Perdas Estimadas com Créditos"],
  "1.1.4": ["Mercadorias para Revenda", "Matérias-Primas", "Produtos Acabados"],
  "1.1.5": ["Impostos Estaduais a Recuperar", "Impostos Federais a Recuperar"],
  "1.1.6": ["Adiantamentos a Fornecedores", "Adiantamentos a Empregados"],
  "1.1.9": ["Despesas Antecipadas", "Outros Créditos"],
  "1.2.1": ["Créditos de Longo Prazo", "Depósitos Judiciais"],
  "1.2.2": ["Participações Societárias", "Propriedades para Investimento"],
  "1.2.3": ["Imóveis", "Máquinas e Equipamentos", "Veículos", "Móveis e Utensílios"],
  "1.2.4": ["Softwares", "Marcas e Patentes"],
  "1.2.5": ["(-) Depreciação Acumulada", "(-) Amortização Acumulada"],
  "2.1.1": ["Fornecedores Nacionais", "Fornecedores Estrangeiros"],
  "2.1.2": ["Empréstimos Bancários CP", "Financiamentos CP"],
  "2.1.3": ["Salários e Ordenados", "Encargos Sociais", "Provisões Trabalhistas"],
  "2.1.4": ["Impostos Estaduais e Municipais a Recolher", "Impostos Federais a Recolher"],
  "2.1.9": ["Adiantamentos de Clientes", "Outras Contas a Pagar"],
  "2.2.1": ["Empréstimos Bancários LP", "Financiamentos LP"],
  "2.2.9": ["Provisões para Contingências", "Outras Obrigações LP"],
  "2.3.1": ["Capital Subscrito", "(-) Capital a Integralizar"],
  "2.3.2": ["Reservas de Capital", "Reservas de Lucros"],
  "2.3.3": ["Lucros Acumulados", "(-) Prejuízos Acumulados"],
  "1.1.1.1": ["Caixa Geral", "Fundo Fixo"],
  "1.1.1.2": ["Banco Conta Principal", "Banco Conta Secundária"],
  "1.1.1.3": ["CDB de Liquidez Diária", "Fundos de Liquidez Imediata"],
  "1.1.2.1": ["CDB e RDB", "Títulos Públicos"],
  "1.1.2.2": ["Ações", "Fundos de Investimento"],
  "1.1.3.1": ["Duplicatas a Receber", "Cartões a Receber"],
  "1.1.3.2": ["Clientes no Exterior"],
  "1.1.3.3": ["(-) PECLD"],
  "1.1.4.1": ["Mercadorias em Estoque", "Mercadorias em Trânsito"],
  "1.1.4.2": ["Matérias-Primas em Estoque", "Materiais de Embalagem"],
  "1.1.4.3": ["Produtos Acabados em Estoque", "Produtos em Elaboração"],
  "1.1.5.1": ["ICMS a Recuperar", "ISS a Compensar"],
  "1.1.5.2": ["PIS a Recuperar", "COFINS a Recuperar", "IRPJ e CSLL a Recuperar"],
  "1.1.6.1": ["Adiantamentos a Fornecedores Nacionais"],
  "1.1.6.2": ["Adiantamento de Salários", "Adiantamento de Férias"],
  "1.1.9.1": ["Seguros a Apropriar", "Assinaturas a Apropriar"],
  "1.1.9.2": ["Créditos Diversos"],
  "1.2.1.1": ["Clientes de Longo Prazo", "Empréstimos a Sócios"],
  "1.2.1.2": ["Depósitos Judiciais Trabalhistas", "Depósitos Judiciais Tributários"],
  "1.2.2.1": ["Participações em Controladas", "Participações em Coligadas"],
  "1.2.2.2": ["Imóveis para Renda"],
  "1.2.3.1": ["Terrenos", "Edificações"],
  "1.2.3.2": ["Máquinas", "Equipamentos"],
  "1.2.3.3": ["Veículos de Passeio", "Veículos de Carga"],
  "1.2.3.4": ["Móveis", "Equipamentos de Informática"],
  "1.2.4.1": ["Licenças de Software"],
  "1.2.4.2": ["Marcas", "Patentes"],
  "1.2.5.1": ["(-) Depreciação de Edificações", "(-) Depreciação de Máquinas e Equipamentos", "(-) Depreciação de Veículos"],
  "1.2.5.2": ["(-) Amortização de Softwares"],
  "2.1.1.1": ["Fornecedores de Mercadorias", "Fornecedores de Serviços"],
  "2.1.1.2": ["Fornecedores no Exterior"],
  "2.1.2.1": ["Capital de Giro", "Conta Garantida"],
  "2.1.2.2": ["Financiamento de Máquinas", "Financiamento de Veículos"],
  "2.1.3.1": ["Salários a Pagar", "Pró-Labore a Pagar"],
  "2.1.3.2": ["INSS a Recolher", "FGTS a Recolher"],
  "2.1.3.3": ["Provisão de Férias", "Provisão de 13º Salário"],
  "2.1.4.1": ["ICMS a Recolher", "ISS a Recolher"],
  "2.1.4.2": ["PIS a Recolher", "COFINS a Recolher", "IRPJ a Recolher", "CSLL a Recolher"],
  "2.1.9.1": ["Adiantamentos de Clientes Nacionais"],
  "2.1.9.2": ["Contas a Pagar Diversas"],
  "2.2.1.1": ["Empréstimos Bancários de Longo Prazo"],
  "2.2.1.2": ["Financiamentos de Longo Prazo"],
  "2.2.9.1": ["Provisões Trabalhistas", "Provisões Tributárias", "Provisões Cíveis"],
  "2.2.9.2": ["Parcelamentos Tributários LP", "Mútuos com Sócios"],
  "2.3.1.1": ["Capital Social Subscrito"],
  "2.3.1.2": ["(-) Capital Social a Integralizar"],
  "2.3.2.1": ["Reserva de Ágio na Emissão"],
  "2.3.2.2": ["Reserva Legal", "Reserva Estatutária", "Reserva de Retenção de Lucros"],
  "2.3.3.1": ["Lucros do Exercício", "Lucros de Exercícios Anteriores"],
  "2.3.3.2": ["(-) Prejuízos do Exercício", "(-) Prejuízos de Exercícios Anteriores"],
};

/** Contas sugeridas que faltam no modelo até o nível escolhido (pais antes das filhas). */
export function sugestoesFaltantes(
  modelo: ContaPadrao[], niveis: number, atual?: Map<string, string>,
): { superior: string; codigo: string; nome: string; grupo: "A" | "P"; chave: string }[] {
  const existentes = new Map(modelo.map((c) => [c.codigo, c]));
  const mapa = new Map(atual ?? modelo.map((c) => [c.codigo, c.codigo]));
  const novas: { superior: string; codigo: string; nome: string; grupo: "A" | "P"; chave: string }[] = [];
  const pais = Object.keys(SUGESTOES_NIVEIS).sort((a, b) => nivelConta(a) - nivelConta(b));
  for (const chave of pais) {
    const superior = mapa.get(chave);
    const mae = superior ? existentes.get(superior) : undefined;
    if (!superior || !mae || nivelConta(superior) + 1 > niveis) continue;
    (SUGESTOES_NIVEIS[chave] ?? []).forEach((nome, i) => {
      const filhas = [...existentes.values()].filter((c) => c.codigo.startsWith(`${superior}.`) && nivelConta(c.codigo) === nivelConta(superior) + 1);
      const chaveFilha = `${chave}.${i + 1}`;
      const igual = filhas.find((c) => c.nome.toLowerCase() === nome.toLowerCase());
      if (igual) { if (!mapa.has(chaveFilha)) mapa.set(chaveFilha, igual.codigo); return; }
      let k = i + 1;
      while (existentes.has(`${superior}.${k}`)) k += 1;
      const codigo = `${superior}.${k}`;
      const conta = { codigo, nome, grupo: mae.grupo };
      existentes.set(codigo, conta);
      if (!mapa.has(chaveFilha)) mapa.set(chaveFilha, codigo);
      novas.push({ superior, ...conta, chave: chaveFilha });
    });
  }
  return novas;
}

/** Quantidade de níveis da hierarquia da ECD (maior nível J100). */
export const niveisEcd = (linhas: LinhaBalanco[]) => linhas.reduce((m, l) => Math.max(m, l.nivel), 0);

/** Inclui uma conta diretamente sob uma conta existente e herda seu grupo. */
export function adicionarContaPadrao(
  modelo: ContaPadrao[], superior: string, codigo: string, nome: string,
): ContaPadrao[] {
  const mae = modelo.find((c) => c.codigo === superior);
  if (!mae) throw new Error("Selecione uma conta-mãe existente.");
  const novoCodigo = codigo.trim();
  const novoNome = nome.trim();
  if (!novoNome) throw new Error("Informe o nome da nova conta.");
  if (novoNome.length > 200) throw new Error("O nome deve ter no máximo 200 caracteres.");
  if (!/^[1-9]\d*(\.[1-9]\d*)*$/.test(novoCodigo)) {
    throw new Error("Use um código numérico separado por pontos, sem zeros à esquerda.");
  }
  if (modelo.some((c) => c.codigo === novoCodigo)) throw new Error("Este código já existe no modelo.");
  const partes = novoCodigo.split(".");
  partes.pop();
  if (partes.join(".") !== superior) throw new Error(`O código deve ser uma conta filha de ${superior}, como ${superior}.10.`);
  return [...modelo, { codigo: novoCodigo, nome: novoNome, grupo: mae.grupo }]
    .sort((a, b) => a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true }));
}

/** Edita nome, código e mãe. Uma mudança estrutural move toda a ramificação. */
export function editarContaPadrao(
  modelo: ContaPadrao[], codigo: string, nome: string, novoCodigo = codigo, superior?: string,
): ContaPadrao[] {
  const conta = modelo.find((c) => c.codigo === codigo);
  if (!conta) throw new Error("Conta não encontrada. Atualize o modelo.");
  const novoNome = nome.trim();
  if (!novoNome || novoNome.length > 200) throw new Error("Informe um nome de 1 a 200 caracteres.");
  const codigoFinal = novoCodigo.trim();
  const superiorAtual = codigo.includes(".") ? codigo.slice(0, codigo.lastIndexOf(".")) : "";
  const superiorFinal = superior === undefined ? superiorAtual : superior.trim();
  if (!/^[1-9]\d*(\.[1-9]\d*)*$/.test(codigoFinal)) {
    throw new Error("Use um código numérico separado por pontos, sem zeros à esquerda.");
  }
  if (codigo === "1" || codigo === "2") {
    if (codigoFinal !== codigo || superiorFinal !== "") {
      throw new Error("Os códigos e as contas-mãe dos grupos principais são mantidos.");
    }
  } else {
    if (!superiorFinal) throw new Error("Selecione uma conta-mãe existente.");
    if (superiorFinal === codigo || superiorFinal.startsWith(`${codigo}.`) || codigoFinal.startsWith(`${codigo}.`)) {
      throw new Error("A conta não pode ser movida para dentro da própria ramificação.");
    }
    const mae = modelo.find((c) => c.codigo === superiorFinal);
    if (!mae) throw new Error("Selecione uma conta-mãe existente.");
    if (mae.grupo !== conta.grupo) throw new Error("A conta-mãe deve pertencer ao mesmo grupo do balanço.");
    const partes = codigoFinal.split(".");
    partes.pop();
    if (partes.join(".") !== superiorFinal) {
      throw new Error(`O código deve ser uma conta filha de ${superiorFinal}, como ${superiorFinal}.10.`);
    }
  }
  if (modelo.some((c) => c.codigo === codigoFinal && c.codigo !== codigo)) {
    throw new Error("Este código já existe no modelo.");
  }
  return modelo.map((c) => {
    if (c.codigo !== codigo && !c.codigo.startsWith(`${codigo}.`)) return c;
    return {
      ...c,
      codigo: codigoFinal + c.codigo.slice(codigo.length),
      nome: c.codigo === codigo ? novoNome : c.nome,
    };
  }).sort((a, b) => a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true }));
}

/** Acompanha a mudança de código da conta e de todas as suas filhas no De-Para. */
export function remapearDePara(
  dePara: Record<string, string>, codigo: string, novoCodigo: string,
): Record<string, string> {
  if (codigo === novoCodigo) return dePara;
  return Object.fromEntries(Object.entries(dePara).map(([origem, destino]) => [
    origem,
    destino === codigo || destino.startsWith(`${codigo}.`)
      ? novoCodigo + destino.slice(codigo.length)
      : destino,
  ]));
}

/** Irmãs que descem uma posição ao inserir em `codigo`: a sequência contínua a partir dele. */
export function contasDeslocadas(modelo: ContaPadrao[], codigo: string): string[] {
  const i = codigo.lastIndexOf(".");
  if (i < 0) return [];
  const mae = codigo.slice(0, i);
  const n = Number(codigo.slice(i + 1));
  const codigos = new Set(modelo.map((c) => c.codigo));
  const lista: string[] = [];
  for (let k = n; codigos.has(`${mae}.${k}`); k += 1) lista.push(`${mae}.${k}`);
  return lista;
}

/** Próximo código da sequência (1.1.2 → 1.1.3). */
export const codigoSeguinte = (codigo: string) => {
  const i = codigo.lastIndexOf(".");
  return `${codigo.slice(0, i)}.${Number(codigo.slice(i + 1)) + 1}`;
};

/** Insere a conta na posição informada, descendo uma posição as irmãs seguintes (com filhas). */
export function inserirContaNaPosicao(
  modelo: ContaPadrao[], superior: string, codigo: string, nome: string,
): ContaPadrao[] {
  let atual = modelo;
  for (const c of [...contasDeslocadas(modelo, codigo.trim())].reverse()) {
    const conta = atual.find((x) => x.codigo === c);
    if (!conta) continue;
    atual = editarContaPadrao(atual, c, conta.nome, codigoSeguinte(c), superior);
  }
  return adicionarContaPadrao(atual, superior, codigo, nome);
}

/** De-Para após a inserção: destinos das contas deslocadas descem junto. */
export function deParaAposInsercao(dePara: Record<string, string>, deslocadas: string[]): Record<string, string> {
  return [...deslocadas].reverse().reduce((d, c) => remapearDePara(d, c, codigoSeguinte(c)), dePara);
}

/** Conta irmã imediatamente acima ou abaixo, na mesma conta-mãe. */
export function irmaVizinha(modelo: ContaPadrao[], codigo: string, direcao: "subir" | "descer"): string | undefined {
  if (!codigo.includes(".")) return undefined;
  const mae = codigo.slice(0, codigo.lastIndexOf("."));
  const irmas = modelo.map((c) => c.codigo)
    .filter((c) => c.startsWith(`${mae}.`) && !c.slice(mae.length + 1).includes("."))
    .sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));
  const i = irmas.indexOf(codigo);
  if (i < 0) return undefined;
  return irmas[direcao === "subir" ? i - 1 : i + 1];
}

const trocarPrefixo = (c: string, a: string, b: string) =>
  c === a || c.startsWith(`${a}.`) ? b + c.slice(a.length)
    : c === b || c.startsWith(`${b}.`) ? a + c.slice(b.length) : c;

/** Sobe ou desce a conta trocando o código com a irmã vizinha; as ramificações acompanham. */
export function moverContaPadrao(
  modelo: ContaPadrao[], codigo: string, direcao: "subir" | "descer",
): { modelo: ContaPadrao[]; vizinha: string } {
  if (!modelo.some((c) => c.codigo === codigo)) throw new Error("Conta não encontrada. Atualize o modelo.");
  const vizinha = irmaVizinha(modelo, codigo, direcao);
  if (!vizinha) throw new Error(direcao === "subir" ? "A conta já é a primeira do seu nível." : "A conta já é a última do seu nível.");
  return {
    vizinha,
    modelo: modelo.map((c) => ({ ...c, codigo: trocarPrefixo(c.codigo, codigo, vizinha) }))
      .sort((a, b) => a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true })),
  };
}

/** Troca os destinos do De-Para entre duas ramificações irmãs. */
export function trocarDePara(dePara: Record<string, string>, a: string, b: string): Record<string, string> {
  return Object.fromEntries(Object.entries(dePara).map(([o, d]) => [o, trocarPrefixo(d, a, b)]));
}

export function excluirContaPadrao(modelo: ContaPadrao[], codigo: string): ContaPadrao[] {
  if (!modelo.some((c) => c.codigo === codigo)) throw new Error("Conta não encontrada. Atualize o modelo.");
  if (codigo === "1" || codigo === "2") throw new Error("Os grupos principais não podem ser excluídos.");
  if (modelo.some((c) => c.codigo.startsWith(`${codigo}.`))) throw new Error("Exclua primeiro as contas filhas desta conta.");
  return modelo.filter((c) => c.codigo !== codigo);
}

export function deParaDoModelo(dePara: Record<string, string>, modelo: ContaPadrao[]): Record<string, string> {
  const codigos = new Set(modelo.map((c) => c.codigo));
  return Object.fromEntries(Object.entries(dePara).filter(([, codigo]) => codigos.has(codigo)));
}

/** Ancestral mapeado mais próximo, seguindo COD_AGL_SUP, não o formato do código. */
function ancestraisMapeados(linhas: LinhaBalanco[], dePara: Record<string, string>): Map<string, string> {
  const porId = new Map(linhas.map((l) => [l.id, l]));
  const ancestrais = new Map<string, string>();
  for (const l of linhas) {
    if (!dePara[l.id]) continue;
    let sup = porId.get(l.codSup);
    const vistos = new Set<string>([l.id]);
    while (sup && !vistos.has(sup.id)) {
      vistos.add(sup.id);
      if (dePara[sup.id]) {
        ancestrais.set(l.id, sup.id);
        break;
      }
      sup = porId.get(sup.codSup);
    }
  }
  return ancestrais;
}

/** Só avisa quando o destino da filha sai da hierarquia do destino da mãe. */
export function conflitosHierarquia(linhas: LinhaBalanco[], dePara: Record<string, string>): Set<string> {
  const conflitos = new Set<string>();
  for (const [filha, mae] of ancestraisMapeados(linhas, dePara)) {
    const destino = dePara[filha];
    const superior = dePara[mae];
    if (destino && superior && destino !== superior && !destino.startsWith(superior + ".")) conflitos.add(filha);
  }
  return conflitos;
}

/** Saldo próprio: saldo da ECD menos descendentes mapeados mais próximos.
 * O restante permanece na mãe mesmo quando só parte das filhas foi mapeada.
 */
export function contribuicoesHierarquicas(
  linhas: LinhaBalanco[],
  dePara: Record<string, string>,
  campo: "vlFin" | "vlIni" = "vlFin",
): Record<string, number> {
  const valores: Record<string, number> = {};
  const natural = (l: LinhaBalanco) => valorNatural(l.grupoBal, l[campo], campo === "vlFin" ? l.dcFin : l.dcIni);
  for (const l of linhas) if (dePara[l.id]) valores[l.id] = natural(l);
  const ancestrais = ancestraisMapeados(linhas, dePara);
  for (const l of linhas) {
    const mae = ancestrais.get(l.id);
    if (mae) valores[mae] = (valores[mae] ?? 0) - natural(l);
  }
  return valores;
}

/** Consolida saldos próprios e propaga uma única vez às contas-mãe do modelo. */
export function consolidar(
  linhas: LinhaBalanco[],
  dePara: Record<string, string>,
  campo: "vlFin" | "vlIni" = "vlFin",
  modelo: ContaPadrao[] = MODELO_PADRAO,
): Record<string, number> {
  const res: Record<string, number> = {};
  const ativo = deParaDoModelo(dePara, modelo);
  const contribuicoes = contribuicoesHierarquicas(linhas, ativo, campo);
  for (const c of modelo) res[c.codigo] = 0;
  for (const l of linhas) {
    const destino = ativo[l.id];
    if (!destino) continue;
    const v = contribuicoes[l.id] ?? 0;
    for (const c of modelo) {
      if (destino === c.codigo || destino.startsWith(c.codigo + ".")) {
        res[c.codigo] = (res[c.codigo] ?? 0) + v;
      }
    }
  }
  return res;
}

export const EXEMPLO_ECD = `|0000|LECD|01012025|31122025|EMPRESA EXEMPLO LTDA|12345678000190|SP||3550308||||0|1|0||0|0||N|N|0|0|1|
|J005|01012025|31122025|1||
|J100|1|T|1||A|ATIVO|900000,00|D|1000000,00|D||
|J100|1.1|T|2|1|A|ATIVO CIRCULANTE|500000,00|D|600000,00|D||
|J100|1.1.1|T|3|1.1|A|DISPONIVEL|150000,00|D|200000,00|D||
|J100|1.1.1.01|D|4|1.1.1|A|Caixa|10000,00|D|20000,00|D||
|J100|1.1.1.02|D|4|1.1.1|A|Bancos Conta Movimento|140000,00|D|180000,00|D||
|J100|1.1.2|D|3|1.1|A|Clientes|250000,00|D|300000,00|D||
|J100|1.1.3|D|3|1.1|A|Estoques|100000,00|D|100000,00|D||
|J100|1.2|T|2|1|A|ATIVO NAO CIRCULANTE|400000,00|D|400000,00|D||
|J100|1.2.1|D|3|1.2|A|Imobilizado|500000,00|D|520000,00|D||
|J100|1.2.2|D|3|1.2|A|(-) Depreciacao Acumulada|100000,00|C|120000,00|C||
|J100|2|T|1||P|PASSIVO|900000,00|C|1000000,00|C||
|J100|2.1|T|2|2|P|PASSIVO CIRCULANTE|300000,00|C|350000,00|C||
|J100|2.1.1|D|3|2.1|P|Fornecedores|200000,00|C|230000,00|C||
|J100|2.1.2|D|3|2.1|P|Impostos a Recolher|100000,00|C|120000,00|C||
|J100|2.3|T|2|2|P|PATRIMONIO LIQUIDO|600000,00|C|650000,00|C||
|J100|2.3.1|D|3|2.3|P|Capital Social|500000,00|C|500000,00|C||
|J100|2.3.2|D|3|2.3|P|Lucros Acumulados|100000,00|C|150000,00|C||
|J990|20|
`;
