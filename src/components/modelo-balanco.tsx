import { useState, type FormEvent } from "react";
import { adicionarContaPadrao, editarContaPadrao, excluirContaPadrao, irmaVizinha, inserirContaNaPosicao, contasDeslocadas, codigoSeguinte, checarNiveis, nivelConta, NIVEIS_MODELO, type ContaPadrao } from "../lib/ecd";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "./ui/alert-dialog";
import { AcessoConta } from "./acesso-conta";
import { useConta } from "./conta-provider";

export function ModeloBalanco({ modelo, onAdd, onInsert, niveis, niveisEcd, onNiveis, onEdit, onDelete, onMove, usos, carregando, falha, tentarNovamente }: {
  modelo: ContaPadrao[]; onAdd: (conta: { superior: string; codigo: string; nome: string }) => Promise<unknown>;
  niveis: number; niveisEcd: number; onNiveis: (n: 3 | 4 | 5, removerExcedentes: boolean) => Promise<{ criadas: number }>;
  onInsert: (conta: { superior: string; codigo: string; nome: string }) => Promise<unknown>;
  onEdit: (conta: { codigo: string; nome: string; novoCodigo: string; superior: string }) => Promise<unknown>;
  onDelete: (codigo: string) => Promise<unknown>;
  onMove: (codigo: string, direcao: "subir" | "descer") => Promise<unknown>; usos: Record<string, number>;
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
  const [codigoEdicao, setCodigoEdicao] = useState("");
  const [superiorEdicao, setSuperiorEdicao] = useState("");
  const [excluindo, setExcluindo] = useState<ContaPadrao | null>(null);
  const bloqueado = !user || carregando || falha || salvando;
  const superiorAtivo = modelo.some((c) => c.codigo === superior) ? superior : "1";
  const ocupado = modelo.some((c) => c.codigo === codigo.trim()) && codigo.trim().startsWith(`${superiorAtivo}.`);
  const deslocadas = ocupado ? contasDeslocadas(modelo, codigo.trim()) : [];

  function iniciarEdicao(conta: ContaPadrao) {
    setEditando(conta);
    setNomeEdicao(conta.nome);
    setCodigoEdicao(conta.codigo);
    setSuperiorEdicao(conta.codigo.includes(".") ? conta.codigo.slice(0, conta.codigo.lastIndexOf(".")) : "");
    setExcluindo(null);
    setErro("");
    setMensagem("");
  }

  async function editar(event: FormEvent) {
    event.preventDefault();
    if (!editando) return;
    setSalvando(true);
    setErro(""); setMensagem("");
    try {
      checarNiveis(editarContaPadrao(modelo, editando.codigo, nomeEdicao, codigoEdicao, superiorEdicao), niveis);
      await onEdit({ codigo: editando.codigo, nome: nomeEdicao.trim(), novoCodigo: codigoEdicao.trim(), superior: superiorEdicao });
      setMensagem(editando.codigo === codigoEdicao.trim()
        ? `Conta ${editando.codigo} atualizada no seu modelo.`
        : `Conta ${editando.codigo} alterada para ${codigoEdicao.trim()}. A ramificação e os vínculos do De-Para foram atualizados.`);
      setEditando(null);
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Não foi possível editar a conta.");
    } finally { setSalvando(false); }
  }

  const [reduzindo, setReduzindo] = useState<3 | 4 | 5 | null>(null);
  const excedentes = reduzindo ? modelo.filter((c) => nivelConta(c.codigo) > reduzindo) : [];

  async function trocarNiveis(n: 3 | 4 | 5, confirmado = false) {
    setErro(""); setMensagem("");
    if (!confirmado && modelo.some((c) => nivelConta(c.codigo) > n)) { setReduzindo(n); return; }
    try {
      setSalvando(true);
      const r = await onNiveis(n, confirmado);
      setReduzindo(null);
      setMensagem(`Modelo configurado com ${n} níveis de hierarquia.${r.criadas > 0 ? ` ${r.criadas} conta(s) sugerida(s) foram criadas; edite ou exclua à vontade.` : ""}`);
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Não foi possível alterar os níveis.");
    } finally { setSalvando(false); }
  }

  async function mover(conta: ContaPadrao, direcao: "subir" | "descer") {
    const vizinha = irmaVizinha(modelo, conta.codigo, direcao);
    if (!vizinha) return;
    setSalvando(true);
    setErro(""); setMensagem("");
    try {
      await onMove(conta.codigo, direcao);
      setMensagem(`${conta.nome} passou de ${conta.codigo} para ${vizinha}; a conta ${vizinha} assumiu ${conta.codigo}. Filhas e vínculos do De-Para acompanharam.`);
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Não foi possível mover a conta.");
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
      if (ocupado) {
        checarNiveis(inserirContaNaPosicao(modelo, superiorAtivo, codigo, nome), niveis);
        await onInsert({ superior: superiorAtivo, codigo: codigo.trim(), nome: nome.trim() });
        setMensagem(`Conta ${codigo.trim()} — ${nome.trim()} inserida. ${deslocadas.length} conta(s) desceram uma posição, com filhas e vínculos do De-Para.`);
      } else {
        checarNiveis(adicionarContaPadrao(modelo, superiorAtivo, codigo, nome), niveis);
        await onAdd({ superior: superiorAtivo, codigo: codigo.trim(), nome: nome.trim() });
        setMensagem(`Conta ${codigo.trim()} — ${nome.trim()} salva no seu modelo.`);
      }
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
      <p className="mt-1 text-sm text-muted-foreground">Adicione, edite ou exclua contas no seu modelo individual, inclusive as contas do plano inicial. Altere nome, código e conta-mãe; as mudanças aparecem no De-Para e no balanço padronizado, sem afetar outros usuários.</p>
      <AcessoConta />
      <fieldset className="mt-4 rounded-md border border-border bg-muted p-3">
        <legend className="px-1 text-sm font-medium" id="niveis-titulo">Qual balanço você quer usar?</legend>
        <div role="radiogroup" aria-labelledby="niveis-titulo" className="grid gap-2 sm:grid-cols-3">
          {NIVEIS_MODELO.map((n) => <button key={n} type="button" role="radio" aria-checked={niveis === n} disabled={bloqueado} onClick={() => void trocarNiveis(n)}
            className={`rounded-md border p-3 text-left text-sm disabled:opacity-50 ${niveis === n ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background"}`}>
            <span className="block font-semibold">Balanço com {n} níveis</span>
            <span className="block text-xs opacity-80">{["1", "1.1", "1.1.1", "1.1.1.1", "1.1.1.1.1"].slice(0, n).join(" → ")}</span>
            <span className="block text-xs opacity-80">{n === 3 ? "Grupos, subgrupos e contas principais" : n === 4 ? "Detalha cada conta (ex.: Caixa, Bancos)" : "Detalhe analítico completo (ex.: Banco Conta Principal)"}</span>
          </button>)}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">O modelo escolhido já vem pronto no padrão contábil e pode ser editado. {niveisEcd > 0 && `A ECD carregada tem ${niveisEcd} níveis${niveisEcd !== niveis && niveisEcd >= 3 && niveisEcd <= 5 ? ` — considere o balanço com ${niveisEcd}` : ""}.`}</p>
      </fieldset>
      {carregando && <p role="status" className="mt-3 text-sm">Carregando seu modelo…</p>}
      {falha && <div role="alert" className="mt-3 text-sm text-destructive">Não foi possível carregar seu modelo. <button type="button" onClick={tentarNovamente} className="underline">Tentar novamente</button></div>}
      <form onSubmit={(e) => void incluir(e)}>
      <fieldset disabled={!user || carregando || falha || salvando} className="mt-4 grid items-end gap-3 disabled:opacity-50 md:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm font-medium">Conta-mãe
          <select value={superiorAtivo} onChange={(e) => setSuperior(e.target.value)} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2">
            {modelo.filter((c) => nivelConta(c.codigo) < niveis).map((c) => <option key={c.codigo} value={c.codigo}>{c.codigo} {c.nome}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">Código da nova conta
          <input value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder={`${superiorAtivo}.10`} required className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2" />
        </label>
        <label className="text-sm font-medium">Nome da nova conta
          <input value={nome} onChange={(e) => setNome(e.target.value)} required maxLength={200} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2" />
        </label>
        <button type="submit" className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">{salvando ? "Salvando conta…" : ocupado ? "Inserir e descer as seguintes" : "Adicionar conta"}</button>
      </fieldset>
      {ocupado && <p role="status" className="mt-2 text-sm text-muted-foreground">O código {codigo.trim()} já existe. A nova conta ocupará essa posição e {deslocadas.map((c) => `${c} → ${codigoSeguinte(c)}`).join(", ")} descerão, levando as filhas e os vínculos do De-Para.</p>}
      </form>
      {editando && <form onSubmit={(e) => void editar(e)} className="mt-4 rounded-md border border-border bg-muted p-4" aria-label="Editar conta">
        <p className="text-sm font-medium">Editar conta {editando.codigo} — {editando.nome}</p>
        <p className="mt-1 text-xs text-muted-foreground">Ao mudar o código ou a conta-mãe, todas as contas filhas e seus vínculos do De-Para acompanham a alteração. Os grupos principais mantêm seus códigos.</p>
        <fieldset disabled={bloqueado} className="mt-3 grid items-end gap-3 disabled:opacity-50 lg:grid-cols-3">
          <label className="text-sm font-medium">Nome da conta
            <input autoFocus required maxLength={200} value={nomeEdicao} onChange={(e) => setNomeEdicao(e.target.value)} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2" />
          </label>
          <label className="text-sm font-medium">Código da conta
            <input required disabled={bloqueado || editando.codigo === "1" || editando.codigo === "2"} value={codigoEdicao} onChange={(e) => setCodigoEdicao(e.target.value)} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 disabled:opacity-60" />
          </label>
          <label className="text-sm font-medium">Conta-mãe
            <select required={editando.codigo !== "1" && editando.codigo !== "2"} disabled={bloqueado || editando.codigo === "1" || editando.codigo === "2"} value={superiorEdicao} onChange={(e) => setSuperiorEdicao(e.target.value)} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 disabled:opacity-60">
              {(editando.codigo === "1" || editando.codigo === "2") && <option value="">Grupo principal</option>}
              {modelo.filter((c) => c.grupo === editando.grupo && c.codigo !== editando.codigo && !c.codigo.startsWith(`${editando.codigo}.`)).map((c) => <option key={c.codigo} value={c.codigo}>{c.codigo} {c.nome}</option>)}
            </select>
          </label>
        </fieldset>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="submit" disabled={bloqueado} className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50">{salvando ? "Salvando…" : "Salvar edição"}</button>
          <button type="button" disabled={salvando} onClick={() => setEditando(null)} className="rounded-md border border-input px-4 py-2 text-sm">Cancelar edição</button>
        </div>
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
                {partes.length > 1 && <>
                  <button type="button" disabled={bloqueado || !irmaVizinha(modelo, c.codigo, "subir")} aria-label={`Subir conta ${c.codigo}`} title="Subir (troca o código com a conta acima)" onClick={() => void mover(c, "subir")} className="rounded border border-input px-2 py-1 text-xs disabled:opacity-30">↑</button>
                  <button type="button" disabled={bloqueado || !irmaVizinha(modelo, c.codigo, "descer")} aria-label={`Descer conta ${c.codigo}`} title="Descer (troca o código com a conta abaixo)" onClick={() => void mover(c, "descer")} className="rounded border border-input px-2 py-1 text-xs disabled:opacity-30">↓</button>
                </>}
                <button type="button" disabled={bloqueado} aria-label={`Editar conta ${c.codigo}`} onClick={() => iniciarEdicao(c)} className="rounded border border-input px-2 py-1 text-xs disabled:opacity-50">Editar</button>
                <button type="button" disabled={bloqueado || !!motivo} aria-label={`Excluir conta ${c.codigo}`} onClick={() => { setExcluindo(c); setEditando(null); }} className="rounded border border-input px-2 py-1 text-xs text-destructive disabled:opacity-50">Excluir</button>
              </div>{motivo && <p className="mt-1 text-xs font-normal text-muted-foreground">{motivo}</p>}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{modelo.length} contas no modelo. Os grupos principais Ativo e Passivo/Patrimônio Líquido são mantidos.</p>
      <AlertDialog open={!!reduzindo} onOpenChange={(aberto) => { if (!aberto && !salvando) setReduzindo(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Usar o balanço com {reduzindo} níveis?</AlertDialogTitle><AlertDialogDescription>
            {excedentes.length} conta(s) abaixo do {reduzindo}º nível serão removidas do seu modelo, e os vínculos do De-Para com elas precisarão de novo destino. Os saldos da ECD não mudam.
          </AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel disabled={salvando}>Cancelar</AlertDialogCancel><AlertDialogAction disabled={salvando} onClick={(e) => { e.preventDefault(); if (reduzindo) void trocarNiveis(reduzindo, true); }}>Remover e trocar</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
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
