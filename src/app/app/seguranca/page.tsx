// Segurança da conta: senha, e-mail de recuperação e verificação em duas etapas.
import Link from "next/link";
import { deixarParaDepois, desligarDuasEtapas, salvarEmailRecuperacao } from "@/actions/seguranca";
import { DuasEtapas } from "@/components/app/duas-etapas";
import { Enviar, Formulario } from "@/components/app/formulario";
import { Suporte } from "@/components/app/suporte";
import { Cabecalho, Campo, Cartao, botao } from "@/components/app/ui";
import { recuperacaoLigada } from "@/lib/acesso";
import { sessao } from "@/lib/auth";
import { agoraMs } from "@/lib/datas";

export const metadata = { title: "Segurança" };

export default async function Page({ searchParams }: PageProps<"/app/seguranca">) {
  const { supabase } = await sessao();
  const { depois, reativar } = await searchParams;
  const [{ data: rec, error }, { data: conta, error: erroConta }, { data: restantes }] = await Promise.all([
    supabase.from("recuperacao").select("email, novo_email, token_expira").maybeSingle(),
    supabase.auth.getUser(),
    supabase.rpc("codigos_2fa_restantes"),
  ]);
  if (error || erroConta) throw new Error("Não foi possível carregar a segurança da conta.");
  const ligada = Boolean(conta.user.factors?.some((f) => f.status === "verified"));
  const esperando = rec?.novo_email && Date.parse(rec.token_expira ?? "") > agoraMs() ? rec.novo_email : null;

  return (
    <div className="max-w-2xl">
      <Cabecalho titulo="Segurança" voltar={{ href: "/app/ajustes", rotulo: "Ajustes" }} />
      <div className="space-y-4">
        {depois && !rec?.email && (
          <div className="rounded-[14px] bg-gratis p-4 sm:p-5">
            <p className="font-display text-xl font-bold">Cadastre um e-mail de recuperação</p>
            <p className="mt-1">Se esquecer a senha, é por ele que chega o link para criar outra. Leva um minuto.</p>
            <form action={deixarParaDepois} className="mt-3">
              <button type="submit" className={botao.secundario}>
                Agora não
              </button>
            </form>
          </div>
        )}
        {reativar && !ligada && (
          <p className="rounded-[14px] bg-gratis p-4 font-semibold sm:p-5">
            Você entrou com um código de recuperação, e as duas etapas foram desligadas. Ligue de novo com o aplicativo no celular
            que vai usar.
          </p>
        )}

        <Cartao titulo="E-mail de recuperação" id="email">
          {rec?.email && (
            <p className="mb-3">
              Confirmado: <strong className="break-all">{rec.email}</strong>
            </p>
          )}
          {esperando && (
            <p className="mb-3">
              Esperando você abrir o link enviado para <strong className="break-all">{esperando}</strong>.
            </p>
          )}
          {recuperacaoLigada() ? (
            <>
              <p className="mb-4 text-[15px] text-ink-soft">
                Recebe o link para criar uma nova senha. Você continua entrando com o seu usuário.
              </p>
              <Formulario acao={salvarEmailRecuperacao} className="space-y-4">
                <Campo rotulo={rec?.email ? "Novo e-mail" : "Seu e-mail"} name="email" type="email" inputMode="email" autoComplete="email" maxLength={254} required />
                <Campo rotulo="Senha atual" name="atual" type="password" autoComplete="current-password" required />
                <Enviar enviando="Enviando…">Enviar link de confirmação</Enviar>
              </Formulario>
            </>
          ) : (
            <Suporte frase="A recuperação por e-mail ainda não está ligada. Se esquecer a senha, quem administra cria outra para você." />
          )}
        </Cartao>

        <Cartao titulo="Senha">
          <Link href="/app/nova-senha" className={botao.secundario}>
            Trocar senha
          </Link>
        </Cartao>

        <Cartao titulo="Verificação em duas etapas" id="duas-etapas" acao={<span className="font-bold">{ligada ? "Ligada" : "Desligada"}</span>}>
          <p className="mb-4 text-[15px] text-ink-soft">
            Além da senha, pede um código que só aparece no seu celular. Protege os prontuários mesmo se alguém descobrir sua
            senha.
          </p>
          <DuasEtapas ligada={ligada} restantes={restantes ?? null} />
          {ligada && (
            <details className="mt-4 border-t border-linha pt-2">
              <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4">
                Desligar duas etapas
              </summary>
              <Formulario acao={desligarDuasEtapas} className="mt-2 space-y-4">
                <Campo rotulo="Senha atual" name="atual" type="password" autoComplete="current-password" required />
                <Enviar variante="perigo" enviando="Desligando…">
                  Desligar
                </Enviar>
              </Formulario>
            </details>
          )}
        </Cartao>
      </div>
    </div>
  );
}
