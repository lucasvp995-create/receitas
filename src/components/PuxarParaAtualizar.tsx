"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

// Deixa o livro sempre em dia, sem botão de atualizar:
// - no app instalado, puxar a página para baixo lá no topo busca as novidades
//   (no navegador comum o próprio navegador já faz isso);
// - ao voltar para o app depois de um tempo fora, e ao usar o voltar/avançar,
//   a página se atualiza sozinha.
// router.refresh() só busca de novo o conteúdo do servidor: o que está na tela
// (receita pela metade, importação rodando, modo cozinha e timers) continua igual.

const LIMITE = 70; // quanto puxar (px) para atualizar
const MAXIMO = 110;
const FORA_MINIMO = 30_000; // só atualiza ao voltar se ficou fora 30 s ou mais

function instalado() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

// Não puxa quando o dedo começa num campo, numa área que rola sozinha
// ou numa tela por cima de tudo (modo cozinha, festa de receita nova).
function podePuxarDe(alvo: EventTarget | null) {
  if (window.scrollY > 0) return false;
  let el = alvo instanceof Element ? alvo : null;
  while (el && el !== document.body) {
    if (el.matches("input, textarea, select, [contenteditable], [data-sem-puxar]")) return false;
    const estilo = getComputedStyle(el);
    if (estilo.position === "fixed") return false;
    if (el.scrollTop > 0) return false;
    el = el.parentElement;
  }
  return true;
}

export function PuxarParaAtualizar() {
  const router = useRouter();
  const caminho = usePathname();
  const voltou = useRef(false);
  const [puxado, setPuxado] = useState(0);
  const [atualizando, iniciar] = useTransition();
  const inicio = useRef<{ y: number; x: number } | null>(null);
  const puxadoRef = useRef(0);

  // Voltar ao app depois de um tempo, ou voltar/avançar entre páginas.
  useEffect(() => {
    let saiuEm = 0;
    const aoMudarVisibilidade = () => {
      if (document.visibilityState === "hidden") saiuEm = Date.now();
      else if (saiuEm && Date.now() - saiuEm >= FORA_MINIMO) router.refresh();
    };
    // O voltar/avançar reaproveita a página guardada; marca para buscar de novo.
    const aoVoltarPagina = () => {
      voltou.current = true;
    };
    document.addEventListener("visibilitychange", aoMudarVisibilidade);
    window.addEventListener("popstate", aoVoltarPagina);
    return () => {
      document.removeEventListener("visibilitychange", aoMudarVisibilidade);
      window.removeEventListener("popstate", aoVoltarPagina);
    };
  }, [router]);

  // Depois de um voltar/avançar, já na página nova, busca o conteúdo fresco.
  useEffect(() => {
    if (!voltou.current) return;
    voltou.current = false;
    router.refresh();
  }, [caminho, router]);

  // Puxar para atualizar (só no app instalado).
  useEffect(() => {
    if (!instalado()) return;

    const mudar = (v: number) => {
      puxadoRef.current = v;
      setPuxado(v);
    };
    const comecar = (e: TouchEvent) => {
      if (e.touches.length !== 1 || !podePuxarDe(e.target)) return;
      inicio.current = { y: e.touches[0].clientY, x: e.touches[0].clientX };
    };
    const mover = (e: TouchEvent) => {
      if (!inicio.current) return;
      const dy = e.touches[0].clientY - inicio.current.y;
      const dx = e.touches[0].clientX - inicio.current.x;
      if (window.scrollY > 0 || dy <= 0 || (puxadoRef.current === 0 && Math.abs(dx) > dy)) {
        inicio.current = null;
        mudar(0);
        return;
      }
      // Resistência: quanto mais puxa, mais pesado fica.
      mudar(Math.min(MAXIMO, dy * 0.5));
      if (e.cancelable) e.preventDefault();
    };
    const soltar = () => {
      if (!inicio.current) return;
      inicio.current = null;
      if (puxadoRef.current >= LIMITE) {
        navigator.vibrate?.(10);
        iniciar(() => router.refresh());
      }
      mudar(0);
    };

    window.addEventListener("touchstart", comecar, { passive: true });
    window.addEventListener("touchmove", mover, { passive: false });
    window.addEventListener("touchend", soltar);
    window.addEventListener("touchcancel", soltar);
    return () => {
      window.removeEventListener("touchstart", comecar);
      window.removeEventListener("touchmove", mover);
      window.removeEventListener("touchend", soltar);
      window.removeEventListener("touchcancel", soltar);
    };
  }, [router]);

  const visivel = atualizando || puxado > 0;
  const pronto = puxado >= LIMITE;
  const y = atualizando ? 56 : puxado - 40;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-0 z-40 flex justify-center print:hidden"
      style={{
        transform: `translateY(calc(env(safe-area-inset-top) + ${y}px))`,
        opacity: visivel ? 1 : 0,
        transition: puxado > 0 ? "none" : "transform 200ms ease, opacity 200ms ease",
      }}
    >
      <div className="argila flex h-11 w-11 items-center justify-center rounded-full text-tinta">
        <svg
          viewBox="0 0 24 24"
          className={`h-5 w-5 ${atualizando ? "animate-spin" : ""}`}
          style={atualizando ? undefined : { transform: `rotate(${puxado * 3}deg)`, opacity: pronto ? 1 : 0.55 }}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          aria-hidden
        >
          <path d="M20 12a8 8 0 1 1-2.34-5.66" />
          <path d="M20 4v4h-4" />
        </svg>
        <span className="sr-only">{atualizando ? "Atualizando…" : ""}</span>
      </div>
    </div>
  );
}
