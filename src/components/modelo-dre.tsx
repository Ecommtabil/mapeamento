import { useState, type FormEvent } from "react";
import { MODELOS_DRE, adicionarContaDre, editarContaDre, excluirContaDre, moverContaDre, type ContaDre, type ModeloDreBase } from "../lib/dre";
import { useModeloDre } from "./use-modelo-dre";
import { AcessoConta } from "./acesso-conta";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "./ui/alert-dialog";

const campo = "mt-1 w-full rounded-md border border-input bg-background px-3 py-2";

export function ModeloDre({ usos }: { usos: Record<string, number> }) {
  const { modeloBase, contas, carregando, falha, salvar, logado } = useModeloDre();
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [posicao, setPosicao] = useState("");
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState<"S" | "A">("A");
  const [editando, setEditando] = useState<ContaDre | null>(null);
  const [nomeEdicao, setNomeEdicao] = useState("");
  const [tipoEdicao, setTipoEdicao] = useState<"S" | "A">("A");
  const [excluindo, setExcluindo] = useState<ContaDre | null>(null);
  const [trocando, setTrocando] = useState<ModeloDreBase | null>(null);
  const bloqueado = !logado || carregando || falha || salvando;

  async function aplicar(acao: () => ContaDre[], ok: string, base: ModeloDreBase = modeloBase) {
    setErro(""); setMensagem("");
    try {
      const novas = acao();
      setSalvando(true);
      await salvar({ modeloBase: base, contas: novas });
      setMensagem(ok);
      return true;
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível salvar o modelo de DRE.");
      return false;
    } finally { setSalvando(false); }
  }

  async function incluir(e: FormEvent) {
    e.preventDefault();
    const p = Number(posicao) || contas.length + 1;
    if (await aplicar(() => adicionarContaDre(contas, p, nome, tipo, crypto.randomUUID()), `Linha "${nome.trim()}" incluída na posição ${Math.min(p, contas.length + 1)}.`)) { setNome(""); setPosicao(""); }
  }

  return (
    <section aria-labelledby="dre-modelo-titulo" className="mb-6 rounded-lg border border-border bg-card p-5">
      <h2 id="dre-modelo-titulo" className="text-lg font-semibold">Modelo de DRE</h2>
      <p className="mt-1 text-sm text-muted-foreground">Escolha um dos modelos padrão e ajuste as linhas. Linhas de valor recebem as contas da ECD pelo De-Para; linhas totalizadoras (=) somam automaticamente tudo o que está acima delas.</p>
      <AcessoConta />
      {carregando && <p role="status" className="mt-3 text-sm">Carregando seu modelo de DRE…</p>}
      {falha && <p role="alert" className="mt-3 text-sm text-destructive">Não foi possível carregar seu modelo de DRE.</p>}
      <fieldset className="mt-4 rounded-md border border-border bg-muted p-3">
        <legend className="px-1 text-sm font-medium" id="dre-base-titulo">Qual DRE você quer usar?</legend>
        <div role="radiogroup" aria-labelledby="dre-base-titulo" className="grid gap-2 sm:grid-cols-2">
          {(Object.keys(MODELOS_DRE) as ModeloDreBase[]).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={modeloBase === k} disabled={bloqueado} onClick={() => { if (k !== modeloBase) setTrocando(k); }}
              className={`rounded-md border p-3 text-left text-sm disabled:opacity-50 ${modeloBase === k ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background"}`}>
              <span className="block font-semibold">{MODELOS_DRE[k].titulo}</span>
              <span className="block text-xs opacity-80">{MODELOS_DRE[k].descricao} {MODELOS_DRE[k].contas.length} linhas.</span>
            </button>
          ))}
        </div>
      </fieldset>
      <form onSubmit={(e) => void incluir(e)}>
        <fieldset disabled={bloqueado} className="mt-4 grid items-end gap-3 disabled:opacity-50 md:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm font-medium">Posição
            <input type="number" min={1} max={contas.length + 1} value={posicao} onChange={(e) => setPosicao(e.target.value)} placeholder={`${contas.length + 1} (fim)`} className={campo} />
          </label>
          <label className="text-sm font-medium">Nome da nova linha
            <input required maxLength={200} value={nome} onChange={(e) => setNome(e.target.value)} className={campo} />
          </label>
          <label className="text-sm font-medium">Tipo da linha
            <select value={tipo} onChange={(e) => setTipo(e.target.value === "S" ? "S" : "A")} className={campo}>
              <option value="A">Linha de valor (recebe De-Para)</option>
              <option value="S">Totalizadora (=)</option>
            </select>
          </label>
          <button type="submit" className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">{salvando ? "Salvando…" : "Adicionar linha"}</button>
        </fieldset>
        {Number(posicao) > 0 && Number(posicao) <= contas.length && <p role="status" className="mt-2 text-sm text-muted-foreground">A nova linha entra na posição {posicao} e as linhas seguintes descem uma posição.</p>}
      </form>
      {editando && <form aria-label="Editar linha da DRE" className="mt-4 rounded-md border border-border bg-muted p-4" onSubmit={(e) => { e.preventDefault(); void aplicar(() => editarContaDre(contas, editando.id, nomeEdicao, tipoEdicao), "Linha atualizada.").then((ok) => { if (ok) setEditando(null); }); }}>
        <fieldset disabled={bloqueado} className="grid items-end gap-3 lg:grid-cols-3">
          <label className="text-sm font-medium">Nome da linha
            <input autoFocus required maxLength={200} value={nomeEdicao} onChange={(e) => setNomeEdicao(e.target.value)} className={campo} />
          </label>
          <label className="text-sm font-medium">Tipo da linha
            <select value={tipoEdicao} onChange={(e) => setTipoEdicao(e.target.value === "S" ? "S" : "A")} className={campo}>
              <option value="A">Linha de valor (recebe De-Para)</option>
              <option value="S">Totalizadora (=)</option>
            </select>
          </label>
          <div className="flex gap-2">
            <button type="submit" className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground">Salvar edição</button>
            <button type="button" onClick={() => setEditando(null)} className="rounded-md border border-input px-4 py-2 text-sm">Cancelar edição</button>
          </div>
        </fieldset>
      </form>}
      {erro && <p role="alert" className="mt-3 text-sm text-destructive">{erro}</p>}
      {mensagem && <p role="status" className="mt-3 text-sm">{mensagem}</p>}
      <div className="mt-5 max-h-[32rem] overflow-auto rounded-md border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="px-3 py-2">Posição</th><th className="px-3 py-2">Linha da DRE</th><th className="px-3 py-2">Tipo</th><th className="px-3 py-2">Ações</th></tr></thead>
          <tbody>{contas.map((c, i) => (
            <tr key={c.id} className={`border-t border-border ${c.tipo === "S" ? "bg-primary/10 font-semibold" : ""}`}>
              <td className="px-3 py-2 font-mono text-xs">{i + 1}</td>
              <td className="px-3 py-2">{c.nome}</td>
              <td className="px-3 py-2 text-xs text-muted-foreground">{c.tipo === "S" ? "Totalizadora" : "Valor"}</td>
              <td className="px-3 py-2"><div className="flex gap-2">
                <button type="button" disabled={bloqueado || i === 0} aria-label={`Subir linha ${i + 1}`} onClick={() => void aplicar(() => moverContaDre(contas, c.id, "subir"), `"${c.nome}" subiu para a posição ${i}.`)} className="rounded border border-input px-2 py-1 text-xs disabled:opacity-30">↑</button>
                <button type="button" disabled={bloqueado || i === contas.length - 1} aria-label={`Descer linha ${i + 1}`} onClick={() => void aplicar(() => moverContaDre(contas, c.id, "descer"), `"${c.nome}" desceu para a posição ${i + 2}.`)} className="rounded border border-input px-2 py-1 text-xs disabled:opacity-30">↓</button>
                <button type="button" disabled={bloqueado} aria-label={`Editar linha ${i + 1}`} onClick={() => { setEditando(c); setNomeEdicao(c.nome); setTipoEdicao(c.tipo); }} className="rounded border border-input px-2 py-1 text-xs disabled:opacity-50">Editar</button>
                <button type="button" disabled={bloqueado || contas.length <= 1} aria-label={`Excluir linha ${i + 1}`} onClick={() => setExcluindo(c)} className="rounded border border-input px-2 py-1 text-xs text-destructive disabled:opacity-50">Excluir</button>
              </div></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <AlertDialog open={!!excluindo} onOpenChange={(a) => { if (!a && !salvando) setExcluindo(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Excluir linha da DRE?</AlertDialogTitle><AlertDialogDescription>
            {excluindo?.nome}.{excluindo && (usos[excluindo.id] ?? 0) > 0 ? ` ${usos[excluindo.id]} vínculo(s) do De-Para ficarão pendentes.` : ""}
          </AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel disabled={salvando}>Cancelar</AlertDialogCancel><AlertDialogAction disabled={salvando} onClick={(e) => { e.preventDefault(); if (excluindo) void aplicar(() => excluirContaDre(contas, excluindo.id), `Linha "${excluindo.nome}" excluída.`).then(() => setExcluindo(null)); }}>Confirmar exclusão</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!trocando} onOpenChange={(a) => { if (!a && !salvando) setTrocando(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Usar a {trocando ? MODELOS_DRE[trocando].titulo : ""}?</AlertDialogTitle><AlertDialogDescription>
            Seu modelo de DRE atual, com as edições, será substituído pelo modelo padrão escolhido. Os vínculos do De-Para da DRE precisarão ser refeitos.
          </AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel disabled={salvando}>Cancelar</AlertDialogCancel><AlertDialogAction disabled={salvando} onClick={(e) => { e.preventDefault(); if (trocando) void aplicar(() => MODELOS_DRE[trocando].contas, `Modelo ${MODELOS_DRE[trocando].titulo} aplicado.`, trocando).then(() => setTrocando(null)); }}>Usar este modelo</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
