"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { estaInstalado, useNoNavegador } from "@/lib/instalar";

// Faixa no início do livro chamando para instalar o app na tela inicial.
// Some no app instalado e quando a pessoa fecha (volta depois de 2 semanas).
const CHAVE = "convite-instalar-fechado";
const DUAS_SEMANAS = 14 * 24 * 60 * 60 * 1000;

export function ConviteInstalar() {
  const caminho = usePathname();
  const [fechouAgora, setFechouAgora] = useState(false);
  const convidar = useNoNavegador(
    () => !estaInstalado() && Date.now() - Number(localStorage.getItem(CHAVE) ?? 0) > DUAS_SEMANAS,
    false,
  );

  if (!convidar || fechouAgora || caminho !== "/") return null;

  return (
    <div className="argila mb-6 flex items-center gap-3 rounded-[1.75rem] p-3 pr-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icone-panela-192.png" alt="" width={56} height={56} className="h-14 w-14 shrink-0 rounded-[1rem] shadow-md" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold leading-tight">Tenha o livro como app</p>
        <p className="text-sm leading-snug text-tinta-suave">Com ícone na tela inicial e abrindo em tela cheia.</p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <Link
          href="/instalar"
          className="rounded-full argila-botao bg-capa px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap text-papel hover:bg-capa-escura"
        >
          Instalar
        </Link>
        <button
          type="button"
          onClick={() => {
            localStorage.setItem(CHAVE, String(Date.now()));
            setFechouAgora(true);
          }}
          className="px-1 text-xs text-tinta-suave underline-offset-2 hover:underline"
        >
          Agora não
        </button>
      </div>
    </div>
  );
}
