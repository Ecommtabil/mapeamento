import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { useConta } from "./conta-provider";

const botao = "flex w-full items-center justify-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50";

export function AcessoConta() {
  const { user, carregando, recuperando, finalizarRecuperacao } = useConta();
  const queryClient = useQueryClient();
  const [modo, setModo] = useState<"entrar" | "criar" | "recuperar">("entrar");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const [mensagem, setMensagem] = useState("");

  async function social(provider: "google" | "lovable") {
    setOcupado(true); setErro("");
    try {
      const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin });
      if (result.error) setErro("Não foi possível entrar. Tente novamente.");
    } catch { setErro("Não foi possível entrar. Tente novamente."); }
    finally { setOcupado(false); }
  }

  async function enviar(event: FormEvent) {
    event.preventDefault(); setOcupado(true); setErro(""); setMensagem("");
    try {
      if (recuperando) {
        const { error } = await supabase.auth.updateUser({ password: senha });
        if (error) throw error;
        finalizarRecuperacao(); setSenha(""); setMensagem("Senha atualizada.");
      } else if (modo === "recuperar") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
        if (error) throw error;
        setMensagem("Se houver uma conta com este e-mail, você receberá um link para redefinir a senha.");
      } else if (modo === "criar") {
        const { error } = await supabase.auth.signUp({ email, password: senha, options: { emailRedirectTo: window.location.origin } });
        if (error) throw error;
        setMensagem("Confira seu e-mail e confirme o cadastro antes de entrar.");
        setSenha("");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
        if (error) throw error;
        setSenha("");
      }
    } catch { setErro(modo === "entrar" && !recuperando ? "Não foi possível entrar. Confira e-mail, senha e a confirmação do cadastro." : "Não foi possível concluir. Verifique os dados e tente novamente."); }
    finally { setOcupado(false); }
  }

  async function sair() {
    setOcupado(true); setErro("");
    try {
      await queryClient.cancelQueries(); queryClient.clear();
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    } catch { setErro("Não foi possível sair. Tente novamente."); }
    finally { setOcupado(false); }
  }

  if (carregando) return <p role="status" className="text-sm text-muted-foreground">Verificando sua conta…</p>;
  if (user && !recuperando) return <div className="flex flex-wrap items-center gap-3 text-sm">
    <span>Modelo individual de {user.email ?? "sua conta"}</span>
    <button type="button" onClick={() => void sair()} disabled={ocupado} className="rounded-md border border-input px-3 py-2 hover:bg-accent">Sair da conta</button>
    {erro && <p role="alert" className="text-destructive">{erro}</p>}
  </div>;
  return <section aria-label="Acesso ao seu modelo" className="my-4 max-w-xl rounded-lg border border-border bg-muted/40 p-4">
    <h3 className="font-semibold">{recuperando ? "Definir nova senha" : "Entre para salvar seu modelo"}</h3>
    <p className="mt-1 text-sm text-muted-foreground">Cada usuário tem suas próprias contas. Seu modelo fica salvo no sistema e disponível quando você entrar novamente.</p>
    {!recuperando && <div className="mt-3 grid gap-2 sm:grid-cols-2">
      <button type="button" onClick={() => void social("google")} disabled={ocupado} className={`${botao} border-[#747775] bg-[#FFFFFF] text-[#1F1F1F]`}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
        Continuar com Google
      </button>
      <button type="button" onClick={() => void social("lovable")} disabled={ocupado} className={botao}><LovableMark className="h-[18px] w-[18px]" />Continuar com Lovable</button>
    </div>}
    <form onSubmit={(e) => void enviar(e)} className="mt-3 space-y-3">
      {!recuperando && <label className="block text-sm">E-mail<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2" /></label>}
      {(recuperando || modo !== "recuperar") && <label className="block text-sm">{recuperando ? "Nova senha" : "Senha"}<input type="password" autoComplete={modo === "criar" || recuperando ? "new-password" : "current-password"} value={senha} onChange={(e) => setSenha(e.target.value)} minLength={modo === "criar" || recuperando ? 8 : undefined} required className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2" /></label>}
      <button type="submit" disabled={ocupado} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">{ocupado ? "Aguarde…" : recuperando ? "Salvar nova senha" : modo === "criar" ? "Criar conta" : modo === "recuperar" ? "Enviar link de recuperação" : "Entrar com e-mail"}</button>
    </form>
    {!recuperando && <div className="mt-3 flex flex-wrap gap-3 text-sm">
      <button type="button" onClick={() => { setModo(modo === "criar" ? "entrar" : "criar"); setErro(""); setMensagem(""); }}>{modo === "criar" ? "Já tenho conta" : "Criar uma conta"}</button>
      <button type="button" onClick={() => { setModo(modo === "recuperar" ? "entrar" : "recuperar"); setErro(""); setMensagem(""); }}>{modo === "recuperar" ? "Voltar para entrar" : "Esqueci minha senha"}</button>
    </div>}
    {erro && <p role="alert" className="mt-3 text-sm text-destructive">{erro}</p>}
    {mensagem && <p role="status" className="mt-3 text-sm">{mensagem}</p>}
  </section>;
}