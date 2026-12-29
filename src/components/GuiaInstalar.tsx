"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { estaInstalado, instalarAgora, qualAparelho, useNoNavegador, usePodeInstalarDireto, type Aparelho } from "@/lib/instalar";

function Simbolo({ children }: { children: ReactNode }) {
  return (
    <span className="mx-0.5 inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-papel-claro px-1 align-middle text-bebidas shadow-sm">
      {children}
    </span>
  );
}

const Compartilhar = (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-label="Compartilhar">
    <path d="M12 3v12M8 7l4-4 4 4" />
    <path d="M7 11H6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1" />
  </svg>
);
const TresPontos = (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-label="Menu">
    <circle cx="12" cy="5" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="12" cy="19" r="2" />
  </svg>
);
const Adicionar = (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-label="Adicionar">
    <rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8v8M8 12h8" />
  </svg>
);

const PASSOS: Record<"iphone" | "android", { texto: ReactNode; dica?: string }[]> = {
  iphone: [
    {
      texto: <>Abra este site no <b>Safari</b> (a bússola azul).</>,
      dica: "No Chrome do iPhone também funciona: o botão Compartilhar fica no alto, ao lado do endereço.",
    },
    {
      texto: <>Toque em <Simbolo>{Compartilhar}</Simbolo> <b>Compartilhar</b>.</>,
      dica: "No iOS mais novo ele fica dentro do botão de três pontinhos, na barra de baixo.",
    },
    {
      texto: <>Role a lista e toque em <Simbolo>{Adicionar}</Simbolo> <b>Adicionar à Tela de Início</b>.</>,
      dica: "Se não aparecer, toque em “Mais” no fim da lista.",
    },
    { texto: <>Deixe <b>Abrir como App Web</b> ligado e toque em <b>Adicionar</b>.</> },
  ],
  android: [
    { texto: <>Abra este site no <b>Chrome</b>.</> },
    { texto: <>Toque em <Simbolo>{TresPontos}</Simbolo> no canto de cima.</> },
    {
      texto: <>Toque em <b>Instalar app</b> e depois em <b>Instalar</b>.</>,
      dica: "Em alguns celulares o nome é “Adicionar à tela inicial”.",
    },
  ],
};

export function GuiaInstalar() {
  const aparelho = useNoNavegador<Aparelho | null>(qualAparelho, null);
  const jaInstalado = useNoNavegador(estaInstalado, false);
  const podeDireto = usePodeInstalarDireto();
  const [escolha, setAba] = useState<"iphone" | "android" | null>(null);
  const [instalouAgora, setInstalado] = useState(false);
  const aba = escolha ?? (aparelho === "android" ? "android" : "iphone");
  const instalado = jaInstalado || instalouAgora;

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/icone-panela-512.png"
          alt="Ícone do app: panela de massinha"
          width={120}
          height={120}
          className="mx-auto h-28 w-28 rounded-[1.8rem] shadow-lg"
        />
        <h1 className="font-display relevo mt-5 text-4xl font-black" style={{ fontVariationSettings: '"SOFT" 100' }}>
          Instalar o app
        </h1>
        <p className="mx-auto mt-2 max-w-sm text-tinta-suave">
          O livro ganha um ícone na tela inicial do celular e abre em tela cheia, como qualquer outro app.
        </p>
      </div>

      {instalado ? (
        <div className="argila rounded-[1.75rem] p-6 text-center">
          <p className="caixa text-lg text-bebidas">Tudo pronto!</p>
          <p className="mt-1 text-tinta-suave">Você já está usando o app. Amassava!</p>
          <Link href="/" className="mt-4 inline-block rounded-full argila-botao bg-capa px-5 py-2.5 font-semibold text-papel">
            Voltar ao livro
          </Link>
        </div>
      ) : (
        <>
          {podeDireto && (
            <button
              type="button"
              onClick={async () => {
                if (await instalarAgora()) setInstalado(true);
              }}
              className="argila-cor argila-botao w-full rounded-[1.75rem] bg-bebidas p-4 text-lg font-semibold text-papel-claro"
            >
              Instalar agora
            </button>
          )}

          <div className="argila rounded-[1.75rem] p-2">
            <div className="grid grid-cols-2 gap-1" role="tablist">
              {(["iphone", "android"] as const).map((a) => (
                <button
                  key={a}
                  type="button"
                  role="tab"
                  aria-selected={aba === a}
                  onClick={() => setAba(a)}
                  className={`rounded-[1.3rem] px-3 py-2 text-sm font-semibold ${
                    aba === a ? "argila-botao bg-capa text-papel" : "text-tinta-suave hover:bg-papel-escuro"
                  }`}
                >
                  {a === "iphone" ? "iPhone" : "Android"}
                  {aparelho === a && <span className="font-normal opacity-75"> · o seu</span>}
                </button>
              ))}
            </div>

            <ol className="space-y-4 p-4">
              {PASSOS[aba].map((passo, i) => (
                <li key={i} className="flex gap-3">
                  <span className="argila-cor flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-dourado font-display text-lg font-black">
                    {i + 1}
                  </span>
                  <div className="pt-1">
                    <p className="leading-relaxed">{passo.texto}</p>
                    {passo.dica && <p className="mt-0.5 text-sm text-tinta-suave">{passo.dica}</p>}
                  </div>
                </li>
              ))}
              <li className="flex gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center text-2xl">🍲</span>
                <p className="pt-1 leading-relaxed">
                  Pronto! Procure a <b>panela</b> chamada <b>Receitas</b> na tela inicial.
                </p>
              </li>
            </ol>
          </div>

          <div className="space-y-2 px-2 text-sm text-tinta-suave">
            <p>
              <b className="text-tinta">Você continua conectado.</b> Faça a instalação já com a sua conta entrada aqui, e o
              app abre direto no livro.
            </p>
            <p>
              <b className="text-tinta">Já tinha adicionado antes?</b> Apague o ícone antigo da tela inicial e adicione de novo
              para aparecer a panela nova.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
