"use client";

import Image from "next/image";
import { FiqueNestaTela, LivroPequeno, useSegurarSaida } from "@/components/Carregando";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { conferirParecidas, guardarReceitaDoDocumento } from "@/lib/acoes";
import type { ReceitaDoDocumento } from "@/lib/documentoGrande";
import { emBase64, reduzirFoto } from "@/lib/fotos";
import { acharParecidas, type Parecida } from "@/lib/parecidas";

// Um documento com muitas receitas (o livro da família no Word): a pessoa vê a lista,
// tira as que já estão no livro ou se repetem, e o app guarda uma por uma.

// Cerca de US$ 0,035 por receita lida pela IA (Claude Opus 5.5, ~3 mil tokens de entrada
// e ~1,2 mil de saída). A foto ilustrativa, quando falta foto, custa menos de US$ 0,005.
const CUSTO_POR_RECEITA = 0.035;
const AO_MESMO_TEMPO = 2;

type Estado = "esperando" | "lendo" | "pronta" | "erro";
type Item = ReceitaDoDocumento & {
  previa: string | null;
  noLivro: Parecida[];
  noDocumento: string | null;
  marcada: boolean;
  estado: Estado;
  salvas: { id: string; titulo: string }[];
  erro: string | null;
};

function dolares(valor: number) {
  return `US$ ${valor.toFixed(2).replace(".", ",")}`;
}

export function ImportarLote({
  receitas,
  aoVoltar,
}: {
  membroId?: string;
  receitas: ReceitaDoDocumento[];
  aoVoltar: () => void;
}) {
  const inicial = useMemo<Item[]>(
    () =>
      receitas.map((receita, indice) => {
        const antes = receitas.slice(0, indice).map((outra, j) => ({ id: String(j), titulo: outra.titulo, ingredientes: outra.ingredientes }));
        const repetida = acharParecidas(receita, antes, 1)[0];
        return {
          ...receita,
          previa: receita.fotos[0] ? URL.createObjectURL(receita.fotos[0]) : null,
          noLivro: [],
          noDocumento: repetida?.titulo ?? null,
          marcada: !repetida,
          estado: "esperando",
          salvas: [],
          erro: null,
        };
      }),
    [receitas],
  );
  const [itens, setItens] = useState(inicial);
  const [conferido, setConferido] = useState(false);
  const [rodando, setRodando] = useState(false);

  // Quais já estão no livro: essas começam desmarcadas, e a pessoa decide.
  useEffect(() => {
    let ativo = true;
    conferirParecidas(receitas.map(({ titulo, ingredientes }) => ({ titulo, ingredientes })))
      .then((achadas) => {
        if (!ativo) return;
        setItens((atuais) =>
          atuais.map((item, indice) =>
            achadas[indice]?.length ? { ...item, noLivro: achadas[indice], marcada: false } : item,
          ),
        );
      })
      .catch(() => {})
      .finally(() => ativo && setConferido(true));
    return () => {
      ativo = false;
    };
  }, [receitas]);

  function mudar(indice: number, mudanca: Partial<Item>) {
    setItens((atuais) => atuais.map((item, i) => (i === indice ? { ...item, ...mudanca } : item)));
  }

  async function importar(indice: number) {
    const item = itens[indice];
    mudar(indice, { estado: "lendo", erro: null });
    try {
      // As fotos da receita vão reduzidas; a IA escolhe a que mostra o prato pronto.
      const fotos = (
        await Promise.all(item.fotos.slice(0, 4).map((foto) => reduzirFoto(foto, 1200).then(emBase64).catch(() => "")))
      ).filter(Boolean);
      const resultado = await guardarReceitaDoDocumento({ texto: item.texto, link: item.link, fotos });
      if ("erro" in resultado) mudar(indice, { estado: "erro", erro: resultado.erro });
      else mudar(indice, { estado: "pronta", salvas: resultado.salvas });
    } catch {
      mudar(indice, { estado: "erro", erro: "A conexão caiu. Tente de novo." });
    }
  }

  async function importarMarcadas() {
    setRodando(true);
    const fila = itens.flatMap((item, indice) => (item.marcada && item.estado !== "pronta" ? [indice] : []));
    // Mantém a tela acesa: são alguns minutos.
    const trava = await navigator.wakeLock?.request("screen").catch(() => null);
    await Promise.all(
      Array.from({ length: AO_MESMO_TEMPO }, async () => {
        for (let proximo = fila.shift(); proximo !== undefined; proximo = fila.shift()) await importar(proximo);
      }),
    );
    await trava?.release().catch(() => {});
    setRodando(false);
  }

  const marcadas = itens.filter((item) => item.marcada);
  const comFoto = itens.filter((item) => item.fotos.length).length;
  const prontas = itens.filter((item) => item.estado === "pronta");
  const comErro = itens.filter((item) => item.estado === "erro");
  const dialogoSair = useSegurarSaida(rodando, {
    titulo: "Ainda estou guardando",
    texto: "Se sair agora, a importação para no meio. As receitas que já estão no livro ficam.",
  });
  const terminou = !rodando && prontas.length > 0 && prontas.length + comErro.length >= marcadas.length;
  const faltam = marcadas.filter((item) => item.estado !== "pronta").length;

  return (
    <div>
      <h1 className="caixa text-2xl text-salgado">{terminou ? "Pronto!" : "Importar o documento"}</h1>
      <p className="mt-2 text-tinta-suave">
        {terminou
          ? `${prontas.reduce((total, item) => total + item.salvas.length, 0)} receitas entraram no livro.`
          : `Achei ${itens.length} receitas, ${comFoto} com foto. As sem foto ganham a foto do link ou uma foto ilustrativa do prato.`}
      </p>

      {!rodando && !terminou && (
        <p className="mt-4 rounded-lg border-l-4 border-dourado bg-dourado/10 px-4 py-3 text-sm leading-relaxed">
          As que já estão no livro ou se repetem neste documento começam desmarcadas: veja e decida se descarta ou adiciona
          mesmo assim. A IA passa cada uma para o português do Brasil e para o jeito do livro.
        </p>
      )}

      <ul className="mt-5 divide-y divide-borda/70 rounded-lg border border-borda bg-papel-claro">
        {itens.map((item, indice) => {
          const aviso = item.noLivro.length
            ? `${item.noLivro[0].tipo === "igual" ? "Já está no livro" : "Parecida com"}: `
            : item.noDocumento
              ? `Parecida com outra deste documento: ${item.noDocumento}`
              : null;
          return (
            <li key={indice} className="flex items-center gap-3 px-3 py-2.5">
              <input
                type="checkbox"
                checked={item.marcada}
                disabled={rodando || item.estado === "pronta"}
                onChange={(evento) => mudar(indice, { marcada: evento.target.checked })}
                aria-label={`Importar ${item.titulo}`}
                className="size-5 shrink-0 accent-[var(--color-capa)]"
              />
              <div className="relative size-12 shrink-0 overflow-hidden rounded-md border border-borda bg-papel-escuro">
                {item.previa && <Image src={item.previa} alt="" fill sizes="48px" className="object-cover" unoptimized />}
              </div>
              <div className="min-w-0 flex-1">
                {item.estado === "pronta" && item.salvas[0] ? (
                  <Link href={`/receita/${item.salvas[0].id}`} className="font-semibold leading-snug underline">
                    {item.salvas.map((salva) => salva.titulo).join(", ")}
                  </Link>
                ) : (
                  <p className="font-semibold leading-snug">{item.titulo}</p>
                )}
                {aviso && item.estado !== "pronta" && (
                  <p className="text-sm text-doce">
                    {aviso}
                    {item.noLivro.map((parecida, j) => (
                      <span key={parecida.id}>
                        {j > 0 && ", "}
                        <Link href={`/receita/${parecida.id}`} target="_blank" className="underline">
                          {parecida.titulo}
                        </Link>
                      </span>
                    ))}
                  </p>
                )}
                {item.erro && <p className="text-sm text-salgado">{item.erro}</p>}
              </div>
              <span className="shrink-0 text-sm text-tinta-suave" aria-live="polite">
                {item.estado === "lendo" ? "Lendo…" : item.estado === "pronta" ? "✓ No livro" : item.estado === "erro" ? "Falhou" : ""}
              </span>
            </li>
          );
        })}
      </ul>

      {dialogoSair}
      <div className="sticky bottom-0 mt-5 border-t border-borda bg-papel/95 py-4 backdrop-blur">
        {rodando ? (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <LivroPequeno />
              <div className="min-w-0 flex-1">
                <p className="font-semibold" aria-live="polite">
                  Guardando… {prontas.length} de {marcadas.length}
                </p>
                <div className="mt-1.5 h-2 overflow-hidden rounded bg-papel-escuro">
                  <div
                    className="h-full rounded bg-dourado transition-[width] duration-500"
                    style={{ width: `${Math.max(6, (prontas.length / Math.max(1, marcadas.length)) * 100)}%` }}
                  />
                </div>
              </div>
            </div>
            <FiqueNestaTela texto="Se sair ou trocar de app, a importação para no meio. As que já estão no livro ficam." />
          </div>
        ) : terminou && faltam === 0 ? (
          <Link href="/" className="inline-block rounded-full argila-botao bg-capa px-6 py-3 font-semibold text-papel hover:bg-capa-escura">
            Ver o livro
          </Link>
        ) : (
          <>
            <p className="mb-3 text-sm text-tinta-suave">
              {faltam} {faltam === 1 ? "receita marcada" : "receitas marcadas"} · custo da IA perto de {dolares(faltam * CUSTO_POR_RECEITA)}
              {!conferido && " · conferindo o livro…"}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={importarMarcadas}
                disabled={faltam === 0 || !conferido}
                className="rounded-full argila-botao bg-capa px-6 py-3 font-semibold text-papel hover:bg-capa-escura disabled:opacity-60"
              >
                {comErro.length && prontas.length ? `Tentar de novo (${faltam})` : `Guardar ${faltam} no livro`}
              </button>
              <button type="button" onClick={aoVoltar} className="rounded-full px-4 py-3 text-tinta-suave hover:bg-papel-escuro">
                Voltar
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
