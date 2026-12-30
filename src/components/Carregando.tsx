"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

// Massinha em SVG: grão, luz de cima e sombra embaixo, como os ícones de argila.
function Definicoes() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden>
      <defs>
        <filter id="lc-argila" x="-30%" y="-30%" width="160%" height="170%">
          <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="3" result="ruido" />
          <feColorMatrix in="ruido" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .16 0" result="grao" />
          <feComposite in="grao" in2="SourceAlpha" operator="in" result="grao2" />
          <feGaussianBlur in="SourceAlpha" stdDeviation="2.2" result="b" />
          <feOffset in="b" dx="-1.5" dy="-3" result="bo" />
          <feComposite in="SourceAlpha" in2="bo" operator="out" result="baixo" />
          <feFlood floodColor="#000" floodOpacity=".28" />
          <feComposite in2="baixo" operator="in" result="sombraIn" />
          <feOffset in="b" dx="1" dy="2" result="bo2" />
          <feComposite in="SourceAlpha" in2="bo2" operator="out" result="cima" />
          <feFlood floodColor="#fff" floodOpacity=".55" />
          <feComposite in2="cima" operator="in" result="luzIn" />
          <feGaussianBlur in="SourceAlpha" stdDeviation="2.5" result="sb" />
          <feOffset in="sb" dy="4" result="so" />
          <feFlood floodColor="#2b2d3e" floodOpacity=".35" />
          <feComposite in2="so" operator="in" result="sombraFora" />
          <feMerge>
            <feMergeNode in="sombraFora" />
            <feMergeNode in="SourceGraphic" />
            <feMergeNode in="sombraIn" />
            <feMergeNode in="luzIn" />
            <feMergeNode in="grao2" />
          </feMerge>
        </filter>
      </defs>
    </svg>
  );
}

const INGREDIENTES = [
  // tomate
  <g key="tomate">
    <circle cx="32" cy="36" r="18" fill="#d65a45" />
    <path d="M22 21c5 3 7 3 10 0 3 3 5 3 10 0-2 5-6 6-10 5-4 1-8 0-10-5z" fill="#4d8278" />
    <path d="M32 21v-6" stroke="#4d8278" strokeWidth="4" strokeLinecap="round" />
  </g>,
  // ovo
  <path key="ovo" d="M32 10c10 0 18 16 18 28a18 16 0 0 1-36 0c0-12 8-28 18-28z" fill="#fbf1de" />,
  // manjericão
  <g key="folha">
    <path d="M12 52C12 30 30 12 54 12c0 22-18 40-42 40z" fill="#5f9a5a" />
    <path d="M15 49 46 20" stroke="#3f7744" strokeWidth="2.5" strokeLinecap="round" />
  </g>,
  // cenoura
  <g key="cenoura">
    <path d="M20 18c6-4 14-2 18 4L22 58c-2 2-4 1-4-1z" fill="#e58a3c" transform="rotate(-20 32 32)" />
    <path d="M34 16c0-6 4-10 8-10-1 5-3 8-6 10 4-3 9-3 12 0-4 2-8 3-12 2" fill="#5f9a5a" />
  </g>,
  // queijo
  <g key="queijo">
    <path d="M10 44 48 22l6 22z" fill="#e8b94f" />
    <path d="M10 44h44v8H10z" fill="#cf9c3c" />
    <circle cx="30" cy="39" r="3.5" fill="#cf9c3c" />
    <circle cx="43" cy="33" r="2.5" fill="#cf9c3c" />
  </g>,
];

const BRILHOS = [
  { "--x": "-80px", "--y": "-130px" },
  { "--x": "90px", "--y": "-140px", animationDelay: "0.2s" },
  { "--x": "10px", "--y": "-175px", animationDelay: "0.35s" },
] as unknown as CSSProperties[];

function Brilho() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22">
      <path d="M12 1c1 6 3 9 11 11-8 2-10 5-11 11-1-6-3-9-11-11 8-2 10-5 11-11z" fill="#f2d48c" />
    </svg>
  );
}

// O livro da família abre, os ingredientes saem, flutuam e voltam, e ele fecha. Em loop.
export function LivroAbrindo() {
  const linhas = (
    <div className="lc-linhas">
      <i /><i /><i /><i />
    </div>
  );
  return (
    <div className="lc-palco" aria-hidden>
      <Definicoes />
      <div className="lc-tudo">
        <div className="lc-sombra" />
        {BRILHOS.map((estilo, i) => (
          <div key={i} className="lc-brilho" style={estilo}><Brilho /></div>
        ))}
        <div className="lc-livro">
          <div className="lc-miolo">
            <div className="lc-contracapa lc-esq lc-so-aberto" />
            <div className="lc-contracapa lc-dir" />
            <div className="lc-pagina lc-esq lc-so-aberto">{linhas}</div>
            <div className="lc-pagina lc-dir">{linhas}</div>
            <div className="lc-tampa">
              <div className="lc-frente">
                <div className="lc-etiqueta"><span>Receitas</span><b>AMASSAVA!</b></div>
              </div>
              <div className="lc-verso">{linhas}</div>
            </div>
            <div className="lc-fita" />
          </div>
        </div>
        <div>
          {INGREDIENTES.map((desenho, i) => (
            <div key={i} className="lc-ingr">
              <svg viewBox="0 0 64 64"><g filter="url(#lc-argila)">{desenho}</g></svg>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function useFraseDaVez(frases: string[], intervalo = 5000) {
  const [vez, setVez] = useState(0);
  useEffect(() => {
    if (frases.length < 2) return;
    const id = setInterval(() => setVez((atual) => Math.min(atual + 1, frases.length - 1)), intervalo);
    return () => clearInterval(id);
  }, [frases.length, intervalo]);
  return frases[Math.min(vez, frases.length - 1)];
}

function Cadeado({ tamanho = 26 }: { tamanho?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={tamanho} height={tamanho} className="shrink-0" aria-hidden>
      <rect x="4" y="10" width="16" height="12" rx="3.5" fill="#d7a852" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" stroke="#3b3e54" strokeWidth="2.4" fill="none" />
      <circle cx="12" cy="16" r="1.8" fill="#3b3e54" />
    </svg>
  );
}

// O aviso amarelo de "não saia": aparece na tela de espera e na importação em lote.
export function FiqueNestaTela({ texto = "Se sair ou trocar de app agora, a leitura para e você precisa começar de novo." }: { texto?: string }) {
  return (
    <div className="argila-cor flex items-start gap-3 rounded-[1.25rem] bg-dourado/25 px-3.5 py-3 text-left text-[15px] leading-snug">
      <Cadeado />
      <p>
        <b className="block text-base">Fique nesta tela</b>
        {texto}
      </p>
    </div>
  );
}

// Tela de espera por cima de tudo, com o livro abrindo. Com `ficar`, avisa para não sair
// e segura o botão voltar do celular enquanto o trabalho não termina.
export function TelaCarregando({
  titulo,
  frases = [],
  ficar = false,
  textoFicar,
  sair,
}: {
  titulo: string;
  frases?: string[];
  ficar?: boolean;
  textoFicar?: string;
  sair?: { titulo: string; texto: string };
}) {
  const frase = useFraseDaVez(frases);
  const dialogo = useSegurarSaida(ficar, sair);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-papel/75 p-5 backdrop-blur-[3px]" role="status" aria-live="polite">
      <div className="argila flex w-full max-w-sm flex-col items-center rounded-[2rem] px-5 pt-6 pb-5 text-center">
        <LivroAbrindo />
        <p className="mt-2 font-display text-[1.7rem] font-bold leading-tight [font-variation-settings:'SOFT'_100]">{titulo}</p>
        <p key={frase} className="lc-frase mt-2 min-h-6 text-[17px] text-tinta-suave">{frase}</p>
        <div className="lc-pontos mt-4 mb-6"><i /><i /><i /></div>
        {ficar && <FiqueNestaTela texto={textoFicar} />}
      </div>
      {dialogo}
    </div>
  );
}

// Quantas esperas estão segurando o voltar agora, e se o próximo "voltar" fomos nós.
let ativos = 0;
let ignorarVolta = false;

// Enquanto `ativo`: fechar a aba pede confirmação do navegador, e o voltar do celular
// (ou um link do app) abre a caixa "Ainda estou lendo" em vez de sair.
export function useSegurarSaida(
  ativo: boolean,
  { titulo = "Ainda estou lendo", texto = "Se sair agora, a leitura para e a receita não é guardada." } = {},
) {
  const [perguntando, setPerguntando] = useState<null | (() => void)>(null);
  const preso = useRef(false);

  useEffect(() => {
    if (!ativo) return;
    ativos++;
    ignorarVolta = false;
    const antesDeFechar = (evento: BeforeUnloadEvent) => {
      evento.preventDefault();
      evento.returnValue = "";
    };
    // Uma entrada a mais no histórico: o voltar do celular tira essa, e não a página.
    const prender = () => window.history.pushState({ ...window.history.state, lcPreso: 1 }, "");
    if (!window.history.state?.lcPreso) prender();
    preso.current = true;
    const aoVoltar = () => {
      if (ignorarVolta) {
        ignorarVolta = false;
        return;
      }
      if (!preso.current) return;
      prender();
      setPerguntando(() => () => {
        preso.current = false;
        window.history.go(-2);
      });
    };
    const aoClicar = (evento: MouseEvent) => {
      const link = (evento.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || link.target === "_blank" || evento.defaultPrevented) return;
      evento.preventDefault();
      evento.stopPropagation();
      setPerguntando(() => () => {
        window.location.href = link.href;
      });
    };
    window.addEventListener("beforeunload", antesDeFechar);
    window.addEventListener("popstate", aoVoltar);
    document.addEventListener("click", aoClicar, true);
    return () => {
      ativos--;
      window.removeEventListener("beforeunload", antesDeFechar);
      window.removeEventListener("popstate", aoVoltar);
      document.removeEventListener("click", aoClicar, true);
      setPerguntando(null);
      const saindo = !preso.current;
      preso.current = false;
      // Terminou sem ninguém sair: tira a entrada extra para o voltar funcionar normal.
      // Se a página já mudou (ex.: foi para a receita salva), não mexe no histórico.
      setTimeout(() => {
        if (saindo || ativos > 0 || !window.history.state?.lcPreso) return;
        ignorarVolta = true;
        window.history.back();
      }, 0);
    };
  }, [ativo]);

  if (!perguntando) return null;
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-capa-escura/30 p-6" role="alertdialog" aria-labelledby="lc-sair-titulo">
      <div className="argila w-full max-w-xs rounded-[1.6rem] p-6 text-center">
        <div className="flex justify-center"><Cadeado tamanho={44} /></div>
        <h2 id="lc-sair-titulo" className="mt-2 font-display text-[1.4rem] font-bold">{titulo}</h2>
        <p className="mt-1.5 text-[15px] leading-snug text-tinta-suave">{texto}</p>
        <button type="button" autoFocus onClick={() => setPerguntando(null)} className="argila-botao mt-4 w-full rounded-full bg-capa py-3 font-semibold text-papel">
          Ficar e esperar
        </button>
        <button type="button" onClick={() => { const sair = perguntando; setPerguntando(null); sair(); }} className="mt-2 w-full rounded-full py-3 font-semibold text-salgado">
          Sair mesmo assim
        </button>
      </div>
    </div>
  );
}

// Faixa no pé da tela para o que roda sozinho e pode continuar na próxima visita.
export function FaixaCarregando({ texto, feito, total }: { texto: string; feito?: number; total?: number }) {
  const parte = total ? Math.max(0.08, Math.min(1, (feito ?? 0) / total)) : null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="lc-faixa argila-cor fixed inset-x-3 z-40 mx-auto flex max-w-md items-center gap-3 rounded-full bg-capa py-2.5 pr-4 pl-2.5 text-[15px] text-papel"
      style={{ bottom: "calc(env(safe-area-inset-bottom) + 0.9rem)" }}
    >
      <LivroPequeno />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{texto}</p>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded bg-white/20">
          <div
            className={`h-full rounded bg-dourado transition-[width] duration-500 ${parte === null ? "w-1/3 animate-pulse" : ""}`}
            style={parte === null ? undefined : { width: `${parte * 100}%` }}
          />
        </div>
      </div>
    </div>
  );
}

// O livrinho pulando, para esperas pequenas (faixa do pé da tela, importação em lote).
export function LivroPequeno() {
  return (
    <span className="argila-botao grid size-10 shrink-0 place-items-center rounded-full bg-dourado" aria-hidden>
      <svg viewBox="0 0 64 64" width="28" height="28" className="lc-faixa-livro">
        <path d="M6 16c10-4 20-3 26 3v34c-6-6-16-7-26-3z" fill="#fffdf8" />
        <path d="M58 16c-10-4-20-3-26 3v34c6-6 16-7 26-3z" fill="#f1e8d8" />
        <path d="M32 19v34" stroke="#3b3e54" strokeWidth="3" strokeLinecap="round" />
      </svg>
    </span>
  );
}
