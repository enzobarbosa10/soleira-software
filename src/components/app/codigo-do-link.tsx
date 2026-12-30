"use client";

// O código dos links de e-mail vem depois de "#", que o navegador não envia ao servidor nem deixa
// em registros. Este campo escondido o leva junto só quando a pessoa toca no botão.
import { useSyncExternalStore } from "react";

export function CodigoDoLink() {
  const codigo = useSyncExternalStore(
    () => () => {},
    () => window.location.hash.slice(1),
    () => "",
  );
  return <input type="hidden" name="codigo" value={codigo} />;
}
