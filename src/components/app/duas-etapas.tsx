"use client";

// Ligar a verificação em duas etapas: QR code, conferência do primeiro código e códigos de recuperação.
import { useActionState } from "react";
import { gerarCodigos, iniciarDuasEtapas, ligarDuasEtapas, type EstadoDuasEtapas } from "@/actions/seguranca";
import { Copiar } from "@/components/app/copiar";
import { Campo, botao } from "@/components/app/ui";

const FALHA = "Não conseguimos agora. Confira sua conexão e tente de novo.";

export function DuasEtapas({ ligada, restantes }: { ligada: boolean; restantes: number | null }) {
  const [estado, enviar, pendente] = useActionState(async (anterior: EstadoDuasEtapas, fd: FormData | null) => {
    try {
      if (fd) return await ligarDuasEtapas(anterior, fd);
      return await (ligada ? gerarCodigos() : iniciarDuasEtapas());
    } catch {
      return { ...anterior, erro: FALHA };
    }
  }, {});

  const erro = estado.erro && (
    <p role="alert" className="mt-3 rounded-controle bg-[#fde8e6] px-3 py-2 text-[15px] font-semibold text-[#8c1d15]">
      {estado.erro}
    </p>
  );

  if (estado.codigos)
    return (
      <div role="status">
        <p className="font-semibold">Guarde estes códigos de recuperação agora. Eles não aparecem de novo.</p>
        <p className="mt-1 text-[15px] text-ink-soft">
          Se perder o celular, use um deles para entrar. Cada um vale uma vez. Imprima ou guarde num gerenciador de senhas, não
          junto da senha.
        </p>
        <ul className="tabular mt-3 grid grid-cols-2 gap-x-4 gap-y-1 rounded-controle bg-parede p-3 font-mono text-[15px]">
          {estado.codigos.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <div className="mt-3">
          <Copiar texto={estado.codigos.join("\n")} rotulo="Copiar códigos" feito="Códigos copiados" />
        </div>
      </div>
    );

  if (estado.fator)
    return (
      <form action={enviar} className="space-y-4">
        <ol className="list-decimal space-y-2 pl-5">
          <li>Abra um aplicativo autenticador, como Google Authenticator, Microsoft Authenticator ou Authy.</li>
          <li>Leia o código abaixo com ele. No celular, digite a chave no aplicativo.</li>
        </ol>
        {/* eslint-disable-next-line @next/next/no-img-element -- imagem gerada na hora, em data: */}
        <img src={estado.qr} alt="Código QR para o aplicativo autenticador" width={200} height={200} className="rounded-controle bg-white" />
        <div className="rounded-controle bg-parede p-3">
          <p className="text-[15px] text-ink-soft">Chave</p>
          <p className="mb-2 break-all font-mono text-[15px]">{estado.segredo}</p>
          <Copiar texto={estado.segredo ?? ""} rotulo="Copiar chave" feito="Chave copiada" />
        </div>
        <Campo rotulo="Código de 6 números" name="codigo" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required />
        <button type="submit" disabled={pendente} className={botao.primario}>
          {pendente ? "Conferindo…" : "Ligar duas etapas"}
        </button>
        {erro}
      </form>
    );

  return (
    <form action={() => enviar(null)}>
      {ligada && restantes !== null && (
        <p className={`mb-3 text-[15px] ${restantes < 3 ? "font-semibold" : "text-ink-soft"}`}>
          {restantes === 0
            ? "Você não tem códigos de recuperação. Gere agora: sem eles, perder o celular é perder o acesso."
            : `Códigos de recuperação que ainda valem: ${restantes}.`}
        </p>
      )}
      <button type="submit" disabled={pendente} className={ligada ? botao.secundario : botao.primario}>
        {pendente ? "Um instante…" : ligada ? "Gerar novos códigos" : "Ligar duas etapas"}
      </button>
      {ligada && <p className="mt-2 text-sm text-ink-soft">Os códigos antigos deixam de valer.</p>}
      {erro}
    </form>
  );
}
