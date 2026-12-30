// Contato de suporte. Sem e-mail preenchido em src/content/legal.ts, aponta para quem deu o acesso.
import { LEGAL } from "@/content/legal";

export function Suporte({ frase }: { frase: string }) {
  return (
    <p className="text-ink-soft">
      {frase}{" "}
      {LEGAL.emailSuporte ? (
        <>
          Escreva para{" "}
          <a href={`mailto:${LEGAL.emailSuporte}`} className="break-all font-semibold text-ink underline underline-offset-4">
            {LEGAL.emailSuporte}
          </a>
          .
        </>
      ) : (
        "Fale com quem te deu o acesso."
      )}
    </p>
  );
}
