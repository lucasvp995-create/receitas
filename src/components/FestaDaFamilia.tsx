"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Avatar } from "@/components/Avatar";
import { CONFETES, DESENHOS, sorte, useContagem } from "@/components/Celebracao";
import type { Marco } from "@/lib/dados";

// O marco que este aparelho já comemorou. Cada pessoa vê a festa uma vez (por aparelho).
const CHAVE = "festa-da-familia-marco";

const PARABENS = "PARABÉNS,";
const FAMILIA = "FAMÍLIA!";

type Estilo = CSSProperties & Record<`--${string}`, string>;

// Chuva de confete caindo do alto da tela.
function chuva(rodada: number) {
  return Array.from({ length: 70 }, (_, i) => {
    const s = (k: number) => sorte(rodada * 53 + i * 11 + k);
    return {
      id: `c${rodada}-${i}`,
      cor: CONFETES[i % CONFETES.length],
      redonda: i % 4 === 0,
      estilo: {
        left: `${s(1) * 100}%`,
        "--tam": `${7 + s(2) * 8}px`,
        "--balanço": `${(s(3) - 0.5) * 120}px`,
        "--giro": `${(s(4) - 0.5) * 1440}deg`,
        animationDelay: `${(rodada === 1 ? 0.3 : 0) + s(5) * 2.4}s`,
        animationDuration: `${2.6 + s(6) * 2}s`,
      } as Estilo,
    };
  });
}

// Fogos: cada estouro solta faíscas num círculo, num ponto do céu.
function fogos(rodada: number) {
  return Array.from({ length: 5 }, (_, f) => {
    const s = (k: number) => sorte(rodada * 31 + f * 17 + k);
    const cor = CONFETES[Math.floor(s(1) * 4)];
    return {
      id: `f${rodada}-${f}`,
      estilo: {
        left: `${12 + s(2) * 76}%`,
        top: `${8 + s(3) * 30}%`,
        animationDelay: `${(rodada === 1 ? 1.2 : 0) + f * 0.55 + s(4) * 0.2}s`,
      } as Estilo,
      faiscas: Array.from({ length: 14 }, (_, i) => {
        const angulo = (i / 14) * Math.PI * 2;
        const forca = 55 + s(5 + i) * 35;
        return {
          id: i,
          estilo: {
            background: i % 3 === 0 ? "#fbf6ec" : cor,
            color: cor,
            "--dx": `${Math.cos(angulo) * forca}px`,
            "--dy": `${Math.sin(angulo) * forca}px`,
          } as Estilo,
        };
      }),
    };
  });
}

// Ingredientes e avatares voando a partir da medalha.
function explosao(rodada: number) {
  return Array.from({ length: 22 }, (_, i) => {
    const s = (k: number) => sorte(rodada * 101 + i * 7 + k);
    const angulo = -Math.PI / 2 + (s(1) - 0.5) * Math.PI * 1.7;
    const forca = 160 + s(2) * 240;
    return {
      id: `e${rodada}-${i}`,
      desenho: DESENHOS[Math.floor(s(3) * DESENHOS.length)],
      estilo: {
        "--dx": `${Math.cos(angulo) * forca * 1.3}px`,
        "--dy": `${Math.sin(angulo) * forca}px`,
        "--giro": `${(s(4) - 0.5) * 900}deg`,
        "--tam": `${38 + s(5) * 30}px`,
        animationDelay: `${(rodada === 1 ? 2.1 : 0) + s(6) * 0.2}s`,
        animationDuration: `${2.2 + s(7) * 1.2}s`,
      } as Estilo,
    };
  });
}

function ordinal(n: number) {
  return `${n}ª`;
}

export function FestaDaFamilia({ dados, recente }: { dados: Marco; recente: boolean }) {
  const [aberta, setAberta] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const [rodadas, setRodadas] = useState<number[]>([]);
  const fechouRef = useRef(false);
  const contagem = useContagem(aberta ? dados.marco : 0, 900);
  const { marco, total, proximo, daVez } = dados;
  // Quem mais pôs receitas aparece no meio do pódio.
  const familia = [...dados.familia].sort((a, b) => b.receitas - a.receitas).slice(0, 6);
  const progresso = Math.min(100, ((total - marco) / (proximo - marco)) * 100);

  // Decide se a festa abre: marco novo para este aparelho, ou ?festa=1 para ver de novo.
  useEffect(() => {
    const url = new URL(window.location.href);
    const pedida = url.searchParams.get("festa") === "1";
    const visto = Number(localStorage.getItem(CHAVE) ?? 0);
    // Logo depois de salvar uma receita a festa pessoal vem primeiro; a da família espera a próxima visita.
    if (!pedida && (url.searchParams.get("nova") === "1" || !recente || visto >= marco)) return;

    // Espera a tela de abertura do app sair antes de começar.
    let tentativas = 0;
    const espera = setInterval(() => {
      if (document.querySelector(".abertura") && tentativas++ < 30) return;
      clearInterval(espera);
      setAberta(true);
      setRodadas([1]);
      navigator.vibrate?.([40, 80, 40, 80, 40, 120, 200]);
    }, 100);
    return () => clearInterval(espera);
  }, [marco, recente]);

  const fechar = useCallback(() => {
    if (fechouRef.current) return;
    fechouRef.current = true;
    localStorage.setItem(CHAVE, String(marco));
    setSaindo(true);
    setTimeout(() => setAberta(false), 450);
    const url = new URL(window.location.href);
    if (url.searchParams.has("festa")) {
      url.searchParams.delete("festa");
      window.history.replaceState(window.history.state, "", url);
    }
  }, [marco]);

  useEffect(() => {
    if (!aberta) return;
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && fechar();
    window.addEventListener("keydown", tecla);
    return () => {
      document.body.style.overflow = anterior;
      window.removeEventListener("keydown", tecla);
    };
  }, [aberta, fechar]);

  if (!aberta) return null;

  const maisFesta = () => {
    navigator.vibrate?.(30);
    setRodadas((r) => [...r.slice(-1), (r[r.length - 1] ?? 0) + 1]);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="festa-familia-titulo"
      className={`festa-fundo festa-familia fixed inset-0 z-[60] overflow-x-hidden overflow-y-auto print:hidden ${saindo ? "festa-saindo" : ""}`}
      onClick={maisFesta}
    >
      <div className="festa-raios pointer-events-none absolute top-[38%] left-1/2 size-[170vmax]" aria-hidden />

      {/* Fogos e chuva de confete */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        {rodadas.flatMap((rodada) =>
          fogos(rodada).map((fogo) => (
            <span key={fogo.id} className="festa-fogo absolute" style={fogo.estilo}>
              {fogo.faiscas.map((f) => (
                <span key={f.id} className="festa-faisca absolute" style={f.estilo} />
              ))}
            </span>
          )),
        )}
        {rodadas.flatMap((rodada) =>
          chuva(rodada).map((c) => (
            <span
              key={c.id}
              className={`festa-confete absolute top-0 ${c.redonda ? "rounded-full" : "rounded-[2px]"}`}
              style={{ ...c.estilo, background: c.cor }}
            />
          )),
        )}
      </div>

      <div className="relative mx-auto flex min-h-full max-w-sm flex-col items-center justify-center px-5 py-[max(1.25rem,env(safe-area-inset-top))] text-center">
        <p className="festa-surge caixa text-[0.72rem] tracking-[0.3em] text-papel/70" style={{ animationDelay: "0.2s" }}>
          Receitas da Família
        </p>

        <h2 id="festa-familia-titulo" className="mt-2 font-display leading-[0.95] font-black text-dourado" style={{ fontVariationSettings: '"SOFT" 100' }}>
          <span className="sr-only">
            Parabéns, família! O livro chegou a {marco} receitas.
          </span>
          {[PARABENS, FAMILIA].map((palavra, p) => (
            <span key={palavra} className="block text-[2.3rem] min-[400px]:text-[2.7rem]" aria-hidden>
              {Array.from(palavra).map((letra, i) => (
                <span
                  key={i}
                  className="festa-letra inline-block"
                  style={{ animationDelay: `${0.35 + p * 0.35 + i * 0.05}s, ${1.6 + i * 0.08}s` }}
                >
                  {letra}
                </span>
              ))}
            </span>
          ))}
        </h2>

        <p className="festa-surge mt-2 font-serif text-base text-papel/85 italic" style={{ animationDelay: "1.1s" }}>
          o livro chegou a
        </p>

        {/* Medalha de massinha com o número */}
        <div className="festa-medalha relative mt-3" aria-hidden>
          <span className="festa-fita festa-fita-esq" />
          <span className="festa-fita festa-fita-dir" />
          <div className="festa-medalha-disco relative flex size-36 flex-col items-center justify-center rounded-full">
            <span className="festa-numero-grande font-display text-[3.9rem] leading-none font-black tabular-nums text-capa-escura" key={contagem === marco ? "fim" : "contando"}>
              {contagem}
            </span>
            <span className="caixa -mt-0.5 text-[0.78rem] tracking-[0.25em] text-capa-escura/80">receitas</span>
          </div>
          {/* Ingredientes saem da medalha */}
          <div className="pointer-events-none absolute top-1/2 left-1/2 z-20">
            {rodadas.flatMap((rodada) =>
              explosao(rodada).map((p) => (
                <span key={p.id} className="festa-peca absolute" style={p.estilo}>
                  <svg viewBox="0 0 64 64" className="size-full drop-shadow-[0_4px_6px_rgb(0_0_0/0.25)]">
                    {p.desenho}
                  </svg>
                </span>
              )),
            )}
          </div>
        </div>

        {/* A família em fila, cada um com quantas receitas pôs */}
        <ul className="mt-7 flex items-end justify-center gap-2" aria-label="Quem escreveu o livro">
          {familia.map((pessoa, i) => (
            <li
              key={pessoa.id}
              className="festa-pessoa flex w-[4.9rem] flex-col items-center"
              style={{ animationDelay: `${2.3 + i * 0.18}s, ${3.2 + i * 0.3}s` }}
            >
              <span className="festa-avatar rounded-full p-[3px]">
                <Avatar pessoa={pessoa} tamanho={i === 0 ? 58 : 48} />
              </span>
              <span className="mt-1.5 max-w-full truncate text-sm font-semibold text-papel">{pessoa.nome.split(" ")[0]}</span>
              <span className="caixa mt-0.5 rounded-full bg-papel/15 px-2 py-0.5 text-[0.56rem] whitespace-nowrap text-dourado">
                {pessoa.receitas} {pessoa.receitas === 1 ? "receita" : "receitas"}
              </span>
            </li>
          ))}
        </ul>

        {daVez && (
          <p className="festa-surge mt-4 text-sm text-papel/80" style={{ animationDelay: "3.2s" }}>
            A {ordinal(marco)} receita foi{" "}
            <Link href={`/receita/${daVez.id}`} onClick={fechar} className="font-semibold text-papel underline decoration-dourado underline-offset-2">
              {daVez.titulo}
            </Link>
            {daVez.autor && <>, de {daVez.autor.nome.split(" ")[0]}</>}.
          </p>
        )}

        <div className="festa-surge mt-4 w-full max-w-[16rem]" style={{ animationDelay: "3.4s" }}>
          <div className="h-2 overflow-hidden rounded-full bg-papel/15">
            <div className="festa-barra h-full rounded-full bg-dourado" style={{ width: `${Math.max(4, progresso)}%` }} />
          </div>
          <p className="caixa mt-1.5 text-[0.62rem] text-papel/60">
            Já são {total} · próxima parada: {proximo}
          </p>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            fechar();
          }}
          className="festa-surge argila-botao mt-5 rounded-full bg-dourado px-8 py-3 font-display text-xl font-black text-capa-escura hover:brightness-105"
          style={{ animationDelay: "3.7s" }}
        >
          Amassava!
        </button>
        <p className="festa-surge mt-2 text-[0.7rem] text-papel/50" style={{ animationDelay: "4s" }}>
          Toque na tela para mais confete
        </p>
      </div>
    </div>
  );
}
