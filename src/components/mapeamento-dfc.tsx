import { PainelMapeamento } from "./painel-mapeamento";
import { useMemo, useState } from "react";
import { calcularDfc, parseDfc, EXEMPLO_DFC, type LinhaDfc } from "../lib/dfc";
import { useModeloDfc } from "./use-modelo-dfc";

const fmt = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function MapeamentoDfc({ linhas, setLinhas, dePara, setDePara }: {
  linhas: LinhaDfc[]; setLinhas: (l: LinhaDfc[]) => void; dePara: Record<string, string>; setDePara: (f: (d: Record<string, string>) => Record<string, string>) => void;
}) {
  const { contas } = useModeloDfc();
  const [erro, setErro] = useState("");
  const [aba, setAba] = useState<"literal" | "depara" | "padrao">("literal");
  const destinos = useMemo(() => contas.filter((c) => c.tipo === "A"), [contas]);
  const ativos = useMemo(() => {
    const ids = new Set(destinos.map((c) => c.id));
    return Object.fromEntries(Object.entries(dePara).filter(([, d]) => ids.has(d)));
  }, [dePara, destinos]);
  const valores = useMemo(() => calcularDfc(contas, linhas, ativos), [contas, linhas, ativos]);
  const mapeadas = linhas.filter((l) => ativos[l.id]).length;
  const detalhe = linhas.filter((l) => l.tipo !== "T");
  const pendente = detalhe.filter((l) => !ativos[l.id]).reduce((t, l) => t + Math.abs(l.valor), 0);
  const ultimoTotal = [...contas].reverse().find((c) => c.tipo === "S");
  const totaisOrig = linhas.filter((l) => l.tipo === "T");
  const origFinal = totaisOrig.length ? (totaisOrig[totaisOrig.length - 1]?.valor ?? 0) : detalhe.reduce((t, l) => t + l.valor, 0);
  const somaVinc = detalhe.filter((l) => ativos[l.id]).reduce((t, l) => t + l.valor, 0);
  const somaDest = linhas.filter((l) => ativos[l.id]).reduce((t, l) => t + l.valor, 0);

  const importar = (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <label className="cursor-pointer rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
        Importar DFC (.csv/.txt)
        <input type="file" accept=".csv,.txt" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; const t = new TextDecoder("windows-1252").decode(await f.arrayBuffer()); const r = parseDfc(t); setErro(r.length ? "" : "Nenhuma linha de DFC encontrada. Use \"código;descrição;valor\"."); if (r.length) setLinhas(r); e.target.value = ""; }} />
      </label>
      <button type="button" onClick={() => { setErro(""); setLinhas(parseDfc(EXEMPLO_DFC)); }} className="rounded-md border border-input px-4 py-2 text-sm font-medium hover:bg-accent">Carregar exemplo DFC</button>
      {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
    </div>
  );

  if (linhas.length === 0) return (
    <>
      {importar}
      <div className="rounded-lg border border-dashed border-border bg-card p-12 text-center">
        <h2 className="text-lg font-semibold">Importe a DFC</h2>
        <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">A ECD não traz a DFC em registro estruturado (ela vai como anexo no J800). Envie a DFC exportada do sistema contábil em CSV/TXT com "código;descrição;valor" (saídas negativas ou entre parênteses), ou linhas |DFC|código|nível|descrição|valor|D/C|.</p>
      </div>
    </>
  );

  return (
    <>
      {importar}
      <PainelMapeamento titulo="DFC" vinculadas={detalhe.filter((l) => ativos[l.id]).length} total={detalhe.length} valorPendente={pendente} divergencias={[
        { item: "Saldo final de caixa", original: origFinal, padronizado: ultimoTotal ? (valores[ultimoTotal.id] ?? 0) : 0 },
        { item: "Linhas vinculadas (sem totalizadoras) × total enviado ao modelo", original: somaVinc, padronizado: somaDest },
      ]} />
      <p className="mb-3 text-sm text-muted-foreground">{linhas.length} linhas na DFC importada · {mapeadas} vinculadas. Sem hierarquia: cada linha vinculada soma no destino escolhido.</p>
      <nav className="mb-4 flex gap-1 border-b border-border" role="tablist" aria-label="Abas da DFC">
        {([["literal", "Transcrição literal DFC"], ["depara", "De-Para DFC"], ["padrao", "DFC padronizada"]] as const).map(([k, n]) => (
          <button key={k} role="tab" aria-selected={aba === k} onClick={() => setAba(k)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${aba === k ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}>{n}</button>
        ))}
      </nav>
      {aba === "literal" && (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="px-3 py-2">Código</th><th className="px-3 py-2">Nível</th><th className="px-3 py-2">Descrição</th><th className="px-3 py-2 text-right">Valor</th><th className="px-3 py-2">Ind.</th><th className="px-3 py-2">Linha original</th></tr></thead>
            <tbody>{linhas.map((l) => (
              <tr key={l.id} className={`border-t border-border ${l.tipo === "T" ? "font-semibold" : ""}`}>
                <td className="px-3 py-1.5 font-mono text-xs">{l.id}</td>
                <td className="px-3 py-1.5 text-xs">{l.nivel}</td>
                <td className="px-3 py-1.5">{l.descricao}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{fmt(l.valor)}</td>
                <td className="px-3 py-1.5 text-xs">{l.indicador}</td>
                <td className="px-3 py-1.5 font-mono text-[11px] text-muted-foreground">{l.linhaOriginal}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {aba === "depara" && (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="px-3 py-2">Linha importada</th><th className="px-3 py-2 text-right">Valor</th><th className="px-3 py-2">Linha da DFC padrão</th></tr></thead>
            <tbody>{linhas.map((l) => (
              <tr key={l.id} className="border-t border-border">
                <td className="px-3 py-1.5"><span className="font-mono text-xs text-muted-foreground">{l.id}</span> {l.descricao}{l.tipo === "T" && <span className="ml-2 text-xs text-muted-foreground">(totalizadora)</span>}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{fmt(l.valor)}</td>
                <td className="px-3 py-1.5">
                  <select aria-label={`Linha da DFC para ${l.id}`} value={ativos[l.id] ?? ""} onChange={(e) => { const v = e.target.value; setDePara((d) => { const n = { ...d }; if (v) n[l.id] = v; else delete n[l.id]; return n; }); }}
                    className="w-full rounded-md border border-input bg-background px-2 py-1 text-sm">
                    <option value="">— não vinculada —</option>
                    {destinos.map((c) => <option key={c.id} value={c.id}>{contas.indexOf(c) + 1}. {c.nome}</option>)}
                  </select>
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {aba === "padrao" && (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="px-3 py-2">Posição</th><th className="px-3 py-2">Linha da DFC</th><th className="px-3 py-2 text-right">Valor</th><th className="px-3 py-2">Linhas de origem</th></tr></thead>
            <tbody>{contas.map((c, i) => (
              <tr key={c.id} className={`border-t border-border ${c.tipo !== "A" ? "bg-primary/10 font-semibold" : ""}`}>
                <td className="px-3 py-1.5 font-mono text-xs">{i + 1}</td>
                <td className="px-3 py-1.5">{c.nome}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{fmt(valores[c.id] ?? 0)}</td>
                <td className="px-3 py-1.5 text-xs text-muted-foreground">{linhas.filter((l) => ativos[l.id] === c.id).map((l) => `${l.id} ${l.descricao}`).join("; ")}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </>
  );
}
