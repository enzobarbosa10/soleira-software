"use client";

// Formulário que envia para uma ação do servidor sem apagar o que foi digitado quando dá erro.
// Mostra a mensagem de erro ou de sucesso e leva o foco até ela.
import { createContext, startTransition, use, useActionState, useEffect, useRef, useState } from "react";
import { unstable_rethrow } from "next/navigation";
import { ERRO_GERAL, falha, type Estado } from "@/lib/estado";
import { botao } from "@/components/app/ui";

const Pendente = createContext(false);

type Props = {
  acao: (anterior: Estado, dados: FormData) => Promise<Estado>;
  children: React.ReactNode;
  className?: string;
  // Limpa os campos depois de salvar (ex.: novo registro do prontuário)
  limparAoSalvar?: boolean;
  "aria-label"?: string;
};

export function Formulario({ acao, children, className, limparAoSalvar, ...resto }: Props) {
  const [estado, despachar, pendente] = useActionState(async (anterior: Estado, dados: FormData) => {
    try {
      return await acao(anterior, dados);
    } catch (e) {
      unstable_rethrow(e); // deixa passar o redirecionamento depois de salvar
      return falha(ERRO_GERAL); // internet caiu: o texto digitado continua na tela
    }
  }, {});
  // Pergunta que a pessoa dispensou, para não ficar na tela
  const [dispensada, setDispensada] = useState<number>();
  const pergunta = estado.vez === dispensada ? undefined : estado.confirmar;
  const form = useRef<HTMLFormElement>(null);
  const aviso = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (estado.erro || estado.confirmar) aviso.current?.focus();
    if (estado.ok && limparAoSalvar) form.current?.reset();
  }, [estado, limparAoSalvar]);

  return (
    <form
      ref={form}
      noValidate
      className={className}
      aria-label={resto["aria-label"]}
      onSubmit={(e) => {
        e.preventDefault();
        const dados = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => despachar(dados));
      }}
    >
      <Pendente value={pendente}>{children}</Pendente>
      <p
        ref={aviso}
        tabIndex={-1}
        aria-live="polite"
        className={
          pergunta
            ? "mt-3 rounded-controle bg-gratis px-3 py-2 font-semibold text-ink outline-none"
            : estado.erro
              ? "mt-3 rounded-controle bg-[#fde8e6] px-3 py-2 text-[15px] font-semibold text-[#8c1d15] outline-none"
              : estado.ok
                ? "mt-3 text-[15px] font-semibold text-tinta"
                : "sr-only"
        }
      >
        {estado.erro ?? pergunta?.pergunta ?? estado.ok ?? ""}
      </p>
      {pergunta && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="submit"
            name="confirmado"
            value={pergunta.valor ?? "1"}
            disabled={pendente}
            className={`${pergunta.perigo ? botao.perigo : botao.secundario} w-full sm:w-auto`}
          >
            {pendente ? "Salvando…" : pergunta.botao}
          </button>
          <button type="button" disabled={pendente} onClick={() => setDispensada(estado.vez)} className={botao.discreto}>
            {pergunta.desistir ?? "Voltar"}
          </button>
        </div>
      )}
    </form>
  );
}

// Botão de envio que se desativa e troca o texto enquanto salva
export function Enviar({
  children,
  enviando = "Salvando…",
  variante = "primario",
  className = "",
  name,
  value,
}: {
  children: React.ReactNode;
  enviando?: string;
  variante?: keyof typeof botao;
  className?: string;
  name?: string;
  value?: string;
}) {
  const pendente = use(Pendente);
  const estilo = botao[variante];
  return (
    <button type="submit" name={name} value={value} disabled={pendente} className={`${estilo} ${className}`}>
      {pendente ? enviando : children}
    </button>
  );
}

