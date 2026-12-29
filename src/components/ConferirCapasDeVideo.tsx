"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { conferirCapasDeVideo } from "@/lib/acoesCapas";

// Uma vez por aparelho, sem aparecer na tela: confere as capas das receitas que vieram do
// TikTok e do Instagram e troca as que não mostram o prato. Se parar no meio, continua na
// próxima visita.
export function ConferirCapasDeVideo() {
  const router = useRouter();
  useEffect(() => {
    if (localStorage.getItem("capas-de-video-conferidas")) return;
    let ativo = true;
    const espera = setTimeout(async () => {
      const tentadas: string[] = JSON.parse(localStorage.getItem("capas-de-video-tentadas") ?? "[]");
      let trocadas = 0;
      try {
        for (let rodada = 0; rodada < 40 && ativo; rodada++) {
          const resultado = await conferirCapasDeVideo(tentadas);
          tentadas.push(...resultado.tentadas);
          trocadas += resultado.trocadas;
          localStorage.setItem("capas-de-video-tentadas", JSON.stringify(tentadas));
          if (!resultado.restam) {
            localStorage.setItem("capas-de-video-conferidas", "1");
            break;
          }
        }
      } catch {
        // Tenta de novo na próxima visita.
      }
      if (trocadas && ativo) router.refresh();
    }, 4000);
    return () => {
      ativo = false;
      clearTimeout(espera);
    };
  }, [router]);
  return null;
}
