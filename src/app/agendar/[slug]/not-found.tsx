import Link from "next/link";
import { SITE } from "@/config/site";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center px-5">
      <h1 className="font-display text-4xl font-extrabold tracking-[-0.03em]">Endereço não encontrado</h1>
      <p className="mt-3 text-lg text-ink-soft">
        Nenhuma agenda usa este endereço. Confira se o link veio completo ou peça de novo a quem enviou.
      </p>
      <Link href="/" className="mt-6 font-semibold underline">
        Conhecer a {SITE.name}
      </Link>
    </main>
  );
}
