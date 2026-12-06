import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ModeloBalanco } from "../components/modelo-balanco";
import { ModeloDre } from "../components/modelo-dre";
import { MapeamentoDre } from "../components/mapeamento-dre";
import { parseDre, EXEMPLO_J150, type LinhaDre } from "../lib/dre";
import { ModeloDfc } from "../components/modelo-dfc";
import { PainelMapeamento } from "../components/painel-mapeamento";
import { MapeamentoDfc } from "../components/mapeamento-dfc";
import type { LinhaDfc } from "../lib/dfc";
import { useConta } from "../components/conta-provider";
import { AcessoConta } from "../components/acesso-conta";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { obterModelo, incluirContaModelo, editarContaModelo, excluirContaModelo, moverContaModelo, inserirContaPosicao, obterNiveis, definirNiveis } from "../lib/modelo.functions";
import {
  consolidar,
  deParaDoModelo,
  conflitosHierarquia,
  remapearDePara,
  trocarDePara,
  niveisEcd,
  deParaAposInsercao,
  EXEMPLO_ECD,
  MODELO_PADRAO,
  parseEcd,
  type Ecd,
  type LinhaBalanco,
  type ContaPadrao, valorNatural } from "../lib/ecd";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "De-Para ECD — Balanço padronizado" },
      { name: "description", content: "Importe o balanço da ECD, veja a transcrição literal e faça o de-para para o modelo padrão." },
      { property: "og:title", content: "De-Para ECD — Balanço padronizado" },
      { property: "og:description", content: "Transcrição literal do J100 da ECD e de-para para um plano padronizado." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Pagina,
});

const fmt = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const CHAVE = "depara-ecd";

const corClasse: Record<string, string> = {
  Grupo: "bg-primary text-primary-foreground",
  Subgrupo: "bg-accent text-accent-foreground",
  "Sintética": "bg-secondary text-secondary-foreground border border-border",
  "Analítica": "bg-background text-muted-foreground border border-border",
};

function Pagina() {
  const { user } = useConta();
  return <Index key={user?.id ?? "visitante"} />;
}

function Index() {
  const { user, recuperando } = useConta();
  const queryClient = useQueryClient();
  const lerModelo = useServerFn(obterModelo);
  const salvarConta = useServerFn(incluirContaModelo);
  const editarConta = useServerFn(editarContaModelo);
  const excluirConta = useServerFn(excluirContaModelo);
  const moverConta = useServerFn(moverContaModelo);
  const inserirConta = useServerFn(inserirContaPosicao);
  const modeloQuery = useQuery({ queryKey: ["modelo-balanco", user?.id], queryFn: () => lerModelo(), enabled: !!user, retry: 1 });
  const modelo = modeloQuery.data ?? MODELO_PADRAO;
  const lerNiveis = useServerFn(obterNiveis);
  const salvarNiveis = useServerFn(definirNiveis);
  const niveisQuery = useQuery({ queryKey: ["modelo-niveis", user?.id], queryFn: () => lerNiveis(), enabled: !!user, retry: 1 });
  const niveis = niveisQuery.data ?? 3;
  const niveisMutation = useMutation({ mutationFn: salvarNiveis, onSuccess: async (r) => { queryClient.setQueryData(["modelo-niveis", user?.id], r.niveis); const codigos = new Set(r.modelo.map((c) => c.codigo)); setDePara((anterior) => Object.fromEntries(Object.entries(anterior).filter(([, c]) => codigos.has(c)))); await atualizarModelo(r.modelo); } });
  const contaMutation = useMutation({
    mutationFn: salvarConta,
    onSuccess: async (conta) => {
      queryClient.setQueryData<ContaPadrao[]>(["modelo-balanco", user?.id], (anterior) => [...(anterior ?? modelo), conta].sort((a, b) => a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true })));
      await queryClient.invalidateQueries({ queryKey: ["modelo-balanco", user?.id] });
    },
  });
  const [ecd, setEcd] = useState<Ecd | null>(null);
  const [dePara, setDePara] = useState<Record<string, string>>({});
  const [deParaCarregado, setDeParaCarregado] = useState(false);
  const [aba, setAba] = useState<"depara" | "literal" | "padrao">("literal");
  const [filtro, setFiltro] = useState<"todas" | "pendentes" | "analiticas">("todas");
  const [erro, setErro] = useState("");
  const [menu, setMenu] = useState<"modelos" | "mapeamento">("mapeamento");
  const [demonstracao, setDemonstracao] = useState<"balanco" | "dre" | "dfc">("balanco");
  const [dfcLinhas, setDfcLinhas] = useState<LinhaDfc[]>([]);
  const [deParaDfc, setDeParaDfc] = useState<Record<string, string>>({});
  const [deParaDfcCarregado, setDeParaDfcCarregado] = useState(false);
  const [dreLinhas, setDreLinhas] = useState<LinhaDre[]>([]);
  const [deParaDre, setDeParaDre] = useState<Record<string, string>>({});
  const [deParaDreCarregado, setDeParaDreCarregado] = useState(false);
  const atualizarModelo = async (atualizado: ContaPadrao[]) => {
    queryClient.setQueryData(["modelo-balanco", user?.id], atualizado);
    await queryClient.invalidateQueries({ queryKey: ["modelo-balanco", user?.id] });
  };
  const editarMutation = useMutation({ mutationFn: editarConta, onSuccess: async (atualizado, variaveis) => {
    setDePara((anterior) => remapearDePara(anterior, variaveis.data.codigo, variaveis.data.novoCodigo));
    await atualizarModelo(atualizado);
  } });
  const excluirMutation = useMutation({ mutationFn: excluirConta, onSuccess: async (atualizado, variaveis) => {
    setDePara((anterior) => Object.fromEntries(Object.entries(anterior).filter(([, codigo]) => codigo !== variaveis.data.codigo)));
    await atualizarModelo(atualizado);
  } });
  const inserirMutation = useMutation({ mutationFn: inserirConta, onSuccess: async (r) => {
    setDePara((anterior) => deParaAposInsercao(anterior, r.deslocadas));
    await atualizarModelo(r.modelo);
  } });
  const moverMutation = useMutation({ mutationFn: moverConta, onSuccess: async (r, variaveis) => {
    setDePara((anterior) => trocarDePara(anterior, variaveis.data.codigo, r.vizinha));
    await atualizarModelo(r.modelo);
  } });
  const deParaAtivo = useMemo(() => deParaDoModelo(dePara, modelo), [dePara, modelo]);
  const usos = useMemo(() => {
    const contagem: Record<string, number> = {};
    for (const codigo of Object.values(dePara)) contagem[codigo] = (contagem[codigo] ?? 0) + 1;
    return contagem;
  }, [dePara]);

  useEffect(() => {
    try {
      const s = localStorage.getItem(CHAVE);
      if (s) setDePara(JSON.parse(s) as Record<string, string>);
    } catch {
      /* ignora */
    } finally {
      setDeParaCarregado(true);
    }
  }, []);
  useEffect(() => {
    try {
      const s = localStorage.getItem("depara-dre");
      if (s) setDeParaDre(JSON.parse(s) as Record<string, string>);
    } catch {
      /* ignora */
    } finally {
      setDeParaDreCarregado(true);
    }
  }, []);
  useEffect(() => {
    if (deParaDreCarregado) localStorage.setItem("depara-dre", JSON.stringify(deParaDre));
  }, [deParaDre, deParaDreCarregado]);
  useEffect(() => {
    try {
      const s = localStorage.getItem("depara-dfc");
      if (s) setDeParaDfc(JSON.parse(s) as Record<string, string>);
    } catch {
      /* ignora */
    } finally {
      setDeParaDfcCarregado(true);
    }
  }, []);
  useEffect(() => {
    if (deParaDfcCarregado) localStorage.setItem("depara-dfc", JSON.stringify(deParaDfc));
  }, [deParaDfc, deParaDfcCarregado]);
  const usosDfc = useMemo(() => {
    const c: Record<string, number> = {};
    for (const d of Object.values(deParaDfc)) c[d] = (c[d] ?? 0) + 1;
    return c;
  }, [deParaDfc]);
  const usosDre = useMemo(() => {
    const c: Record<string, number> = {};
    for (const d of Object.values(deParaDre)) c[d] = (c[d] ?? 0) + 1;
    return c;
  }, [deParaDre]);
  useEffect(() => {
    if (deParaCarregado) localStorage.setItem(CHAVE, JSON.stringify(dePara));
  }, [dePara, deParaCarregado]);

  function carregar(texto: string) {
    const r = parseEcd(texto);
    if (!r.linhas.length) {
      setErro("Nenhum registro J100 (Balanço Patrimonial) encontrado no arquivo.");
      setEcd(null);
      return;
    }
    setErro("");
    setEcd(r);
    setDreLinhas(parseDre(texto));
  }

  async function onArquivo(file: File) {
    const buf = await file.arrayBuffer();
    carregar(new TextDecoder("windows-1252").decode(buf));
  }

  const linhas = ecd?.linhas ?? [];
  const dup = useMemo(() => conflitosHierarquia(linhas, deParaAtivo), [linhas, deParaAtivo]);
  const saldo = useMemo(() => consolidar(linhas, deParaAtivo, "vlFin", modelo), [linhas, deParaAtivo, modelo]);
  const analiticas = linhas.filter((l) => l.tipo === "D");
  const mapeadasAnal = analiticas.filter((l) => deParaAtivo[l.id]).length;

  const visiveis = linhas.filter((l) =>
    filtro === "todas" ? true : filtro === "analiticas" ? l.tipo === "D" : l.tipo === "D" && !deParaAtivo[l.id],
  );

  function sugerir() {
    const novo = { ...dePara };
    for (const l of analiticas) {
      if (deParaAtivo[l.id]) continue;
      const d = l.descricao.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const regra: [RegExp, string][] = [
        [/caixa|banco|disponi/, "1.1.1"],
        [/aplica/, "1.1.2"],
        [/client|receber|duplicata/, "1.1.3"],
        [/estoque|mercador/, "1.1.4"],
        [/recuperar/, "1.1.5"],
        [/adiantament/, l.grupoBal === "A" ? "1.1.6" : "2.1.9"],
        [/deprecia|amortiza/, "1.2.5"],
        [/imobiliz|maquin|veicul|edific|terreno|movei/, "1.2.3"],
        [/intangiv|software|marca/, "1.2.4"],
        [/investiment|participa/, "1.2.2"],
        [/fornecedor/, "2.1.1"],
        [/emprestim|financiam/, "2.1.2"],
        [/salari|ferias|inss|fgts|trabalh/, "2.1.3"],
        [/imposto|tribut|recolher|icms|pis|cofins|irpj|csll/, "2.1.4"],
        [/capital/, "2.3.1"],
        [/reserva/, "2.3.2"],
        [/lucro|prejuiz/, "2.3.3"],
      ];
      const achou = regra.find(([re]) => re.test(d));
      if (achou && modelo.some((c) => c.codigo === achou[1])) novo[l.id] = achou[1];
    }
    setDePara(novo);
  }

  function exportar() {
    const blob = new Blob([JSON.stringify(dePara, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "de-para-ecd.json";
    a.click();
  }

  async function importar(file: File) {
    try {
      setDePara(JSON.parse(await file.text()) as Record<string, string>);
    } catch {
      setErro("Arquivo de de-para inválido.");
    }
  }

  const totAtivo = saldo["1"] ?? 0;
  const totPassivo = saldo["2"] ?? 0;
  const raizes = linhas.filter((l) => !l.codSup || !linhas.some((x) => x.id === l.codSup));
  const origAtivo = raizes.filter((l) => l.grupoBal === "A").reduce((t, l) => t + valorNatural(l.grupoBal, l.vlFin, l.dcFin), 0);
  const origPassivo = raizes.filter((l) => l.grupoBal !== "A").reduce((t, l) => t + valorNatural(l.grupoBal, l.vlFin, l.dcFin), 0);
  const coberta = (l: (typeof linhas)[number]) => { let c: (typeof linhas)[number] | undefined = l; const vistos = new Set<string>(); while (c && !vistos.has(c.id)) { if (deParaAtivo[c.id]) return true; vistos.add(c.id); const sup: string = c.codSup; c = linhas.find((x) => x.id === sup); } return false; };
  const pendenteBal = analiticas.filter((l) => !coberta(l)).reduce((t, l) => t + Math.abs(valorNatural(l.grupoBal, l.vlFin, l.dcFin)), 0);
  const cobertasAnal = analiticas.filter(coberta).length;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">De-Para ECD</h1>
            <p className="text-sm text-muted-foreground">Balanço Patrimonial (J100) → Modelo padronizado</p>
          </div>
          <nav aria-label="Menu principal" className="flex gap-1 rounded-lg border border-border bg-muted p-1">
            {([["modelos", "Modelos"], ["mapeamento", "Mapeamento"]] as const).map(([k, n]) => (
              <button key={k} type="button" aria-current={menu === k ? "page" : undefined} onClick={() => setMenu(k)}
                className={`rounded-md px-4 py-2 text-sm font-medium ${menu === k ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>{n}</button>
            ))}
          </nav>
          {menu === "mapeamento" && <div className="flex flex-wrap gap-2">
            <label className="cursor-pointer rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
              Importar arquivo ECD (.txt)
              <input type="file" accept=".txt" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onArquivo(f); }} />
            </label>
            <button onClick={() => carregar(EXEMPLO_ECD + EXEMPLO_J150)} className="rounded-md border border-input px-4 py-2 text-sm font-medium hover:bg-accent">
              Carregar exemplo
            </button>
          </div>}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-6">
        {recuperando && <AcessoConta />}
        {!recuperando && <div role="radiogroup" aria-label="Demonstração" className="mb-4 inline-flex gap-1 rounded-lg border border-border bg-muted p-1">
          {([["balanco", "Balanço Patrimonial"], ["dre", "DRE"], ["dfc", "DFC"]] as const).map(([k, n]) => (
            <button key={k} type="button" role="radio" aria-checked={demonstracao === k} onClick={() => setDemonstracao(k)}
              className={`rounded-md px-4 py-1.5 text-sm font-medium ${demonstracao === k ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>{n}</button>
          ))}
        </div>}
        {menu === "modelos" && !recuperando && demonstracao === "dre" && <ModeloDre usos={usosDre} />}
        {menu === "modelos" && !recuperando && demonstracao === "dfc" && <ModeloDfc usos={usosDfc} />}
        {menu === "modelos" && !recuperando && demonstracao === "balanco" && <ModeloBalanco modelo={modelo} onAdd={(conta) => contaMutation.mutateAsync({ data: conta })} onInsert={(conta) => inserirMutation.mutateAsync({ data: conta })} niveis={niveis} niveisEcd={niveisEcd(ecd?.linhas ?? [])} onNiveis={(n, removerExcedentes) => niveisMutation.mutateAsync({ data: { niveis: n, removerExcedentes } })} onEdit={(conta) => editarMutation.mutateAsync({ data: conta })} onDelete={(codigo) => excluirMutation.mutateAsync({ data: { codigo } })} onMove={(codigo, direcao) => moverMutation.mutateAsync({ data: { codigo, direcao } })} usos={usos} carregando={!!user && modeloQuery.isPending} falha={!!user && modeloQuery.isError} tentarNovamente={() => { void modeloQuery.refetch(); }} />}
        {erro && <div className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{erro}</div>}

        {menu === "mapeamento" && (demonstracao === "dfc" ? <MapeamentoDfc linhas={dfcLinhas} setLinhas={setDfcLinhas} dePara={deParaDfc} setDePara={setDeParaDfc} /> : ecd && demonstracao === "dre" ? <MapeamentoDre linhas={dreLinhas} dePara={deParaDre} setDePara={setDeParaDre} /> : !ecd ? (
          <div className="rounded-lg border border-dashed border-border bg-card p-12 text-center">
            <h2 className="text-lg font-semibold">Importe o arquivo da ECD</h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
              Envie o arquivo SPED Contábil (.txt). O sistema lê o Balanço Patrimonial (registro J100), identifica
              grupos, subgrupos, contas sintéticas e analíticas, e permite fazer o de-para conta a conta.
            </p>
          </div>
        ) : (
          <>
            <PainelMapeamento titulo="Balanço Patrimonial" vinculadas={cobertasAnal} total={analiticas.length} valorPendente={pendenteBal} divergencias={[
              { item: "Total do Ativo", original: origAtivo, padronizado: totAtivo },
              { item: "Total do Passivo + PL", original: origPassivo, padronizado: totPassivo },
              { item: "Ativo − Passivo (deve ser zero)", original: origAtivo - origPassivo, padronizado: totAtivo - totPassivo },
            ]} />
            <section className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Info titulo="Empresa" valor={ecd.empresa || "—"} sub={ecd.cnpj} />
              <Info titulo="Período" valor={`${data(ecd.dtIni)} a ${data(ecd.dtFin)}`} sub={`${linhas.length} linhas no balanço`} />
              <Info titulo="Analíticas mapeadas" valor={`${mapeadasAnal} de ${analiticas.length}`} sub={dup.size ? `${dup.size} fora da hierarquia — revisar` : "Hierarquia respeitada"} />
              <Info titulo="Ativo × Passivo (padrão)" valor={`${fmt(totAtivo)} / ${fmt(totPassivo)}`} sub={Math.abs(totAtivo - totPassivo) < 0.005 ? "Fechado ✓" : `Diferença ${fmt(totAtivo - totPassivo)}`} />
            </section>

            <nav className="mb-4 flex gap-1 border-b border-border" role="tablist">
              {([["literal", "Transcrição literal"], ["depara", "De-Para"], ["padrao", "Balanço padronizado"]] as const).map(([k, n]) => (
                <button key={k} role="tab" aria-selected={aba === k} onClick={() => setAba(k)}
                  className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${aba === k ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
                  {n}
                </button>
              ))}
            </nav>

            {aba === "depara" && (
              <>
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <select value={filtro} onChange={(e) => setFiltro(e.target.value as typeof filtro)} className="rounded-md border border-input bg-background px-3 py-2 text-sm" aria-label="Filtro">
                    <option value="todas">Todas as contas</option>
                    <option value="analiticas">Somente analíticas</option>
                    <option value="pendentes">Analíticas pendentes</option>
                  </select>
                  <button onClick={sugerir} className="rounded-md border border-input px-3 py-2 text-sm hover:bg-accent">Sugerir pela descrição</button>
                  <button onClick={exportar} className="rounded-md border border-input px-3 py-2 text-sm hover:bg-accent">Exportar de-para</button>
                  <label className="cursor-pointer rounded-md border border-input px-3 py-2 text-sm hover:bg-accent">
                    Importar de-para
                    <input type="file" accept=".json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importar(f); }} />
                  </label>
                  <button onClick={() => setDePara({})} className="rounded-md px-3 py-2 text-sm text-destructive hover:bg-destructive/10">Limpar</button>
                </div>
                <div className="overflow-x-auto rounded-lg border border-border bg-card">
                  <table className="w-full text-sm">
                    <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
                      <tr><th className="px-3 py-2">Código</th><th className="px-3 py-2">Descrição (ECD)</th><th className="px-3 py-2">Classe</th><th className="px-3 py-2 text-right">Saldo final</th><th className="px-3 py-2">Conta padrão</th></tr>
                    </thead>
                    <tbody>
                      {visiveis.map((l) => <LinhaDePara key={l.id} modelo={modelo} l={l} valor={dePara[l.id] ?? ""} dup={dup.has(l.id)} onChange={(v) => setDePara((p) => { const n = { ...p }; if (v) n[l.id] = v; else delete n[l.id]; return n; })} />)}
                    </tbody>
                  </table>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">Mapeie grupos, subgrupos e contas respeitando a hierarquia: Ativo → Ativo Circulante → Caixa e Equivalentes. Os saldos das filhas detalham o saldo da mãe, sem somar duas vezes. A parte ainda não detalhada permanece na conta-mãe.</p>
              </>
            )}

            {aba === "literal" && (
              <div className="overflow-x-auto rounded-lg border border-border bg-card">
                <table className="w-full font-mono text-xs">
                  <thead className="bg-muted text-left uppercase text-muted-foreground">
                    <tr><th className="px-3 py-2">COD_AGL</th><th className="px-3 py-2">IND</th><th className="px-3 py-2">NÍVEL</th><th className="px-3 py-2">SUP</th><th className="px-3 py-2">GRP</th><th className="px-3 py-2">DESCRIÇÃO</th><th className="px-3 py-2 text-right">VL INICIAL</th><th className="px-3 py-2">D/C</th><th className="px-3 py-2 text-right">VL FINAL</th><th className="px-3 py-2">D/C</th></tr>
                  </thead>
                  <tbody>
                    {linhas.map((l) => (
                      <tr key={l.id} className="border-t border-border" title={l.linhaOriginal}>
                        <td className="px-3 py-1.5">{l.id}</td><td className="px-3 py-1.5">{l.tipo}</td><td className="px-3 py-1.5">{l.nivel}</td><td className="px-3 py-1.5">{l.codSup}</td><td className="px-3 py-1.5">{l.grupoBal}</td>
                        <td className="px-3 py-1.5" style={{ paddingLeft: `${l.nivel * 12}px` }}>{l.descricao}</td>
                        <td className="px-3 py-1.5 text-right">{fmt(l.vlIni)}</td><td className="px-3 py-1.5">{l.dcIni}</td><td className="px-3 py-1.5 text-right">{fmt(l.vlFin)}</td><td className="px-3 py-1.5">{l.dcFin}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {aba === "padrao" && (
              <div className="overflow-x-auto rounded-lg border border-border bg-card">
                <p className="px-3 py-3 text-xs text-muted-foreground">Saldos consolidados pela hierarquia, sem duplicação. Cada conta-mãe inclui suas filhas e o saldo ainda não detalhado. Destinos fora da hierarquia são sinalizados no De-Para para revisão.</p>
                <table className="w-full text-sm">
                  <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
                    <tr><th className="px-3 py-2">Código</th><th className="px-3 py-2">Conta padrão</th><th className="px-3 py-2 text-right">Saldo final</th><th className="px-3 py-2">Contas ECD de origem</th></tr>
                  </thead>
                  <tbody>
                    {modelo.map((c) => {
                      const nivel = c.codigo.split(".").length;
                      const origens = linhas.filter((l) => dePara[l.id] === c.codigo);
                      return (
                        <tr key={c.codigo} className={`border-t border-border ${nivel === 1 ? "bg-primary/10 font-semibold" : nivel === 2 ? "font-medium" : ""}`}>
                          <td className="px-3 py-1.5 font-mono text-xs">{c.codigo}</td>
                          <td className="px-3 py-1.5" style={{ paddingLeft: `${nivel * 14}px` }}>{c.nome}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums">{fmt(saldo[c.codigo] ?? 0)}</td>
                          <td className="px-3 py-1.5 text-xs text-muted-foreground">{origens.map((o) => `${o.id} ${o.descricao}`).join("; ")}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ))}
      </main>
    </div>
  );
}

function data(d: string) {
  return d.length === 8 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d;
}

function Info({ titulo, valor, sub }: { titulo: string; valor: string; sub: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="text-xs uppercase text-muted-foreground">{titulo}</div>
      <div className="mt-1 truncate font-semibold">{valor}</div>
      <div className="text-xs text-muted-foreground">{sub}</div>
    </div>
  );
}

function LinhaDePara({ l, modelo, valor, dup, onChange }: { l: LinhaBalanco; modelo: ContaPadrao[]; valor: string; dup: boolean; onChange: (v: string) => void }) {
  const opcoes = modelo.filter((c) => c.grupo === l.grupoBal || !["A", "P"].includes(l.grupoBal));
  return (
    <tr className={`border-t border-border ${l.tipo === "T" ? "font-medium" : ""} ${dup ? "bg-destructive/10" : ""}`}>
      <td className="px-3 py-1.5 font-mono text-xs">{l.id}</td>
      <td className="px-3 py-1.5" style={{ paddingLeft: `${l.nivel * 14}px` }}>{l.descricao}</td>
      <td className="px-3 py-1.5"><span className={`rounded px-2 py-0.5 text-xs ${corClasse[l.classe] ?? ""}`}>{l.classe}</span></td>
      <td className="px-3 py-1.5 text-right tabular-nums">{fmt(l.vlFin)} {l.dcFin}</td>
      <td className="px-3 py-1.5">
        <select aria-label={`Conta padrão para ${l.id}`} value={valor} onChange={(e) => onChange(e.target.value)}
          className={`w-full min-w-56 rounded-md border bg-background px-2 py-1 text-sm ${valor ? "border-primary" : l.tipo === "D" ? "border-destructive/50" : "border-input"}`}>
          <option value="">— não mapeada —</option>
          {valor && !opcoes.some((c) => c.codigo === valor) && <option value={valor}>{valor} — conta indisponível; revise o destino</option>}
          {opcoes.map((c) => <option key={c.codigo} value={c.codigo}>{c.codigo} {c.nome}</option>)}
        </select>
        {dup && <div className="text-xs text-destructive">Revisar: destino fora da hierarquia da conta-mãe mapeada</div>}
        {valor && !opcoes.some((c) => c.codigo === valor) && <div className="text-xs text-destructive">Conta fora do modelo atual. Selecione um novo destino.</div>}
      </td>
    </tr>
  );
}
