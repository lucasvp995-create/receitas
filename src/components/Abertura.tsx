"use client";

import { useEffect, useState } from "react";

// Tela de abertura do app instalado: a panela de massinha sobre mostarda.
// Vem pronta no HTML (aparece já no primeiro quadro) e só é visível quando o
// site roda como app, aberto pelo ícone da tela inicial (ver .abertura no CSS).
export function Abertura() {
  const [fase, setFase] = useState<"mostrando" | "saindo" | "fim">("mostrando");

  useEffect(() => {
    const instalado =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (!instalado || sessionStorage.getItem("abertura-vista")) {
      const t = setTimeout(() => setFase("fim"), 0);
      return () => clearTimeout(t);
    }
    sessionStorage.setItem("abertura-vista", "1");
    const sair = setTimeout(() => setFase("saindo"), 1100);
    const fim = setTimeout(() => setFase("fim"), 1600);
    return () => {
      clearTimeout(sair);
      clearTimeout(fim);
    };
  }, []);

  if (fase === "fim") return null;

  return (
    <div className={`abertura ${fase === "saindo" ? "abertura-saindo" : ""}`} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/abertura.webp" alt="" width={260} height={260} className="abertura-panela" />
      <p className="abertura-titulo">Receitas</p>
      <p className="abertura-sub">da Família</p>
    </div>
  );
}
