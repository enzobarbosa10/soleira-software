// Pedido do link de nova senha. A resposta é a mesma para conta que existe e que não existe.
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { esqueciSenha } from "@/actions/auth";
import { Enviar, Formulario } from "@/components/app/formulario";
import { Suporte } from "@/components/app/suporte";
import { TelaAcesso } from "@/components/app/tela-acesso";
import { Campo, Carregando } from "@/components/app/ui";
import { recuperacaoLigada } from "@/lib/acesso";

export const metadata = { title: "Esqueci minha senha", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <TelaAcesso
      titulo="Esqueci minha senha"
      rodape={
        <Link href="/login" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
          Voltar para Entrar
        </Link>
      }
    >
      <Suspense fallback={<Carregando />}>
        <Conteudo />
      </Suspense>
    </TelaAcesso>
  );
}

async function Conteudo() {
  await connection(); // a variável é lida a cada pedido, não no build
  if (!recuperacaoLigada()) return <Suporte frase="Por enquanto, quem administra cria uma senha nova para você." />;
  return (
    <>
      <Formulario acao={esqueciSenha} className="space-y-4">
        <Campo
          rotulo="Usuário ou e-mail de recuperação"
          name="identificador"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={254}
          required
        />
        <Enviar className="w-full" enviando="Enviando…">
          Enviar link
        </Enviar>
      </Formulario>
      <div className="mt-6 text-[15px]">
        <Suporte frase="Não cadastrou um e-mail de recuperação?" />
      </div>
    </>
  );
}
