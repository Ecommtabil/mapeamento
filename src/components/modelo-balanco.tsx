import { useState, type FormEvent } from "react";
import { adicionarContaPadrao, type ContaPadrao } from "../lib/ecd";
import { AcessoConta } from "./acesso-conta";
import { useConta } from "./conta-provider";

export function ModeloBalanco({ modelo, onAdd, carregando, falha, tentarNovamente }: {
  modelo: ContaPadrao[]; onAdd: (conta: { superior: string; codigo: string; nome: string }) => Promise<unknown>;
  carregando: boolean; falha: boolean; tentarNovamente: () => void;
}) {
  const { user } = useConta();
  const [superior, setSuperior] = useState("1.1");
  const [codigo, setCodigo] = useState("");
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [salvando, setSalvando] = useState(false);

  async function incluir(event: FormEvent) {
    event.preventDefault();
    setSalvando(true);
    try {
      adicionarContaPadrao(modelo, superior, codigo, nome);
      await onAdd({ superior, codigo: codigo.trim(), nome: nome.trim() });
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
      <p className="mt-1 text-sm text-muted-foreground">Acrescente contas ao plano padrão escolhendo sua conta-mãe. As novas contas ficam disponíveis no De-Para e compõem os saldos dos grupos superiores.</p>
      <AcessoConta />
      {carregando && <p role="status" className="mt-3 text-sm">Carregando seu modelo…</p>}
      {falha && <div role="alert" className="mt-3 text-sm text-destructive">Não foi possível carregar seu modelo. <button type="button" onClick={tentarNovamente} className="underline">Tentar novamente</button></div>}
      <form onSubmit={(e) => void incluir(e)}>
      <fieldset disabled={!user || carregando || falha || salvando} className="mt-4 grid items-end gap-3 disabled:opacity-50 md:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm font-medium">Conta-mãe
          <select value={superior} onChange={(e) => setSuperior(e.target.value)} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2">
            {modelo.map((c) => <option key={c.codigo} value={c.codigo}>{c.codigo} {c.nome}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">Código da nova conta
          <input value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder={`${superior}.10`} required className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2" />
        </label>
        <label className="text-sm font-medium">Nome da nova conta
          <input value={nome} onChange={(e) => setNome(e.target.value)} required maxLength={200} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2" />
        </label>
        <button type="submit" className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">{salvando ? "Salvando conta…" : "Adicionar conta"}</button>
      </fieldset>
      </form>
      {erro && <p role="alert" className="mt-3 text-sm text-destructive">{erro}</p>}
      {mensagem && <p role="status" className="mt-3 text-sm text-foreground">{mensagem}</p>}
      <div className="mt-5 max-h-80 overflow-auto rounded-md border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="px-3 py-2">Código</th><th className="px-3 py-2">Conta do modelo</th><th className="px-3 py-2">Conta-mãe</th></tr></thead>
          <tbody>{modelo.map((c) => {
            const partes = c.codigo.split(".");
            const mae = partes.slice(0, -1).join(".");
            return <tr key={c.codigo} className={`border-t border-border ${partes.length === 1 ? "bg-primary/10 font-semibold" : ""}`}>
              <td className="px-3 py-2 font-mono text-xs">{c.codigo}</td>
              <td className="px-3 py-2" style={{ paddingLeft: `${partes.length * 14}px` }}>{c.nome}</td>
              <td className="px-3 py-2 text-xs text-muted-foreground">{mae || "Grupo principal"}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{modelo.length} contas no modelo. Os grupos principais Ativo e Passivo/Patrimônio Líquido são mantidos.</p>
    </section>
  );
}