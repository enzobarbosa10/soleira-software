// Encerrar a conta. Registra o pedido e não apaga nada: a regra de guarda do prontuário depende de
// confirmação jurídica (veja LEGAL.prazoGuarda em src/content/legal.ts).
import Link from "next/link";
import { desistirEncerramento, pedirEncerramento } from "@/actions/seguranca";
import { Enviar, Formulario } from "@/components/app/formulario";
import { Cabecalho, Campo, Cartao, botao } from "@/components/app/ui";
import { perfil, sessao } from "@/lib/auth";
import { diaCurto, noFuso } from "@/lib/datas";

export const metadata = { title: "Encerrar conta" };

const opcao = "flex cursor-pointer items-start gap-3 rounded-controle border-2 border-linha px-3 py-3 has-checked:border-ink";

export default async function Page() {
  const { supabase } = await sessao();
  const eu = await perfil();
  const { data: pedido, error } = await supabase.from("encerramentos").select("pedido_em").is("cancelado_em", null).maybeSingle();
  if (error) throw new Error("Não foi possível carregar o pedido de encerramento.");

  return (
    <div className="max-w-2xl">
      <Cabecalho titulo="Encerrar conta" voltar={{ href: "/app/ajustes", rotulo: "Ajustes" }} />
      {pedido ? (
        <Cartao titulo="Pedido registrado">
          <p>
            Você pediu o encerramento em {diaCurto(noFuso(pedido.pedido_em, eu.fuso).data)}. Quem administra a Soleira vai tratar
            do pedido com você.
          </p>
          <p className="mb-4 mt-2 text-ink-soft">Até lá, a conta funciona normalmente e nada foi apagado.</p>
          <Formulario acao={desistirEncerramento}>
            <Enviar variante="secundario" enviando="Cancelando…">
              Desistir do encerramento
            </Enviar>
          </Formulario>
        </Cartao>
      ) : (
        <div className="space-y-4">
          <Cartao titulo="1. Baixe seus dados">
            <p className="mb-4 text-ink-soft">
              O prontuário precisa ser guardado pelo prazo legal, e essa guarda é sua, mesmo fora da Soleira. Baixe tudo e abra os
              arquivos para conferir.
            </p>
            <Link href="/app/dados" className={botao.secundario}>
              Seus dados
            </Link>
          </Cartao>
          <Cartao titulo="2. Peça o encerramento">
            <p className="mb-4 text-ink-soft">
              O pedido fica registrado e nada é apagado na hora. Quem administra fala com você antes de qualquer exclusão.
            </p>
            <Formulario acao={pedirEncerramento} className="space-y-4">
              <label className={opcao}>
                <input type="checkbox" name="exportei" value="1" className="mt-0.5 size-5 shrink-0 accent-ink" />
                Baixei meus dados e conferi os arquivos.
              </label>
              <label className={opcao}>
                <input type="checkbox" name="guarda" value="1" className="mt-0.5 size-5 shrink-0 accent-ink" />
                Sei que continuo responsável por guardar os prontuários pelo prazo legal.
              </label>
              <Campo rotulo="Digite ENCERRAR" name="palavra" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={20} required />
              <Campo rotulo="Senha atual" name="atual" type="password" autoComplete="current-password" required />
              <Enviar variante="perigo" enviando="Registrando…">
                Pedir encerramento
              </Enviar>
            </Formulario>
          </Cartao>
        </div>
      )}
    </div>
  );
}
