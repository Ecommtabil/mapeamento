import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

const ContaContext = createContext<{ user: User | null; carregando: boolean; recuperando: boolean; finalizarRecuperacao: () => void }>({ user: null, carregando: true, recuperando: false, finalizarRecuperacao: () => {} });

export function ContaProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [recuperando, setRecuperando] = useState(false);
  const queryClient = useQueryClient();
  const router = useRouter();
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "INITIAL_SESSION") { setUser(session?.user ?? null); setCarregando(false); return; }
      if (event === "PASSWORD_RECOVERY") { setUser(session?.user ?? null); setRecuperando(true); setCarregando(false); return; }
      if (!["SIGNED_IN", "SIGNED_OUT", "USER_UPDATED"].includes(event)) return;
      setUser(session?.user ?? null);
      setCarregando(false);
      if (event === "SIGNED_OUT") setRecuperando(false);
      void router.invalidate();
      if (event !== "SIGNED_OUT") void queryClient.invalidateQueries();
    });
    return () => subscription.unsubscribe();
  }, [queryClient, router]);
  return <ContaContext.Provider value={{ user, carregando, recuperando, finalizarRecuperacao: () => setRecuperando(false) }}>{children}</ContaContext.Provider>;
}

export function useConta() { return useContext(ContaContext); }