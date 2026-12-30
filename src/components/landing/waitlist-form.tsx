"use client";

// Pedido de convite: nome, e-mail, CRP e cidade, com erro no campo, envio e confirmação.
import { useActionState, useEffect, useId, useRef } from "react";
import Link from "next/link";
import { joinWaitlist, type WaitlistState } from "@/app/actions";
import { buttonClass } from "@/components/landing/ui";
import { SITE } from "@/config/site";
import { LEGAL } from "@/content/legal";

const initial: WaitlistState = { status: "idle", valores: { nome: "", email: "", crp: "", cidade: "" }, message: "" };

const CAMPOS = [
  { nome: "nome", rotulo: "Nome", autoComplete: "name", maxLength: 120, required: true },
  { nome: "email", rotulo: "E-mail", autoComplete: "email", maxLength: 254, required: true, type: "email" },
  { nome: "crp", rotulo: "CRP", autoComplete: "off", maxLength: 30, required: true, placeholder: "06/123456" },
  { nome: "cidade", rotulo: "Cidade (opcional)", autoComplete: "address-level2", maxLength: 80, required: false },
] as const;

export function WaitlistForm() {
  const [state, action, pending] = useActionState(joinWaitlist, initial);
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  const failed = state.status === "error";

  // Leva o foco para o que mudou: o campo com erro ou a confirmação
  useEffect(() => {
    if (state.status === "error") formRef.current?.querySelector<HTMLElement>(`[name="${state.campo ?? "nome"}"]`)?.focus();
    if (state.status === "done") doneRef.current?.focus();
  }, [state]);

  if (state.status === "done")
    return (
      <div ref={doneRef} tabIndex={-1} role="status" className="rounded-controle bg-gratis px-5 py-4 text-ink">
        <p className="font-display text-xl font-bold">Pedido recebido.</p>
        <p className="mt-1 break-words">
          Vamos escrever para {state.valores.email} quando chegar a sua vez. {PRAZO}
        </p>
      </div>
    );

  return (
    <form ref={formRef} action={action} noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        {CAMPOS.map(({ nome, rotulo, ...input }) => {
          const comErro = failed && state.campo === nome;
          return (
            <div key={nome}>
              <label htmlFor={`${id}-${nome}`} className="mb-1.5 block font-semibold">
                {rotulo}
              </label>
              <input
                id={`${id}-${nome}`}
                name={nome}
                type="text"
                {...input}
                key={state.valores[nome]}
                defaultValue={state.valores[nome]}
                aria-invalid={comErro || undefined}
                aria-describedby={comErro ? `${id}-erro` : undefined}
                className={`min-h-14 w-full min-w-0 rounded-controle border-2 bg-white px-4 text-lg text-ink placeholder:text-[#4c6660] ${
                  comErro ? "border-[#b3261e]" : "border-ink"
                }`}
              />
            </div>
          );
        })}
      </div>
      <input name="site" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      <p id={`${id}-erro`} aria-live="polite" className={failed ? "mt-3 font-semibold text-[#9c1c15]" : "sr-only"}>
        {failed ? state.message : ""}
      </p>
      <p className="mt-4 max-w-[60ch] text-[15px] text-ink-soft">
        Ao pedir, você concorda em receber o convite por e-mail. Usamos seus dados só para isso, e você pode desistir quando
        quiser. Veja a{" "}
        <Link href="/privacidade" className="font-semibold text-ink underline underline-offset-4">
          política de privacidade
        </Link>
        .
      </p>
      <button type="submit" disabled={pending} className={`${buttonClass} mt-5 w-full disabled:opacity-70 sm:w-auto`}>
        {pending ? "Enviando seu pedido…" : "Pedir convite"}
      </button>
      <p className="mt-4 text-[15px] text-ink-soft">
        {PRAZO}
        {LEGAL.emailSuporte && (
          <>
            {" "}
            Dúvidas:{" "}
            <a href={`mailto:${LEGAL.emailSuporte}`} className="break-all font-semibold text-ink underline underline-offset-4">
              {LEGAL.emailSuporte}
            </a>
          </>
        )}
      </p>
    </form>
  );
}

const PRAZO = SITE.prazoConvite ? `Respondemos ${SITE.prazoConvite}.` : "Ainda não temos um prazo de resposta definido.";
