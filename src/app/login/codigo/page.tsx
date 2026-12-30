// Segunda etapa do login, para contas com verificação em duas etapas
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { conferirCodigo, sair, usarCodigoRecuperacao } from "@/actions/auth";
import { Enviar, Formulario } from "@/components/app/formulario";
import { Suporte } from "@/components/app/suporte";
import { TelaAcesso } from "@/components/app/tela-acesso";
import { Campo, Carregando, botao } from "@/components/app/ui";
import { faltaCodigo } from "@/lib/acesso";
import { destinoSeguro } from "@/lib/seguranca";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Código de verificação", robots: { index: false, follow: false } };

export default function Page({ searchParams }: PageProps<"/login/codigo">) {
  return (
    <TelaAcesso
      titulo="Código de verificação"
      subtitulo="Abra o aplicativo autenticador e digite os 6 números da Soleira."
      rodape={
        <form action={sair}>
          <button type="submit" className={`${botao.discreto} -ml-3`}>
            Entrar com outra conta
          </button>
        </form>
      }
    >
      <Suspense fallback={<Carregando />}>
        <Codigo searchParams={searchParams} />
      </Suspense>
    </TelaAcesso>
  );
}

async function Codigo({ searchParams }: { searchParams: PageProps<"/login/codigo">["searchParams"] }) {
  await connection();
  const destino = destinoSeguro((await searchParams).voltar);
  // Sem sessão, /app manda para o login
  if (!(await faltaCodigo(await createClient()))) redirect(destino);
  return (
    <>
      <Formulario acao={conferirCodigo} className="space-y-4">
        <input type="hidden" name="voltar" value={destino} />
        <Campo rotulo="Código" name="codigo" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required />
        <Enviar className="w-full" enviando="Conferindo…">
          Entrar
        </Enviar>
      </Formulario>
      <details className="mt-6">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4">
          Estou sem o aplicativo
        </summary>
        <p className="mb-4 mt-1 text-[15px] text-ink-soft">
          Use um dos códigos de recuperação que você guardou. As duas etapas são desligadas, e você liga de novo em Ajustes.
        </p>
        <Formulario acao={usarCodigoRecuperacao} className="space-y-4">
          <Campo rotulo="Código de recuperação" name="codigo" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={20} required />
          <Enviar variante="secundario" className="w-full" enviando="Conferindo…">
            Usar código de recuperação
          </Enviar>
        </Formulario>
        <div className="mt-4 text-[15px]">
          <Suporte frase="Perdeu os códigos também?" />
        </div>
      </details>
    </>
  );
}
