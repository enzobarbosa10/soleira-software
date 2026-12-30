// Entrada do sistema, com link no topo da landing.
// As contas são criadas por quem administra (npm run acesso), então não há "criar conta".
import Link from "next/link";
import { Suspense } from "react";
import { entrar } from "@/actions/auth";
import { Enviar, Formulario } from "@/components/app/formulario";
import { Suporte } from "@/components/app/suporte";
import { TelaAcesso } from "@/components/app/tela-acesso";
import { Campo } from "@/components/app/ui";
import { destinoSeguro } from "@/lib/seguranca";

export const metadata = { title: "Entrar", robots: { index: false, follow: false } };

export default function Page({ searchParams }: PageProps<"/login">) {
  return (
    <TelaAcesso
      titulo="Entrar"
      subtitulo="Use o usuário e a senha que você recebeu."
      rodape={<Suporte frase="Precisa de ajuda para entrar?" />}
    >
      <Formulario acao={entrar} className="space-y-4">
        <Suspense>
          <Voltar searchParams={searchParams} />
        </Suspense>
        <Campo
          rotulo="Usuário"
          name="usuario"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={60}
          required
        />
        <Campo rotulo="Senha" name="senha" type="password" autoComplete="current-password" required />
        <Enviar className="w-full" enviando="Entrando…">
          Entrar
        </Enviar>
      </Formulario>
      <Link href="/esqueci-senha" className="mt-3 inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
        Esqueci minha senha
      </Link>
    </TelaAcesso>
  );
}

async function Voltar({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { voltar } = await searchParams;
  return typeof voltar === "string" ? <input type="hidden" name="voltar" value={destinoSeguro(voltar)} /> : null;
}
