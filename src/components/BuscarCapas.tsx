"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { FaixaCarregando } from "@/components/Carregando";
import { buscarCapasQueFaltam } from "@/lib/acoes";

// Para as receitas salvas sem foto: a foto do link de origem ou uma foto ilustrativa do prato.
export function BuscarCapas({ semFoto: comLink }: { semFoto: number }) {
  const router = useRouter();
  const [buscando, iniciar] = useTransition();
  const [aviso, setAviso] = useState<string | null>(null);
  const [vistas, setVistas] = useState(0);
  // Depois de uma busca, as que sobraram (links sem foto) não pedem de novo.
  const sobraram = useSyncExternalStore(
    () => () => {},
    () => Number(localStorage.getItem("capas-que-sobraram-2") ?? -1),
    () => Infinity,
  );
  const escondido = comLink <= sobraram;

  function buscar() {
    setAviso(null);
    setVistas(0);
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
          setVistas(tentadas.length);
          setAviso(`Buscando… ${achadas} ${achadas === 1 ? "foto encontrada" : "fotos encontradas"}`);
          if (!resultado.restam) break;
        }
      } catch {
        setAviso("A busca parou no meio. Toque de novo para continuar.");
        router.refresh();
        return;
      }
      const semFoto = tentadas.length - achadas - bloqueadas;
      localStorage.setItem("capas-que-sobraram-2", String(semFoto + bloqueadas));
      setAviso(
        [
          achadas ? `Pronto: ${achadas} ${achadas === 1 ? "receita ganhou" : "receitas ganharam"} foto.` : "Nenhuma foto nova.",
          semFoto > 0 ? `Não achei uma foto boa para ${semFoto === 1 ? "1 receita" : `${semFoto} receitas`}.` : "",
          bloqueadas > 0 ? `${bloqueadas} de outras pessoas precisam do arquivo 0006_capas.sql no Supabase.` : "",
        ]
          .filter(Boolean)
          .join(" "),
      );
      router.refresh();
    });
  }

  // Começa sozinha uma vez por visita: ninguém precisa lembrar de tocar no botão.
  useEffect(() => {
    if (escondido || sessionStorage.getItem("capas-buscadas")) return;
    const espera = setTimeout(() => {
      sessionStorage.setItem("capas-buscadas", "1");
      buscar();
    }, 1500);
    return () => clearTimeout(espera);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [escondido]);

  if (escondido && !aviso) return null;

  return (
    <>
    {buscando && (
      <FaixaCarregando
        texto={`Buscando fotos… ${Math.min(vistas, comLink)} de ${comLink}`}
        feito={vistas}
        total={comLink}
      />
    )}
    <div className="argila flex flex-wrap items-center justify-between gap-3 rounded-[1.5rem] p-4">
      <p className="text-sm">
        <span className="font-semibold">
          {comLink} {comLink === 1 ? "receita está" : "receitas estão"} sem foto.
        </span>{" "}
        <span className="text-tinta-suave">{aviso ?? "Posso buscar a foto no link de onde cada uma veio ou uma foto ilustrativa do prato."}</span>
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
    </>
  );
}
