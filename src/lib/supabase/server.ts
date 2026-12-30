import "server-only";
// Cliente do Supabase para o servidor, com a sessão da profissional (cookies).
// Usa só a chave pública: o que cada conta pode ver é decidido pelo RLS no banco.
import { createServerClient } from "@supabase/ssr";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Database } from "@/lib/database.types";
import { OPCOES_COOKIE } from "@/lib/supabase/sessao";

export function supabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Faltam NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY no .env.local.");
  return { url, key };
}

export async function createClient() {
  const { url, key } = supabaseConfig();
  const cookieStore = await cookies();
  const cliente = createServerClient<Database>(url, key, {
    cookieOptions: OPCOES_COOKIE,
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Chamado de um Server Component: o proxy já renova a sessão, então pode ignorar.
        }
      },
    },
  });
  // Ler do cookie se a conta tem duas etapas gera um aviso do Supabase a cada página. Aqui o dado só escolhe a
  // tela: quem nega o acesso é o banco, pela regra "duas etapas".
  (cliente.auth as unknown as { suppressGetSessionWarning: boolean }).suppressGetSessionWarning = true;
  return cliente;
}

// Cliente sem sessão, para o link público de agendamento (só chama as funções públicas do banco)
export function createPublicClient() {
  const { url, key } = supabaseConfig();
  return createPlainClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
