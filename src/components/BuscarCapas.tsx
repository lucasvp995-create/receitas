"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition } from "react";
import { buscarCapasQueFaltam } from "@/lib/acoes";

// Para as receitas salvas antes de a importação trazer a foto do prato.
export function BuscarCapas({ comLink }: { comLink: number }) {
  const router = useRouter();
  const [buscando, iniciar] = useTransition();
  const [aviso, setAviso] = useState<string | null>(null);
  // Depois de uma busca, as que sobraram (links sem foto) não pedem de novo.
  const sobraram = useSyncExternalStore(
    () => () => {},
    () => Number(localStorage.getItem("capas-que-sobraram") ?? -1),
    () => Infinity,
  );
  const escondido = comLink <= sobraram;

  function buscar() {
    setAviso(null);
    iniciar(async () => {
      const tentadas: string[] = [];
      let achadas = 0;
      let bloqueadas = 0;
      try {
        for (let rodada = 0; rodada < 30; rodada++) {
          const resultado = await buscarCapasQueFaltam(tentadas);
          tentadas.push(...resultado.tentadas);
          achadas += resultado.achadas;
          bloqueadas += resultado.bloqueadas;
          setAviso(`Buscando… ${achadas} ${achadas === 1 ? "foto encontrada" : "fotos encontradas"}`);
          if (!resultado.restam) break;
        }
      } catch {
        setAviso("A busca parou no meio. Toque de novo para continuar.");
        router.refresh();
        return;
      }
      const semFoto = tentadas.length - achadas - bloqueadas;
      localStorage.setItem("capas-que-sobraram", String(semFoto + bloqueadas));
      setAviso(
        [
          achadas ? `Pronto: ${achadas} ${achadas === 1 ? "receita ganhou" : "receitas ganharam"} foto.` : "Nenhuma foto nova.",
          semFoto > 0 ? `${semFoto} ${semFoto === 1 ? "link não tinha" : "links não tinham"} foto que eu conseguisse pegar.` : "",
          bloqueadas > 0 ? `${bloqueadas} de outras pessoas precisam do arquivo 0006_capas.sql no Supabase.` : "",
        ]
          .filter(Boolean)
          .join(" "),
      );
      router.refresh();
    });
  }

  if (escondido && !aviso) return null;

  return (
    <div className="argila flex flex-wrap items-center justify-between gap-3 rounded-[1.5rem] p-4">
      <p className="text-sm">
        <span className="font-semibold">
          {comLink} {comLink === 1 ? "receita está" : "receitas estão"} sem foto.
        </span>{" "}
        <span className="text-tinta-suave">{aviso ?? "Posso buscar a foto no link de onde cada uma veio."}</span>
      </p>
      <button
        type="button"
        onClick={buscar}
        disabled={buscando}
        className="argila-botao rounded-full bg-capa px-4 py-2 text-sm font-semibold text-papel hover:bg-capa-escura disabled:opacity-60"
      >
        {buscando ? "Buscando…" : "Buscar fotos"}
      </button>
    </div>
  );
}
