// Chegada do link de "esqueci minha senha". O código só é usado quando a pessoa toca em Continuar.
import Link from "next/link";
import { abrirRedefinicao } from "@/actions/auth";
import { CodigoDoLink } from "@/components/app/codigo-do-link";
import { Enviar, Formulario } from "@/components/app/formulario";
import { TelaAcesso } from "@/components/app/tela-acesso";

export const metadata = { title: "Criar nova senha", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <TelaAcesso
      titulo="Criar nova senha"
      subtitulo="Toque em Continuar para escolher a senha nova. O link funciona uma vez só."
      rodape={
        <Link href="/esqueci-senha" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
          Pedir outro link
        </Link>
      }
    >
      <Formulario acao={abrirRedefinicao}>
        <CodigoDoLink />
        <Enviar className="w-full" enviando="Abrindo…">
          Continuar
        </Enviar>
      </Formulario>
    </TelaAcesso>
  );
}
