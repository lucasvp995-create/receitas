"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { GradeReceitas } from "@/components/CartaoReceita";
import { Icone } from "@/components/Icone";
import type { ReceitaDoCapitulo } from "@/lib/dados";
import { bandeira, semAcento, type Secao } from "@/lib/livro";
import { TIPOS, tipoEfetivo } from "@/lib/tipos";

const ANEL = { salgado: "ring-salgado", doce: "ring-doce", bebidas: "ring-bebidas" };

export type Ordem = "az" | "novas" | "amassadas";
const ORDENS: { valor: Ordem; nome: string }[] = [
  { valor: "az", nome: "A–Z" },
  { valor: "novas", nome: "Mais novas" },
  { valor: "amassadas", nome: "Mais Amassava!" },
];

// O capítulo como no iFood: tipos em bolinhas, países em fichas, busca e cartões com foto.
export function NavegarCapitulo({
  secao,
  receitas,
  inicial,
}: {
  secao: Secao;
  receitas: ReceitaDoCapitulo[];
  inicial?: { tipo?: string | null; pais?: string | null; busca?: string; ordem?: Ordem };
}) {
  const [tipo, setTipo] = useState<string | null>(inicial?.tipo ?? null);
  const [pais, setPais] = useState<string | null>(inicial?.pais ?? null);
  const [busca, setBusca] = useState(inicial?.busca ?? "");
  const [ordem, setOrdem] = useState<Ordem>(inicial?.ordem ?? "az");

  const comTipo = useMemo(
    () => receitas.map((r) => ({ ...r, tipo: tipoEfetivo(secao, r.tipo, r.categoria) })),
    [receitas, secao],
  );

  // Os filtros ficam no endereço: voltar de uma receita devolve a mesma lista.
  useEffect(() => {
    const url = new URL(window.location.href);
    const marcar = (nome: string, valor: string | null) =>
      valor ? url.searchParams.set(nome, valor) : url.searchParams.delete(nome);
    marcar("tipo", tipo);
    marcar("pais", pais);
    marcar("busca", busca.trim() || null);
    marcar("ordem", ordem === "az" ? null : ordem);
    window.history.replaceState(window.history.state, "", url);
  }, [tipo, pais, busca, ordem]);

  // Só aparecem os tipos que têm receita.
  const tipos = TIPOS[secao]
    .map((t) => ({ ...t, quantidade: comTipo.filter((r) => r.tipo === t.id).length }))
    .filter((t) => t.quantidade > 0);

  // Os países contam só dentro do tipo escolhido, para Massas + Itália fazer sentido.
  const doTipo = tipo ? comTipo.filter((r) => r.tipo === tipo) : comTipo;
  const paises = Object.entries(
    doTipo.reduce<Record<string, number>>((acc, r) => ({ ...acc, [r.pais]: (acc[r.pais] ?? 0) + 1 }), {}),
  ).sort(([a, x], [b, y]) => y - x || a.localeCompare(b, "pt-BR"));

  const termo = semAcento(busca.trim());
  const visiveis = doTipo
    .filter((r) => !pais || r.pais === pais)
    .filter((r) => !termo || semAcento(r.titulo).includes(termo) || semAcento(r.texto_busca ?? "").includes(termo))
    .sort((a, b) =>
      ordem === "novas"
        ? b.criado_em.localeCompare(a.criado_em)
        : ordem === "amassadas"
          ? b.amassavas - a.amassavas || a.titulo.localeCompare(b.titulo, "pt-BR")
          : a.titulo.localeCompare(b.titulo, "pt-BR"),
    );

  const chip = (ativo: boolean) =>
    `shrink-0 rounded-full border px-3 py-1.5 text-sm transition ${
      ativo ? "border-capa bg-capa text-papel" : "border-borda bg-papel-claro hover:border-tinta-suave"
    }`;

  const nomeDoTipo = TIPOS[secao].find((t) => t.id === tipo)?.nome;

  return (
    <div>
      <label className="argila relative mt-5 flex items-center gap-2 rounded-full px-4 py-2.5">
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-tinta-suave" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" strokeLinecap="round" />
        </svg>
        <span className="sr-only">Buscar neste capítulo</span>
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar receita ou ingrediente"
          className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-tinta-suave/70"
        />
      </label>

      {tipos.length > 0 && (
        <nav aria-label="Tipos" className="relative -mx-4 mt-4 flex gap-3 overflow-x-auto px-4 pb-2 pt-1.5 [scrollbar-width:none]">
          <BotaoTipo nome="Todos" ativo={!tipo} anel={ANEL[secao]} onClick={() => setTipo(null)} quantidade={receitas.length}>
            <Icone nome={secao} tamanho={52} className="drop-shadow-none" />
          </BotaoTipo>
          {tipos.map((t) => (
            <BotaoTipo
              key={t.id}
              nome={t.nome}
              ativo={tipo === t.id}
              anel={ANEL[secao]}
              quantidade={t.quantidade}
              onClick={() => {
                setTipo(tipo === t.id ? null : t.id);
                setPais(null);
              }}
            >
              {t.icone ? (
                <Image src={`/icones/tipos/${t.id}.webp`} alt="" width={54} height={54} className="h-[3.4rem] w-[3.4rem]" />
              ) : (
                <span className="text-[1.9rem] leading-none">{t.provisorio}</span>
              )}
            </BotaoTipo>
          ))}
        </nav>
      )}

      {paises.length > 1 && (
        <nav aria-label="Países" className="relative -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
          <button type="button" onClick={() => setPais(null)} className={chip(!pais)}>
            🌍 Todos
          </button>
          {paises.map(([nome, quantidade]) => (
            <button key={nome} type="button" onClick={() => setPais(pais === nome ? null : nome)} className={chip(nome === pais)}>
              {bandeira(nome)} {nome} <span className="opacity-70">{quantidade}</span>
            </button>
          ))}
        </nav>
      )}

      <div className="mt-4 flex items-center gap-3">
        <p className="caixa min-w-0 flex-1 truncate text-xs text-tinta-suave">
          {visiveis.length} {visiveis.length === 1 ? "receita" : "receitas"}
          {nomeDoTipo ? ` · ${nomeDoTipo}` : ""}
          {pais ? ` · ${pais}` : ""}
        </p>
        <label className="flex items-center gap-1 text-sm text-tinta-suave">
          <span className="sr-only">Ordem</span>
          <select
            value={ordem}
            onChange={(e) => setOrdem(e.target.value as Ordem)}
            className="w-auto rounded-full border border-borda bg-papel-claro px-3 py-1.5 text-sm text-tinta"
          >
            {ORDENS.map((o) => (
              <option key={o.valor} value={o.valor}>{o.nome}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-3">
        {visiveis.length > 0 ? (
          <GradeReceitas receitas={visiveis} />
        ) : (
          <div className="argila rounded-[1.75rem] p-8 text-center">
            <p className="text-tinta-suave">Nada por aqui com esses filtros.</p>
            <button
              type="button"
              onClick={() => {
                setTipo(null);
                setPais(null);
                setBusca("");
              }}
              className="mt-4 inline-block rounded-full argila-botao bg-capa px-5 py-2.5 font-semibold text-papel hover:bg-capa-escura"
            >
              Ver todas
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function BotaoTipo({
  nome,
  ativo,
  anel,
  quantidade,
  onClick,
  children,
}: {
  nome: string;
  ativo: boolean;
  anel: string;
  quantidade: number;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} aria-pressed={ativo} className="group flex w-[4.6rem] shrink-0 flex-col items-center gap-1.5">
      <span
        className={`argila flex h-[4.2rem] w-[4.2rem] items-center justify-center rounded-full transition group-active:translate-y-px ${
          ativo ? `ring-[3px] ${anel} ring-offset-2 ring-offset-papel` : ""
        }`}
      >
        {children}
      </span>
      <span className={`text-center text-[0.78rem] leading-tight ${ativo ? "font-semibold text-tinta" : "text-tinta-suave"}`}>
        {nome}
        <span className="sr-only"> ({quantidade})</span>
      </span>
    </button>
  );
}

