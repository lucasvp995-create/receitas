"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import { TelaCarregando } from "@/components/Carregando";
import { FormularioReceita } from "@/components/FormularioReceita";
import { ImportarLote } from "@/components/ImportarLote";
import { separarReceitas, type ReceitaDoDocumento } from "@/lib/documentoGrande";
import { importarReceita } from "@/lib/acoes";
import { emBase64, reduzirFoto } from "@/lib/fotos";
import { ErroDocumento, lerDocx } from "@/lib/documento";
import type { Entrada } from "@/lib/importar";
import type { Rascunho } from "@/lib/livro";

const MODOS = {
  link: "Link",
  fotos: "Foto",
  documento: "Documento",
  texto: "Texto",
} as const;
type Modo = keyof typeof MODOS;

const MAXIMO_FOTOS = 4;

// O que vai aparecendo embaixo do "Lendo a receita…", passo a passo.
const FRASES: Record<Modo, string[]> = {
  link: ["Abrindo o link", "Procurando a receita na página ou no vídeo", "Anotando os ingredientes", "Escrevendo o modo de preparo", "Quase lá, passando a limpo"],
  fotos: ["Olhando as fotos", "Decifrando a letra", "Anotando os ingredientes", "Escrevendo o modo de preparo", "Quase lá, passando a limpo"],
  documento: ["Abrindo o documento", "Separando as fotos", "Anotando os ingredientes", "Escrevendo o modo de preparo", "Quase lá, passando a limpo"],
  texto: ["Lendo o texto", "Anotando os ingredientes", "Escrevendo o modo de preparo", "Quase lá, passando a limpo"],
};

export function Importador({ membroId }: { membroId: string }) {
  const [modo, setModo] = useState<Modo>("link");
  const [link, setLink] = useState("");
  const [texto, setTexto] = useState("");
  const [fotos, setFotos] = useState<{ arquivo: File; previa: string }[]>([]);
  const [documento, setDocumento] = useState<File | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [qual, setQual] = useState("");
  // Tudo o que a IA achou no link (às vezes várias receitas) e a que a pessoa escolheu conferir.
  const [achadas, setAchadas] = useState<Rascunho[] | null>(null);
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const [lendo, iniciar] = useTransition();
  // Um documento com várias receitas, cada uma com seu título (o livro da família no Word).
  const [lote, setLote] = useState<ReceitaDoDocumento[] | null>(null);

  function escolherFotos(evento: React.ChangeEvent<HTMLInputElement>) {
    const novas = [...(evento.target.files ?? [])].map((arquivo) => ({
      arquivo,
      previa: URL.createObjectURL(arquivo),
    }));
    setFotos((atuais) => [...atuais, ...novas].slice(0, MAXIMO_FOTOS));
    evento.target.value = "";
  }

  function ler(evento: React.FormEvent) {
    evento.preventDefault();
    setErro(null);
    iniciar(async () => {
      let entrada: Entrada;
      if (modo === "documento" && documento) {
        try {
          const receitas = /\.docx$/i.test(documento.name)
            ? separarReceitas(new Uint8Array(await documento.arrayBuffer()))
            : [];
          if (receitas.length > 1) {
            setLote(receitas);
            return;
          }
        } catch {
          // Sem títulos que separem as receitas: segue lendo o documento como uma receita só.
        }
        try {
          entrada = await lerDocumento(documento);
        } catch (falha) {
          setErro(
            falha instanceof ErroDocumento
              ? falha.message
              : "Não consegui abrir esse documento. No Google Docs, use Arquivo › Baixar › Microsoft Word (.docx), ou cole o texto na aba Texto.",
          );
          return;
        }
      } else if (modo === "fotos") {
        try {
          const imagens = await Promise.all(fotos.map(async ({ arquivo }) => emBase64(await reduzirFoto(arquivo))));
          entrada = { tipo: "fotos", imagens };
        } catch {
          setErro("Não consegui abrir uma das fotos. Tente tirar de novo.");
          return;
        }
      } else {
        entrada = modo === "link" ? { tipo: "link", url: link, qual } : { tipo: "texto", texto };
      }
      try {
        const resultado = await importarReceita(entrada);
        if ("erro" in resultado) setErro(resultado.erro);
        else {
          setAchadas(resultado.rascunhos);
          setRascunho(resultado.rascunhos.length === 1 ? resultado.rascunhos[0] : null);
        }
      } catch {
        // O servidor caiu ou estourou o tempo: sem isso a tela ficava "Lendo a receita…" para sempre.
        setErro("A leitura demorou demais e foi interrompida. Tente de novo, ou cole só o trecho da receita na aba Texto.");
      }
    });
  }

  if (lote) {
    return <ImportarLote membroId={membroId} receitas={lote} aoVoltar={() => setLote(null)} />;
  }

  if (rascunho) {
    return (
      <>
        <h1 className="caixa text-2xl text-salgado">Confira a receita</h1>
        <p className="mt-2 mb-6 rounded-lg border-l-4 border-dourado bg-dourado/10 px-4 py-3 text-sm leading-relaxed">
          A IA transcreveu a receita em português. Confira os ingredientes e se é salgado, doce ou bebida antes de
          guardar, e acrescente uma foto se quiser. Mudou as porções? As quantidades se ajustam sozinhas.
        </p>
        <FormularioReceita
          key={rascunho.titulo}
          membroId={membroId}
          rascunho={rascunho}
          aoCancelar={() => {
            setRascunho(null);
            // Voltar de uma receita entre várias leva à lista; com uma só, ao começo.
            if ((achadas?.length ?? 0) < 2) setAchadas(null);
          }}
        />
      </>
    );
  }

  if (achadas && achadas.length > 1) {
    return (
      <EscolherReceita
        receitas={achadas}
        aoEscolher={setRascunho}
        aoVoltar={() => setAchadas(null)}
      />
    );
  }

  const pronto =
    modo === "link"
      ? link.trim().length > 8
      : modo === "fotos"
        ? fotos.length > 0
        : modo === "documento"
          ? documento !== null
          : texto.trim().length > 20;

  return (
    <form onSubmit={ler}>
      {lendo && <TelaCarregando titulo="Lendo a receita…" frases={FRASES[modo]} ficar />}
      <h1 className="caixa text-2xl text-salgado">Importar receita</h1>
      <p className="mt-2 text-tinta-suave">
        Traga uma receita de um site, de um vídeo, de uma foto ou de um documento. A IA escreve em português, no jeito do livro, e você
        revisa antes de guardar.
      </p>

      <div role="tablist" className="mt-6 grid grid-cols-4 gap-1 rounded-full bg-papel-escuro/70 p-1 shadow-[inset_0_2px_4px_rgb(59_62_84/0.15)]">
        {(Object.keys(MODOS) as Modo[]).map((opcao) => (
          <button
            key={opcao}
            type="button"
            role="tab"
            aria-selected={modo === opcao}
            onClick={() => { setModo(opcao); setErro(null); }}
            className={`caixa rounded-full py-2 text-xs transition ${
              modo === opcao ? "bg-capa text-papel" : "text-tinta-suave hover:text-tinta"
            }`}
          >
            {MODOS[opcao]}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {modo === "link" && (
          <>
            <label htmlFor="link" className="mb-1.5 block text-sm font-semibold">Link da receita ou do vídeo</label>
            <input
              id="link"
              type="url"
              inputMode="url"
              value={link}
              onChange={(evento) => setLink(evento.target.value)}
              placeholder="https://www.youtube.com/watch?v=…"
              className="campo"
              autoFocus
            />
            <p className="mt-2 text-sm text-tinta-suave">
              Blogs e sites de receita em qualquer idioma, vídeos do YouTube e posts do Instagram e do TikTok. A IA lê
              a descrição, abre o link da receita e, se precisar, ouve o vídeo.
            </p>
            <label htmlFor="qual" className="mt-5 mb-1.5 block text-sm font-semibold">
              Qual receita? <span className="font-normal text-tinta-suave">(opcional)</span>
            </label>
            <input
              id="qual"
              value={qual}
              onChange={(evento) => setQual(evento.target.value)}
              placeholder="Ex.: só o molho, a sobremesa, a segunda receita"
              maxLength={200}
              className="campo"
            />
            <p className="mt-2 text-sm text-tinta-suave">
              Se o vídeo tem várias receitas e você já sabe qual quer. Deixe em branco e, se houver mais de uma, você
              escolhe depois.
            </p>
          </>
        )}

        {modo === "fotos" && (
          <>
            <span className="mb-1.5 block text-sm font-semibold">Fotos da receita</span>
            {fotos.length > 0 && (
              <ul className="mb-3 flex flex-wrap gap-3">
                {fotos.map((foto, indice) => (
                  <li key={foto.previa} className="relative h-28 w-24 overflow-hidden rounded-md border border-borda">
                    <Image src={foto.previa} alt={`Foto ${indice + 1}`} fill sizes="96px" className="object-cover" unoptimized />
                    <button
                      type="button"
                      onClick={() => setFotos((atuais) => atuais.filter((_, posicao) => posicao !== indice))}
                      className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-tinta/80 text-sm text-papel"
                      aria-label={`Tirar a foto ${indice + 1}`}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {fotos.length < MAXIMO_FOTOS && (
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-borda bg-papel-claro px-4 py-8 text-center text-tinta-suave hover:border-tinta-suave">
                <span className="font-semibold text-tinta">{fotos.length ? "Adicionar outra página" : "Escolher ou tirar uma foto"}</span>
                <span className="text-sm">Página de livro, caderno de receitas, recorte de revista</span>
                <input type="file" accept="image/*" multiple onChange={escolherFotos} className="sr-only" />
              </label>
            )}
            <p className="mt-2 text-sm text-tinta-suave">
              Se a receita continua na outra página, mande até {MAXIMO_FOTOS} fotos em ordem. Letra à mão também vale.
            </p>
          </>
        )}

        {modo === "documento" && (
          <>
            <span className="mb-1.5 block text-sm font-semibold">Documento da receita</span>
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-borda bg-papel-claro px-4 py-8 text-center text-tinta-suave hover:border-tinta-suave">
              <span className="font-semibold text-tinta">{documento ? documento.name : "Escolher um documento"}</span>
              <span className="text-sm">{documento ? "Toque para trocar" : "Do Google Drive, do Word ou do celular (.docx)"}</span>
              <input
                type="file"
                accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(evento) => {
                  setDocumento(evento.target.files?.[0] ?? null);
                  setErro(null);
                  evento.target.value = "";
                }}
                className="sr-only"
              />
            </label>
            <p className="mt-2 text-sm text-tinta-suave">
              A IA lê o texto e as fotos do documento, e a foto do prato vira a capa. Um Google Docs também pode ir
              pela aba Link, se estiver compartilhado com &ldquo;Qualquer pessoa com o link&rdquo;.
            </p>
          </>
        )}

        {modo === "texto" && (
          <>
            <label htmlFor="texto" className="mb-1.5 block text-sm font-semibold">Texto da receita</label>
            <textarea
              id="texto"
              rows={10}
              value={texto}
              onChange={(evento) => setTexto(evento.target.value)}
              placeholder="Cole aqui a legenda do Instagram, a mensagem do WhatsApp ou a receita copiada de qualquer lugar."
              className="campo leading-relaxed"
              autoFocus
            />
          </>
        )}
      </div>

      {erro && <p role="alert" className="mt-5 rounded-lg bg-salgado/10 px-4 py-3 text-salgado">{erro}</p>}

      <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-borda pt-5">
        <button
          disabled={!pronto || lendo}
          className="rounded-full argila-botao bg-capa px-6 py-3 font-semibold text-papel hover:bg-capa-escura disabled:opacity-50"
        >
          {lendo ? "Lendo a receita…" : "Ler receita"}
        </button>
      </div>
    </form>
  );
}

// O documento é aberto no próprio celular: só o texto e as fotos (já reduzidas) vão para o servidor.
async function lerDocumento(arquivo: File): Promise<Entrada> {
  if (/\.(doc|odt|pages|pdf)$/i.test(arquivo.name)) {
    throw new ErroDocumento(
      "Só consigo ler documentos .docx. No Word ou no Google Docs, salve como Microsoft Word (.docx) e tente de novo.",
    );
  }
  const lido = lerDocx(new Uint8Array(await arquivo.arrayBuffer()));
  const imagens: string[] = [];
  for (const imagem of lido.imagens) {
    const foto = await reduzirFoto(new Blob([imagem.dados as BlobPart], { type: imagem.tipo })).catch(() => null);
    // Uma foto que o celular não abre entra como "faltando" para a numeração continuar certa.
    imagens.push(foto ? await emBase64(foto) : "");
  }
  return { tipo: "documento", nome: arquivo.name.slice(0, 200), texto: lido.texto, imagens };
}

const SECOES = { salgado: "Salgado", doce: "Doce", bebidas: "Bebida" } as const;

// Quando o link ensina mais de uma receita: a pessoa escolhe qual conferir e guardar.
// Depois de guardar uma, dá para voltar e importar outra do mesmo link.
function EscolherReceita({
  receitas,
  aoEscolher,
  aoVoltar,
}: {
  receitas: Rascunho[];
  aoEscolher: (receita: Rascunho) => void;
  aoVoltar: () => void;
}) {
  return (
    <>
      <h1 className="caixa text-2xl text-salgado">Qual receita você quer?</h1>
      <p className="mt-2 mb-6 rounded-lg border-l-4 border-dourado bg-dourado/10 px-4 py-3 text-sm leading-relaxed">
        Esse link tem {receitas.length} receitas. Escolha uma para conferir e guardar no livro. Se quiser outra depois,
        importe o link de novo.
      </p>
      <ul className="space-y-3">
        {receitas.map((receita, indice) => (
          <li key={`${indice}-${receita.titulo}`}>
            <button
              type="button"
              onClick={() => aoEscolher(receita)}
              className="argila-cor w-full rounded-2xl bg-papel-claro px-5 py-4 text-left transition hover:bg-papel"
            >
              <span className="caixa text-xs text-tinta-suave">
                {SECOES[receita.secao]}
                {receita.categoria ? ` · ${receita.categoria}` : ""}
              </span>
              <span className="mt-1 block font-display text-xl leading-tight text-tinta">{receita.titulo}</span>
              {receita.descricao && <span className="mt-1 block text-sm text-tinta-suave">{receita.descricao}</span>}
              <span className="mt-2 block text-xs text-tinta-suave">
                {receita.ingredientes.filter((item) => !item.trim().endsWith(":")).length} ingredientes ·{" "}
                {receita.passos.length} passos
                {receita.tempo_minutos ? ` · ${receita.tempo_minutos} min` : ""}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-6 border-t border-borda pt-5">
        <button type="button" onClick={aoVoltar} className="text-sm font-semibold text-tinta-suave hover:text-tinta">
          ← Importar outro link
        </button>
      </div>
    </>
  );
}
