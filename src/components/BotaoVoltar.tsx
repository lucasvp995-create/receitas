"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

// Quantas páginas a pessoa já abriu dentro do app nesta visita. Se veio de
// outra página do livro, a seta faz o mesmo que o voltar do celular (e mantém
// os filtros do capítulo). Se abriu direto por um link, vai para a página de cima.
let paginasAbertas = 0;
let ultimaPagina: string | null = null;

function paginaDeCima(caminho: string) {
  const editar = caminho.match(/^\/receita\/([^/]+)\/editar$/);
  if (editar) return `/receita/${editar[1]}`;
  return "/";
}

export function BotaoVoltar() {
  const caminho = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (caminho !== ultimaPagina) {
      ultimaPagina = caminho;
      paginasAbertas += 1;
    }
  }, [caminho]);

  if (caminho === "/") return null;

  return (
    <button
      type="button"
      aria-label="Voltar"
      onClick={() => {
        if (paginasAbertas > 1 && window.history.length > 1) router.back();
        else router.push(paginaDeCima(caminho));
      }}
      className="-ml-3 -mr-2 shrink-0 rounded-full p-2 text-tinta hover:bg-papel-escuro"
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
        <path d="M15 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
