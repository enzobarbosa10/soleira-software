import { novaSenha } from "@/actions/auth";
import { Enviar, Formulario } from "@/components/app/formulario";
import { Cabecalho, Campo, Cartao } from "@/components/app/ui";
import { sessao } from "@/lib/auth";

export const metadata = { title: "Nova senha" };

export default async function Page() {
  const { recuperada } = await sessao();
  return (
    <div className="max-w-lg">
      <Cabecalho titulo="Nova senha" voltar={{ href: "/app/seguranca", rotulo: "Segurança" }} />
      <Cartao>
        <Formulario acao={novaSenha} className="space-y-4" limparAoSalvar>
          {/* Quem veio do link de "esqueci minha senha" não sabe a senha antiga */}
          {!recuperada && <Campo rotulo="Senha atual" name="atual" type="password" autoComplete="current-password" required />}
          <Campo rotulo="Nova senha" name="senha" type="password" autoComplete="new-password" required minLength={8} dica="Pelo menos 8 caracteres." />
          <Campo rotulo="Repita a nova senha" name="confirmar" type="password" autoComplete="new-password" required />
          <Enviar>Trocar senha</Enviar>
        </Formulario>
      </Cartao>
    </div>
  );
}
