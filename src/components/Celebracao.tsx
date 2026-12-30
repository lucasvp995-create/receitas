"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { ILUSTRACOES } from "@/components/Ilustracoes";

type Secao = "salgado" | "doce" | "bebidas";

const COR: Record<Secao, string> = { salgado: "#cc6455", doce: "#974b5b", bebidas: "#4d8278" };
const NOME: Record<Secao, string> = { salgado: "Salgado", doce: "Doce", bebidas: "Bebidas" };
const MARCOS = [5, 10, 25, 50, 100, 200, 500];

// Folhinha de manjericão, gota e estrelinha: completam os desenhos dos avatares na explosão.
const EXTRAS: ReactNode[] = [
  <path key="folha" d="M14 50C14 30 30 14 50 14c0 20-16 36-36 36zM16 48 44 20" fill="#4d8278" stroke="#2f5f56" strokeWidth="2.4" strokeLinecap="round" />,
  <path key="gota" d="M32 10c8 14 16 22 16 32a16 16 0 0 1-32 0c0-10 8-18 16-32z" fill="#d7a852" />,
  <path key="estrela" d="m32 6 6 18 20 2-15 12 5 20-16-11-16 11 5-20L6 26l20-2z" fill="#f2d48c" />,
];
export const DESENHOS: ReactNode[] = [...Object.values(ILUSTRACOES).map((i) => i.desenho), ...EXTRAS];
export const CONFETES = ["#d7a852", "#cc6455", "#974b5b", "#4d8278", "#fbf6ec"];

// Aleatório, mas sempre igual para o mesmo número: nada de Math.random na renderização.
export function sorte(n: number) {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

type Peca = { id: string; estilo: CSSProperties; desenho: ReactNode | null; cor: string };

function pecas(rodada: number): Peca[] {
  return Array.from({ length: 36 }, (_, i) => {
    const s = (k: number) => sorte(rodada * 101 + i * 7 + k);
    const angulo = -Math.PI / 2 + (s(1) - 0.5) * Math.PI * 1.5; // quase tudo para cima e para os lados
    const forca = 150 + s(2) * 280;
    const ingrediente = i % 3 !== 2;
    return {
      id: `${rodada}-${i}`,
      desenho: ingrediente ? DESENHOS[Math.floor(s(3) * DESENHOS.length)] : null,
      cor: CONFETES[i % CONFETES.length],
      estilo: {
        "--dx": `${Math.cos(angulo) * forca * 1.4}px`,
        "--dy": `${Math.sin(angulo) * forca}px`,
        "--giro": `${(s(4) - 0.5) * 900}deg`,
        "--tam": ingrediente ? `${40 + s(5) * 34}px` : `${9 + s(5) * 9}px`,
        // A primeira leva espera o cadeado abrir; as dos toques saem na hora.
        animationDelay: `${(rodada === 1 ? 0.8 : 0) + s(6) * 0.18}s`,
        animationDuration: `${2.2 + s(7) * 1.2}s`,
      } as CSSProperties,
    };
  });
}

export function useContagem(alvo: number, atraso: number) {
  const [valor, setValor] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const id = requestAnimationFrame(() => setValor(alvo));
      return () => cancelAnimationFrame(id);
    }
    let quadro = 0;
    let inicio = 0;
    const duracao = Math.min(1400, 500 + alvo * 60);
    const passo = (agora: number) => {
      if (!inicio) inicio = agora + atraso;
      const t = Math.min(1, Math.max(0, (agora - inicio) / duracao));
      setValor(Math.round(alvo * (1 - Math.pow(1 - t, 3))));
      if (t < 1) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [alvo, atraso]);
  return valor;
}

export function Celebracao({
  receitaId,
  titulo,
  secao,
  minhas,
  livro,
}: {
  receitaId: string;
  titulo: string;
  secao: Secao;
  minhas: number;
  livro: number;
}) {
  const router = useRouter();
  const [aberta, setAberta] = useState(true);
  // Os ingredientes só existem no navegador: são enfeite e não precisam vir do servidor.
  const [rodadas, setRodadas] = useState<number[]>([]);
  const contagem = useContagem(minhas, 1100);
  const cor = COR[secao];
  const marco = MARCOS.includes(minhas);

  const fechar = useCallback(() => {
    setAberta(false);
    router.replace(`/receita/${receitaId}`, { scroll: false });
  }, [router, receitaId]);

  useEffect(() => {
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    navigator.vibrate?.([30, 60, 40, 60, 90]);
    const quadro = requestAnimationFrame(() => setRodadas([1]));
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && fechar();
    window.addEventListener("keydown", tecla);
    return () => {
      document.body.style.overflow = anterior;
      window.removeEventListener("keydown", tecla);
      cancelAnimationFrame(quadro);
    };
  }, [fechar]);

  if (!aberta) return null;

  // Cada toque na página solta mais ingredientes (guardamos só as últimas rodadas).
  const maisIngredientes = () => setRodadas((r) => [...r.slice(-2), (r[r.length - 1] ?? 0) + 1]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="celebracao-titulo"
      className="festa-fundo fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden px-5 py-8 print:hidden"
      style={{ "--cor": cor } as CSSProperties}
    >
      <div className="festa-raios pointer-events-none absolute top-1/2 left-1/2 size-[160vmax]" aria-hidden />

      <div className="relative w-full max-w-sm">
        {/* A explosão sai do meio da página */}
        <div className="pointer-events-none absolute top-[42%] left-1/2 z-20" aria-hidden>
          {rodadas.flatMap((rodada) =>
            pecas(rodada).map((peca) => (
              <span key={peca.id} className="festa-peca absolute" style={peca.estilo}>
                {peca.desenho ? (
                  <svg viewBox="0 0 64 64" className="size-full drop-shadow-[0_4px_6px_rgb(0_0_0/0.25)]">
                    {peca.desenho}
                  </svg>
                ) : (
                  <span className="block size-full rounded-[2px]" style={{ background: peca.cor }} />
                )}
              </span>
            )),
          )}
        </div>

        <button
          type="button"
          onClick={maisIngredientes}
          aria-label="Soltar mais ingredientes"
          className="festa-pagina relative z-10 block w-full cursor-pointer overflow-hidden rounded-md bg-papel-claro text-left text-tinta shadow-[0_30px_60px_-20px_rgb(0_0_0/0.6)]"
        >
          <div className="caixa flex items-center justify-between px-5 py-2.5 text-[0.7rem] text-papel" style={{ background: cor }}>
            <span>{NOME[secao]}</span>
            <span>Página {livro}</span>
          </div>

          <div className="relative px-6 pt-7 pb-8 text-center">
            <div className="festa-cadeado mx-auto mb-1 h-14 w-12" aria-hidden>
              <svg viewBox="0 0 48 56" className="size-full overflow-visible">
                <path className="festa-argola" d="M13 26V17a11 11 0 0 1 22 0v9" fill="none" stroke="#d7a852" strokeWidth="5" strokeLinecap="round" />
                <rect x="6" y="25" width="36" height="28" rx="6" fill="#d7a852" />
                <circle cx="24" cy="37" r="4" fill="#3b3e54" />
                <path d="M24 39v6" stroke="#3b3e54" strokeWidth="3" strokeLinecap="round" />
              </svg>
            </div>

            <p id="celebracao-titulo" className="festa-surge caixa text-[0.8rem] tracking-[0.2em] text-dourado" style={{ animationDelay: "0.75s" }}>
              Nova receita desbloqueada!
            </p>
            <h2 className="festa-surge mt-2 font-display text-2xl leading-tight font-black" style={{ animationDelay: "0.9s", color: cor }}>
              {titulo}
            </h2>

            <div className="festa-surge mt-6" style={{ animationDelay: "1.05s" }}>
              <p className="caixa text-[0.65rem] text-tinta-suave">Receitas suas no livro</p>
              <p className="festa-numero font-display text-7xl leading-none font-black tabular-nums" key={contagem === minhas ? "fim" : "contando"}>
                {contagem}
              </p>
              <p className="mt-2 font-serif text-tinta-suave italic">
                {minhas === 1
                  ? "Sua primeira página no livro da família!"
                  : marco
                    ? `Marco de ${minhas} receitas! A família agradece.`
                    : `O livro da família já tem ${livro} receitas.`}
              </p>
            </div>

            <span className="festa-carimbo caixa pointer-events-none absolute right-4 bottom-[5.5rem] rounded-sm border-[3px] px-2 py-0.5 text-sm" style={{ color: cor, borderColor: cor }} aria-hidden>
              Amassava!
            </span>
          </div>
        </button>

        <div className="festa-surge relative z-10 mt-6 flex flex-col gap-3 sm:flex-row" style={{ animationDelay: "1.6s" }}>
          <button
            type="button"
            onClick={fechar}
            className="argila-botao flex-1 rounded-full bg-dourado px-5 py-3 font-semibold text-capa-escura hover:brightness-105"
          >
            Ir para a receita
          </button>
          <Link href="/" className="flex-1 rounded-full border border-papel/40 px-5 py-3 text-center font-semibold text-papel hover:bg-papel/10">
            Voltar para o início
          </Link>
        </div>
      </div>
    </div>
  );
}
