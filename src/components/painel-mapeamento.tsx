const fmt = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export interface Divergencia { item: string; original: number; padronizado: number }

/** Mini dashboard: status do mapeamento e divergências entre o demonstrativo original e o modelo padronizado. */
export function PainelMapeamento({ titulo, vinculadas, total, valorPendente, divergencias }: {
  titulo: string; vinculadas: number; total: number; valorPendente: number; divergencias: Divergencia[];
}) {
  const pct = total ? Math.round((vinculadas / total) * 100) : 0;
  const comDif = divergencias.filter((d) => Math.abs(d.original - d.padronizado) >= 0.005);
  const status = pct === 100 && comDif.length === 0 ? { t: "Concluído", c: "text-green-700" } : comDif.length ? { t: "Com divergências", c: "text-destructive" } : { t: "Em andamento", c: "text-amber-700" };
  return (
    <section aria-label={`Painel do mapeamento — ${titulo}`} className="mb-6 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">Painel do mapeamento — {titulo}</h2>
        <span className={`text-sm font-semibold ${status.c}`}>{status.t}</span>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="rounded-md bg-muted p-3">
          <p className="text-xs text-muted-foreground">Linhas vinculadas</p>
          <p className="text-lg font-semibold tabular-nums">{vinculadas} de {total} ({pct}%)</p>
          <div className="mt-2 h-2 rounded bg-background" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso do mapeamento"><div className="h-2 rounded bg-primary" style={{ width: `${pct}%` }} /></div>
        </div>
        <div className="rounded-md bg-muted p-3">
          <p className="text-xs text-muted-foreground">Pendentes</p>
          <p className="text-lg font-semibold tabular-nums">{total - vinculadas} linhas</p>
          <p className="text-xs text-muted-foreground">Valor sem vínculo: {fmt(valorPendente)}</p>
        </div>
        <div className="rounded-md bg-muted p-3">
          <p className="text-xs text-muted-foreground">Divergências entre os modelos</p>
          <p className={`text-lg font-semibold ${comDif.length ? "text-destructive" : ""}`}>{comDif.length ? `${comDif.length} item(ns)` : "Nenhuma ✓"}</p>
          <p className="text-xs text-muted-foreground">Demonstrativo original × modelo padronizado</p>
        </div>
      </div>
      <table className="mt-3 w-full text-sm">
        <thead className="text-left text-xs uppercase text-muted-foreground"><tr><th className="py-1">Conferência</th><th className="py-1 text-right">Original</th><th className="py-1 text-right">Padronizado</th><th className="py-1 text-right">Diferença</th></tr></thead>
        <tbody>{divergencias.map((d) => { const dif = d.padronizado - d.original; const ok = Math.abs(dif) < 0.005; return (
          <tr key={d.item} className="border-t border-border">
            <td className="py-1">{d.item}</td>
            <td className="py-1 text-right tabular-nums">{fmt(d.original)}</td>
            <td className="py-1 text-right tabular-nums">{fmt(d.padronizado)}</td>
            <td className={`py-1 text-right tabular-nums font-medium ${ok ? "text-green-700" : "text-destructive"}`}>{ok ? "OK ✓" : fmt(dif)}</td>
          </tr>
        ); })}</tbody>
      </table>
    </section>
  );
}
