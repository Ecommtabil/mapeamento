import { useState, type FormEvent } from "react";
import { adicionarContaPadrao, editarContaPadrao, excluirContaPadrao, type ContaPadrao } from "../lib/ecd";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "./ui/alert-dialog";
import { AcessoConta } from "./acesso-conta";
import { useConta } from "./conta-provider";

export function ModeloBalanco({ modelo, onAdd, onEdit, onDelete, usos, carregando, falha, tentarNovamente }: {
  modelo: ContaPadrao[]; onAdd: (conta: { superior: string; codigo: string; nome: string }) => Promise<unknown>;
  onEdit: (conta: { codigo: string; nome: string }) => Promise<unknown>;
  onDelete: (codigo: string) => Promise<unknown>; usos: Record<string, number>;
  carregando: boolean; falha: boolean; tentarNovamente: () => void;
}) {
  const { user } = useConta();
  const [superior, setSuperior] = useState("1.1");
  const [codigo, setCodigo] = useState("");
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [editando, setEditando] = useState<ContaPadrao | null>(null);
  const [nomeEdicao, setNomeEdicao] = useState("");
  const [excluindo, setExcluindo] = useState<ContaPadrao | null>(null);
  const bloqueado = !user || carregando || falha || salvando;
  const superiorAtivo = modelo.some((c) => c.codigo === superior) ? superior : "1";

  async function editar(event: FormEvent) {
    event.preventDefault();
    if (!editando) return;
    setSalvando(true);
    setErro(""); setMensagem("");
    try {
      editarContaPadrao(modelo, editando.codigo, nomeEdicao);
      await onEdit({ codigo: editando.codigo, nome: nomeEdicao.trim() });
      setMensagem(`Conta ${editando.codigo} atualizada no seu modelo.`);
      setEditando(null);
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Não foi possível editar a conta.");
    } finally { setSalvando(false); }
  }

  async function excluir() {
    if (!excluindo) return;
    setSalvando(true);
    setErro(""); setMensagem("");
    try {
      excluirContaPadrao(modelo, excluindo.codigo);
      await onDelete(excluindo.codigo);
      if (superior === excluindo.codigo) setSuperior("1.1");
      setMensagem(`Conta ${excluindo.codigo} excluída do seu modelo. Os vínculos com ela foram removidos; revise o De-Para.`);
      setExcluindo(null);
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Não foi possível excluir a conta.");
      setExcluindo(null);
    } finally { setSalvando(false); }
  }

  async function incluir(event: FormEvent) {
    event.preventDefault();
    setSalvando(true);
    try {
      adicionarContaPadrao(modelo, superiorAtivo, codigo, nome);
      await onAdd({ superior: superiorAtivo, codigo: codigo.trim(), nome: nome.trim() });
      setMensagem(`Conta ${codigo.trim()} — ${nome.trim()} salva no seu modelo.`);
      setCodigo("");
      setNome("");
      setErro("");
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Não foi possível adicionar a conta.");
      setMensagem("");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <section aria-labelledby="modelo-titulo" className="mb-6 rounded-lg border border-border bg-card p-5">
      <h2 id="modelo-titulo" className="text-lg font-semibold">Modelo de balanço</h2>
      <p className="mt-1 text-sm text-muted-foreground">Adicione, renomeie ou exclua contas no seu modelo individual, inclusive as contas do plano inicial. As alterações aparecem no De-Para e no balanço padronizado, sem afetar outros usuários.</p>
      <AcessoConta />
      {carregando && <p role="status" className="mt-3 text-sm">Carregando seu modelo…</p>}
      {falha && <div role="alert" className="mt-3 text-sm text-destructive">Não foi possível carregar seu modelo. <button type="button" onClick={tentarNovamente} className="underline">Tentar novamente</button></div>}
      <form onSubmit={(e) => void incluir(e)}>
      <fieldset disabled={!user || carregando || falha || salvando} className="mt-4 grid items-end gap-3 disabled:opacity-50 md:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm font-medium">Conta-mãe
          <select value={superiorAtivo} onChange={(e) => setSuperior(e.target.value)} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2">
            {modelo.map((c) => <option key={c.codigo} value={c.codigo}>{c.codigo} {c.nome}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">Código da nova conta
          <input value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder={`${superiorAtivo}.10`} required className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2" />
        </label>
        <label className="text-sm font-medium">Nome da nova conta
          <input value={nome} onChange={(e) => setNome(e.target.value)} required maxLength={200} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2" />
        </label>
        <button type="submit" className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">{salvando ? "Salvando conta…" : "Adicionar conta"}</button>
      </fieldset>
      </form>
      {editando && <form onSubmit={(e) => void editar(e)} className="mt-4 rounded-md border border-border bg-muted p-4" aria-label="Editar conta">
        <p className="text-sm font-medium">Editar conta {editando.codigo}</p>
        <p className="mt-1 text-xs text-muted-foreground">O código e a conta-mãe são mantidos para preservar a hierarquia e os vínculos do De-Para.</p>
        <fieldset disabled={bloqueado} className="mt-3 flex flex-wrap items-end gap-3">
          <label className="grow text-sm font-medium">Nome da conta<input autoFocus required maxLength={200} value={nomeEdicao} onChange={(e) => setNomeEdicao(e.target.value)} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2" /></label>
          <button type="submit" className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground">{salvando ? "Salvando…" : "Salvar edição"}</button>
          <button type="button" onClick={() => setEditando(null)} className="rounded-md border border-input px-4 py-2 text-sm">Cancelar edição</button>
        </fieldset>
      </form>}
      {erro && <p role="alert" className="mt-3 text-sm text-destructive">{erro}</p>}
      {mensagem && <p role="status" className="mt-3 text-sm text-foreground">{mensagem}</p>}
      <div className="mt-5 max-h-80 overflow-auto rounded-md border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="px-3 py-2">Código</th><th className="px-3 py-2">Conta do modelo</th><th className="px-3 py-2">Conta-mãe</th><th className="px-3 py-2">Ações</th></tr></thead>
          <tbody>{modelo.map((c) => {
            const partes = c.codigo.split(".");
            const mae = partes.slice(0, -1).join(".");
            const motivo = partes.length === 1 ? "Grupo principal protegido" : modelo.some((filha) => filha.codigo.startsWith(`${c.codigo}.`)) ? "Exclua primeiro as contas filhas" : "";
            return <tr key={c.codigo} className={`border-t border-border ${partes.length === 1 ? "bg-primary/10 font-semibold" : ""}`}>
              <td className="px-3 py-2 font-mono text-xs">{c.codigo}</td>
              <td className="px-3 py-2" style={{ paddingLeft: `${partes.length * 14}px` }}>{c.nome}</td>
              <td className="px-3 py-2 text-xs text-muted-foreground">{mae || "Grupo principal"}</td>
              <td className="px-3 py-2"><div className="flex gap-2">
                <button type="button" disabled={bloqueado} aria-label={`Editar conta ${c.codigo}`} onClick={() => { setEditando(c); setNomeEdicao(c.nome); setErro(""); setMensagem(""); }} className="rounded border border-input px-2 py-1 text-xs disabled:opacity-50">Editar</button>
                <button type="button" disabled={bloqueado || !!motivo} aria-label={`Excluir conta ${c.codigo}`} onClick={() => { setExcluindo(c); setEditando(null); }} className="rounded border border-input px-2 py-1 text-xs text-destructive disabled:opacity-50">Excluir</button>
              </div>{motivo && <p className="mt-1 text-xs font-normal text-muted-foreground">{motivo}</p>}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{modelo.length} contas no modelo. Os grupos principais Ativo e Passivo/Patrimônio Líquido são mantidos.</p>
      <AlertDialog open={!!excluindo} onOpenChange={(aberto) => { if (!aberto && !salvando) setExcluindo(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Excluir conta do seu modelo?</AlertDialogTitle><AlertDialogDescription>
            {excluindo?.codigo} — {excluindo?.nome}. A exclusão afeta apenas o seu modelo.
            {excluindo && (usos[excluindo.codigo] ?? 0) > 0 ? ` ${usos[excluindo.codigo]} vínculo(s) do De-Para serão removidos e precisarão de um novo destino. Os saldos da ECD não serão alterados.` : " A conta deixará de aparecer nas opções do De-Para e no balanço padronizado."}
          </AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel disabled={salvando}>Cancelar</AlertDialogCancel><AlertDialogAction disabled={salvando} onClick={(e) => { e.preventDefault(); void excluir(); }}>Confirmar exclusão</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}