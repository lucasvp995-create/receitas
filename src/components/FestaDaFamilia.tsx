"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Avatar } from "@/components/Avatar";
import { DESENHOS, sorte, useContagem } from "@/components/Celebracao";
import type { Marco } from "@/lib/dados";
import { imagemDoMarco, salvarOuCompartilhar } from "@/lib/imagemDoMarco";

// O marco que este aparelho já comemorou. Cada pessoa vê a festa uma vez (por aparelho).
const CHAVE = "festa-da-familia-marco";

type Estilo = CSSProperties & Record<`--${string}`, string>;

// Ingredientes caindo do alto, todos para dentro da panela.
function ingredientes(rodada: number) {
  return Array.from({ length: 18 }, (_, i) => {
    const s = (k: number) => sorte(rodada * 53 + i * 11 + k);
    return {
      id: `i${rodada}-${i}`,
      desenho: DESENHOS[Math.floor(s(1) * DESENHOS.length)],
      estilo: {
        "--x": `${(s(2) - 0.5) * 340}px`,
        "--fim": `${(s(3) - 0.5) * 70}px`,
        "--giro": `${(s(4) - 0.5) * 540}deg`,
        "--tam": `${38 + s(5) * 24}px`,
        animationDelay: `${(rodada === 1 ? 0.9 : 0) + i * 0.09 + s(6) * 0.15}s`,
        animationDuration: `${1.1 + s(7) * 0.5}s`,
      } as Estilo,
    };
  });
}

// Pratos de massinha da família, servidos dos lados da panela.
const PRATOS = [
  { id: "massas", lado: "esq", topo: "16%" },
  { id: "bolos", lado: "dir", topo: "12%" },
  { id: "sopas", lado: "esq", topo: "60%" },
  { id: "sucos", lado: "dir", topo: "58%" },
] as const;

export function FestaDaFamilia({ dados, recente }: { dados: Marco; recente: boolean }) {
  const [aberta, setAberta] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const [rodadas, setRodadas] = useState<number[]>([]);
  const [imagem, setImagem] = useState<Blob | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const fechouRef = useRef(false);
  const tituloRef = useRef<HTMLHeadingElement>(null);
  const contagem = useContagem(aberta ? dados.marco : 0, 1000);
  const { marco, total, proximo, daVez } = dados;
  // Quem mais pôs receitas vem primeiro na tábua.
  const familia = [...dados.familia].sort((a, b) => b.receitas - a.receitas).slice(0, 6);
  const progresso = Math.min(100, ((total - marco) / (proximo - marco)) * 100);
  const pronto = contagem === marco;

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
    }, 100);
    return () => clearInterval(espera);
  }, [marco, recente]);

  // A imagem para compartilhar fica pronta logo: o celular só abre o menu de
  // compartilhar se o toque no botão chamar o menu na hora, sem esperar.
  useEffect(() => {
    if (!aberta || !tituloRef.current) return;
    const fontes = {
      titulo: getComputedStyle(tituloRef.current).fontFamily,
      texto: getComputedStyle(document.body).fontFamily,
    };
    let vivo = true;
    imagemDoMarco(dados, fontes).then((b) => vivo && setImagem(b));
    return () => {
      vivo = false;
    };
  }, [aberta, dados]);

  useEffect(() => {
    if (pronto && aberta) navigator.vibrate?.([40, 60, 120]);
  }, [pronto, aberta]);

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

  // Cada toque joga mais ingredientes na panela.
  const maisIngredientes = () => {
    navigator.vibrate?.(20);
    setRodadas((r) => [...r.slice(-1), (r[r.length - 1] ?? 0) + 1]);
  };

  const salvar = async () => {
    if (!imagem) return;
    const resultado = await salvarOuCompartilhar(imagem, `receitas-da-familia-${marco}.png`);
    if (resultado === "baixada") setAviso("Imagem salva nos downloads.");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="festa-familia-titulo"
      className={`cozinha-fundo fixed inset-0 z-[60] overflow-x-hidden overflow-y-auto print:hidden ${saindo ? "cozinha-saindo" : ""}`}
      onClick={maisIngredientes}
    >
      <div className="relative mx-auto flex min-h-full max-w-sm flex-col items-center justify-center px-5 py-[max(1.25rem,env(safe-area-inset-top))] text-center">
        <p className="cozinha-surge caixa text-[0.7rem] tracking-[0.3em] text-capa/70" style={{ animationDelay: "0.1s" }}>
          Receitas da Família
        </p>
        <h2
          ref={tituloRef}
          id="festa-familia-titulo"
          className="relevo mt-1 font-display text-[2.5rem] leading-[0.95] font-black text-capa min-[400px]:text-[2.8rem]"
          style={{ fontVariationSettings: '"SOFT" 100' }}
        >
          <span className="sr-only">Parabéns, família! O livro chegou a {marco} receitas.</span>
          <span aria-hidden>
            {["Parabéns,", "família!"].map((palavra, p) => (
              <span key={palavra} className="block">
                {Array.from(palavra).map((letra, i) => (
                  <span key={i} className="cozinha-letra inline-block" style={{ animationDelay: `${0.2 + p * 0.3 + i * 0.04}s` }}>
                    {letra}
                  </span>
                ))}
              </span>
            ))}
          </span>
        </h2>
        <p className="cozinha-surge mt-1 font-serif text-base text-capa/80 italic" style={{ animationDelay: "0.8s" }}>
          o livro chegou a
        </p>

        {/* A panela de massinha, com o número na barriga */}
        <div className="relative mt-1 h-[15.5rem] w-full" aria-hidden>
          {PRATOS.map((prato, i) => (
            <span
              key={prato.id}
              className={`cozinha-prato absolute ${prato.lado === "esq" ? "-left-2" : "-right-2"}`}
              style={{ top: prato.topo, animationDelay: `${2.4 + i * 0.15}s, ${3.2 + i * 0.4}s` }}
            >
              <Image src={`/icones/tipos/${prato.id}.webp`} alt="" width={68} height={68} className="size-[4.25rem]" />
            </span>
          ))}

          <div className={`cozinha-panela absolute top-0 left-1/2 w-[15.5rem] ${pronto ? "cozinha-ferveu" : ""}`}>
            <Image src="/abertura.webp" alt="" width={248} height={248} priority className="cozinha-panela-foto size-[15.5rem]" />
            <div className="absolute inset-x-0 top-[57%] flex flex-col items-center">
              <span className="font-display text-[3.4rem] leading-none font-black tabular-nums text-capa" style={{ fontVariationSettings: '"SOFT" 100' }}>
                {contagem}
              </span>
              <span className="caixa text-[0.68rem] tracking-[0.25em] text-capa/75">receitas</span>
            </div>
            {pronto && (
              <span className="cozinha-carimbo caixa absolute top-[40%] -right-6 rounded-sm border-[3px] border-salgado bg-papel-claro/75 px-1.5 py-0.5 text-sm text-salgado">
                Amassava!
              </span>
            )}
          </div>

          <div className="pointer-events-none absolute top-0 left-1/2 z-10">
            {rodadas.flatMap((rodada) =>
              ingredientes(rodada).map((p) => (
                <span key={p.id} className="cozinha-ingrediente absolute" style={p.estilo}>
                  <svg viewBox="0 0 64 64" className="size-full drop-shadow-[0_3px_3px_rgb(80_50_10/0.3)]">
                    {p.desenho}
                  </svg>
                </span>
              )),
            )}
          </div>
        </div>

        {/* A família na tábua de madeira */}
        <div className="relative mt-2 w-full">
          <div className="cozinha-tabua cozinha-surge absolute inset-x-0 top-6 bottom-0 rounded-[1.4rem]" style={{ animationDelay: "2.4s" }} aria-hidden />
          <ul className="relative flex items-end justify-center gap-2 pb-2.5" aria-label="Quem escreveu o livro">
            {familia.map((pessoa, i) => (
              <li key={pessoa.id} className="cozinha-pessoa flex w-[4.7rem] flex-col items-center" style={{ animationDelay: `${2.6 + i * 0.15}s` }}>
                <span className="rounded-full bg-papel-claro p-[3px] shadow-[0_6px_10px_-6px_rgb(60_35_10/0.7)]">
                  <Avatar pessoa={pessoa} tamanho={i === 0 ? 56 : 48} />
                </span>
                <span className="mt-1 max-w-full truncate text-sm font-semibold text-papel-claro [text-shadow:0_1px_2px_rgb(60_35_10/0.5)]">
                  {pessoa.nome.split(" ")[0]}
                </span>
                <span className="caixa mt-0.5 rounded-full bg-papel-claro px-2 py-0.5 text-[0.56rem] whitespace-nowrap text-capa">
                  {pessoa.receitas} {pessoa.receitas === 1 ? "receita" : "receitas"}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Fichinha de receita */}
        <div className="cozinha-ficha cozinha-surge mt-4 w-full max-w-[19rem] rounded-md px-4 pt-3 pb-2.5 text-left text-tinta" style={{ animationDelay: "3.1s" }}>
          {daVez && (
            <p className="text-sm leading-snug">
              <span className="caixa block text-[0.6rem] text-salgado">Receita nº {marco}</span>
              <Link
                href={`/receita/${daVez.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  fechar();
                }}
                className="font-display text-base font-bold text-capa underline decoration-dourado underline-offset-2"
              >
                {daVez.titulo}
              </Link>
              {daVez.autor && <span className="font-serif text-tinta-suave italic">, de {daVez.autor.nome.split(" ")[0]}</span>}
            </p>
          )}
          <div className="mt-2 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-borda">
              <div className="cozinha-barra h-full rounded-full bg-salgado" style={{ width: `${Math.max(4, progresso)}%` }} />
            </div>
            <span className="caixa text-[0.56rem] whitespace-nowrap text-tinta-suave">Próxima fornada: {proximo}</span>
          </div>
        </div>

        <div className="cozinha-surge mt-5 flex w-full max-w-[19rem] gap-2.5" style={{ animationDelay: "3.5s" }}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              salvar();
            }}
            disabled={!imagem}
            className="argila-botao flex flex-1 items-center justify-center gap-1.5 rounded-full bg-papel-claro px-3 py-3 font-semibold whitespace-nowrap text-capa disabled:opacity-60"
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19h14" />
            </svg>
            Salvar imagem
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              fechar();
            }}
            className="argila-botao flex-1 rounded-full bg-capa px-4 py-3 font-display text-lg font-black text-papel hover:bg-capa-escura"
          >
            Amassava!
          </button>
        </div>
        <p className="cozinha-surge mt-2 text-[0.7rem] text-capa/60" style={{ animationDelay: "3.8s" }} role="status">
          {aviso ?? "Toque na tela para jogar mais ingredientes na panela"}
        </p>
      </div>
    </div>
  );
}
