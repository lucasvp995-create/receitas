"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { porNaLista, trocarIngrediente, type ResultadoTrocar } from "@/lib/acoes";
import { eSubtitulo } from "@/lib/livro";
import { guardarRegiao, regiaoDoAparelho, REGIOES, type Regiao } from "@/lib/regiao";
import { escalarLinha, formatarQuantidade } from "@/lib/porcoes";

const COR = { salgado: "text-salgado", doce: "text-doce", bebidas: "text-bebidas" };
const FUNDO = { salgado: "bg-salgado border-salgado", doce: "bg-doce border-doce", bebidas: "bg-bebidas border-bebidas" };
// Sem o número de porções, ajustamos a receita inteira: metade, o dobro…
const MULTIPLOS = [0.5, 1, 1.5, 2, 3, 4];

// Ingredientes em colunas separadas por fios duplos, com as quantidades ajustáveis
// ao número de pessoas. Toque num item para riscá-lo enquanto cozinha.
export function ListaIngredientes({
  ingredientes,
  secao,
  porcoes,
  receitaId,
  titulo,
  trocas = {},
  aoTrocar,
}: {
  ingredientes: string[];
  secao: keyof typeof COR;
  porcoes: number | null;
  receitaId: string;
  titulo: string;
  // Trocas que a pessoa escolheu (índice → linha nova). Só valem na tela dela.
  trocas?: Record<number, string>;
  aoTrocar?: (indice: number, linha: string | null) => void;
}) {
  const [naLista, setNaLista] = useState(false);
  const [pondo, iniciar] = useTransition();
  const [riscados, setRiscados] = useState<Set<number>>(new Set());
  const [pessoas, setPessoas] = useState(porcoes ?? 1);
  const [multiplo, setMultiplo] = useState(1);
  const fator = porcoes ? pessoas / porcoes : MULTIPLOS[multiplo];
  const [aberta, setAberta] = useState<number | null>(null);
  // Respostas por "ingrediente:região", para não perguntar de novo ao trocar de país.
  const [respostas, setRespostas] = useState<Record<string, ResultadoTrocar | "pensando">>({});
  const [regiao, setRegiao] = useState<Regiao>("brasil");
  // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage só existe no navegador
  useEffect(() => setRegiao(regiaoDoAparelho()), []);
  const linhaDe = (indice: number) => trocas[indice] ?? ingredientes[indice];
  const colunas = ingredientes.length > 10 ? "sm:columns-3" : ingredientes.length > 4 ? "sm:columns-2" : "";

  function alternar(indice: number) {
    setRiscados((atual) => {
      const novo = new Set(atual);
      if (novo.has(indice)) novo.delete(indice);
      else novo.add(indice);
      return novo;
    });
  }

  function abrirTroca(indice: number) {
    if (aberta === indice) {
      setAberta(null);
      return;
    }
    setAberta(indice);
    buscarSeFaltar(indice, regiao);
  }

  function buscarSeFaltar(indice: number, onde: Regiao) {
    const atual = respostas[`${indice}:${onde}`];
    if (atual === "pensando" || (atual && "trocas" in atual)) return;
    buscarTrocas(indice, onde);
  }

  function buscarTrocas(indice: number, onde: Regiao) {
    const chave = `${indice}:${onde}`;
    setRespostas((r) => ({ ...r, [chave]: "pensando" }));
    trocarIngrediente(receitaId, indice, onde)
      .catch(() => ({ erro: "Não consegui pensar em trocas agora. Tente de novo." }))
      .then((resultado) => setRespostas((r) => ({ ...r, [chave]: resultado })));
  }

  function mudarRegiao(indice: number, onde: Regiao) {
    setRegiao(onde);
    guardarRegiao(onde);
    buscarSeFaltar(indice, onde);
  }

  const rotulo = porcoes
    ? `${pessoas} ${pessoas === 1 ? "porção" : "porções"}`
    : fator === 1 ? "Receita inteira" : fator === 0.5 ? "Meia receita" : `${formatarQuantidade(fator)}× a receita`;
  const podeMenos = porcoes ? pessoas > 1 : multiplo > 0;
  const podeMais = porcoes ? pessoas < 99 : multiplo < MULTIPLOS.length - 1;
  const passo = (delta: number) =>
    porcoes ? setPessoas((atual) => atual + delta) : setMultiplo((atual) => atual + delta);
  const botao = `grid size-8 place-items-center rounded-full text-lg leading-none hover:bg-papel-escuro disabled:opacity-30`;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className={`caixa text-xs ${COR[secao]}`}>Ingredientes</h2>
          <p className="mt-1 text-xs text-tinta-suave print:hidden">
            {riscados.size ? `${riscados.size} de ${ingredientes.filter((l) => !eSubtitulo(l)).length} separados` : "Toque para marcar o que já separou"}
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-full bg-papel-escuro/70 p-1 shadow-[inset_0_2px_4px_rgb(59_62_84/0.15)] print:hidden" role="group" aria-label="Ajustar porções">
          <button type="button" onClick={() => passo(-1)} disabled={!podeMenos} className={botao} aria-label="Menos">−</button>
          <span className="caixa min-w-28 text-center text-xs" aria-live="polite">{rotulo}</span>
          <button type="button" onClick={() => passo(1)} disabled={!podeMais} className={botao} aria-label="Mais">+</button>
        </div>
      </div>

      <ul
        className={`gap-12 ${colunas}`}
        style={{ columnRule: `3px double var(--color-${secao})` }}
      >
        {ingredientes.map((linha, indice) =>
          eSubtitulo(linha) ? (
            <li key={indice} className={`caixa break-after-avoid pt-3 pb-1 text-xs first:pt-0 ${COR[secao]}`}>
              {linha.replace(/:\s*$/, "")}
            </li>
          ) : (
            <li key={indice} className="break-inside-avoid">
              <div className="flex items-start gap-1">
              <button
                type="button"
                onClick={() => alternar(indice)}
                aria-pressed={riscados.has(indice)}
                className={`flex min-w-0 flex-1 items-start gap-2.5 py-1.5 text-left leading-snug font-semibold transition ${
                  riscados.has(indice) ? "text-tinta-suave/60 line-through" : ""
                }`}
              >
                <span
                  aria-hidden
                  className={`mt-px grid size-[1.1rem] shrink-0 place-items-center rounded-full border-2 transition print:hidden ${
                    riscados.has(indice) ? `border-current ${FUNDO[secao]} text-papel` : "border-borda"
                  }`}
                >
                  {riscados.has(indice) && (
                    <svg viewBox="0 0 12 12" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m2.5 6.2 2.3 2.3 4.7-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  )}
                </span>
                <span>
                {escalarLinha(linhaDe(indice), fator).map((pedaco, posicao) =>
                  pedaco.mudou ? (
                    <span key={posicao} className={COR[secao]}>{pedaco.texto}</span>
                  ) : (
                    pedaco.texto
                  ),
                )}
                </span>
              </button>
              {aoTrocar && (
                <button
                  type="button"
                  onClick={() => abrirTroca(indice)}
                  aria-expanded={aberta === indice}
                  aria-label={`Trocar ${linha}`}
                  title="Trocar ingrediente"
                  className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-full text-tinta-suave/70 transition hover:bg-papel-escuro hover:text-tinta print:hidden ${
                    aberta === indice ? `bg-papel-escuro ${COR[secao]}` : ""
                  }`}
                >
                  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5" />
                  </svg>
                </button>
              )}
              </div>
              {trocas[indice] && (
                <p className="mb-1 ml-7 text-xs text-tinta-suave print:hidden">
                  No lugar de <span className="italic">{linha}</span>.{" "}
                  <button type="button" onClick={() => aoTrocar?.(indice, null)} className="underline hover:text-tinta">
                    Desfazer
                  </button>
                </p>
              )}
              {aberta === indice && (
                <PainelTroca
                  resposta={respostas[`${indice}:${regiao}`]}
                  secao={secao}
                  regiao={regiao}
                  aoMudarRegiao={(onde) => mudarRegiao(indice, onde)}
                  escolhida={trocas[indice]}
                  aoEscolher={(nova) => {
                    aoTrocar?.(indice, nova);
                    setAberta(null);
                  }}
                  aoTentarDeNovo={() => buscarTrocas(indice, regiao)}
                />
              )}
            </li>
          ),
        )}
      </ul>

      <div className="mt-5 flex flex-wrap items-center gap-3 print:hidden">
        {naLista ? (
          <p className="text-sm">
            Ingredientes na sua lista de compras.{" "}
            <Link href="/compras" className="font-semibold underline">Ver lista →</Link>
          </p>
        ) : (
          <button
            type="button"
            disabled={pondo}
            onClick={() =>
              iniciar(async () => {
                const linhas = ingredientes
                  .map((linha, indice) => trocas[indice] ?? linha)
                  .filter((linha) => !eSubtitulo(linha))
                  .map((linha) => escalarLinha(linha, fator).map((pedaco) => pedaco.texto).join(""));
                const rotuloTitulo = fator === 1 ? titulo : `${titulo} (${rotulo.toLowerCase()})`;
                await porNaLista(receitaId, rotuloTitulo, linhas);
                setNaLista(true);
              })
            }
            className="argila argila-botao caixa flex items-center gap-2 rounded-full px-4 py-2 text-xs text-tinta-suave hover:border-tinta-suave hover:text-tinta disabled:opacity-50"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M3 4h2l2.4 11h11l2-8H6.2" strokeLinejoin="round" strokeLinecap="round" />
              <circle cx="9" cy="19.5" r="1.5" />
              <circle cx="17" cy="19.5" r="1.5" />
            </svg>
            {pondo ? "Pondo na lista…" : "Pôr na lista de compras"}
          </button>
        )}
      </div>

      {fator !== 1 && (
        <p className="mt-4 text-sm text-tinta-suave print:hidden">
          <span className={COR[secao]}>Quantidades recalculadas.</span> O modo de preparo continua com as medidas
          originais.{" "}
          <button
            type="button"
            onClick={() => { setPessoas(porcoes ?? 1); setMultiplo(1); }}
            className="underline hover:text-tinta"
          >
            Voltar ao original
          </button>
        </p>
      )}
    </>
  );
}

// Abre embaixo do ingrediente: 2 ou 3 trocas que funcionam nesta receita.
function PainelTroca({
  resposta,
  secao,
  regiao,
  aoMudarRegiao,
  escolhida,
  aoEscolher,
  aoTentarDeNovo,
}: {
  resposta: ResultadoTrocar | "pensando" | undefined;
  secao: keyof typeof COR;
  regiao: Regiao;
  aoMudarRegiao: (regiao: Regiao) => void;
  escolhida?: string;
  aoEscolher: (linha: string) => void;
  aoTentarDeNovo: () => void;
}) {
  return (
    <div className="argila-cor mt-1 mb-3 ml-7 rounded-2xl bg-papel-escuro/60 p-3 text-sm print:hidden" aria-live="polite">
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-tinta-suave" role="group" aria-label="Onde você compra">
        <span>Fácil de achar no</span>
        {(Object.keys(REGIOES) as Regiao[]).map((onde) => (
          <button
            key={onde}
            type="button"
            onClick={() => aoMudarRegiao(onde)}
            aria-pressed={regiao === onde}
            className={`rounded-full px-2.5 py-1 font-semibold transition ${
              regiao === onde ? `${FUNDO[secao]} text-papel` : "bg-papel/70 hover:text-tinta"
            }`}
          >
            {REGIOES[onde].nome}
          </button>
        ))}
      </div>
      {!resposta || resposta === "pensando" ? (
        <p className="flex items-center gap-2 text-tinta-suave">
          <span aria-hidden className={`size-2 animate-pulse rounded-full ${FUNDO[secao]}`} />
          Pensando no que usar no lugar…
        </p>
      ) : "erro" in resposta ? (
        <p>
          {resposta.erro}{" "}
          <button type="button" onClick={aoTentarDeNovo} className="font-semibold underline">Tentar de novo</button>
        </p>
      ) : resposta.trocas.length === 0 ? (
        <p className="text-tinta-suave">Esse ingrediente não tem uma boa troca nesta receita.</p>
      ) : (
        <>
          <p className={`caixa text-[0.65rem] ${COR[secao]}`}>Pode usar no lugar</p>
          <ul className="mt-2 space-y-2">
            {resposta.trocas.map((troca) => (
              <li key={troca.linha}>
                <button
                  type="button"
                  onClick={() => aoEscolher(troca.linha)}
                  aria-pressed={escolhida === troca.linha}
                  className={`argila argila-botao w-full rounded-xl px-3 py-2 text-left ${escolhida === troca.linha ? "ring-2 ring-current" : ""}`}
                >
                  <span className="block font-semibold">{troca.nome}</span>
                  <span className="block text-xs text-tinta-suave">{troca.linha}</span>
                  {troca.o_que_muda && <span className="mt-1 block text-xs">{troca.o_que_muda}</span>}
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-tinta-suave">A troca vale só para você agora. A receita do livro não muda.</p>
        </>
      )}
    </div>
  );
}
