import { unzipSync, strFromU8 } from "fflate";

// Lê um documento do Word (.docx), também o que o Google Docs exporta: o texto, na ordem,
// e as fotos que estão dentro dele. No texto, cada foto aparece como [Foto N] onde ela está,
// para a IA saber de que receita é cada uma. Roda no celular e no servidor.

export type ImagemDoc = { dados: Uint8Array; tipo: "image/jpeg" | "image/png" | "image/gif" | "image/webp" };
export type DocumentoLido = { texto: string; imagens: ImagemDoc[] };

// Ícones e marcadores são pequenos; fotos de prato não.
const MENOR_FOTO = 6_000;
export const MAXIMO_FOTOS_DOC = 8;

const TIPOS: Record<string, ImagemDoc["tipo"]> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
};

export class ErroDocumento extends Error {}

function desescapar(texto: string) {
  return texto
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(Number.parseInt(n, 16)))
    .replace(/&amp;/g, "&");
}

export function eDocx(dados: Uint8Array) {
  // Todo .docx é um zip: começa com "PK".
  return dados.length > 4 && dados[0] === 0x50 && dados[1] === 0x4b;
}

export function lerDocx(dados: Uint8Array): DocumentoLido {
  if (!eDocx(dados)) {
    throw new ErroDocumento("Esse arquivo não é um documento do Word (.docx).");
  }
  let arquivos: Record<string, Uint8Array>;
  try {
    arquivos = unzipSync(dados, {
      filter: (arquivo) => arquivo.name === "word/document.xml" || arquivo.name.startsWith("word/media/") || arquivo.name === "word/_rels/document.xml.rels",
    });
  } catch {
    throw new ErroDocumento("Não consegui abrir esse documento. Ele pode estar corrompido.");
  }
  const documento = arquivos["word/document.xml"];
  if (!documento) throw new ErroDocumento("Esse arquivo não é um documento do Word (.docx).");

  // rId -> arquivo da foto (word/media/image1.png)
  const relacoes = new Map<string, string>();
  const rels = arquivos["word/_rels/document.xml.rels"];
  if (rels) {
    for (const [, id, alvo] of strFromU8(rels).matchAll(/<Relationship\b[^>]*?Id="([^"]+)"[^>]*?Target="([^"]+)"/g)) {
      relacoes.set(id, `word/${alvo.replace(/^\/?word\//, "").replace(/^\.\.\//, "")}`);
    }
    // Atributos podem vir na outra ordem.
    for (const [, alvo, id] of strFromU8(rels).matchAll(/<Relationship\b[^>]*?Target="([^"]+)"[^>]*?Id="([^"]+)"/g)) {
      if (!relacoes.has(id)) relacoes.set(id, `word/${alvo.replace(/^\/?word\//, "").replace(/^\.\.\//, "")}`);
    }
  }

  const xml = strFromU8(documento);
  const imagens: ImagemDoc[] = [];
  const usadas = new Map<string, number>();
  const linhas: string[] = [];

  for (const [paragrafo] of xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>|<w:p\/>/g)) {
    let linha = "";
    for (const [pedaco, texto, embed] of paragrafo.matchAll(
      /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:br\/>|r:embed="([^"]+)"/g,
    )) {
      if (texto !== undefined) linha += desescapar(texto);
      else if (pedaco === "<w:tab/>") linha += " ";
      else if (pedaco === "<w:br/>") linha += "\n";
      else if (embed) {
        const caminho = relacoes.get(embed);
        const extensao = caminho?.split(".").pop()?.toLowerCase() ?? "";
        const bytes = caminho ? arquivos[caminho] : undefined;
        if (!bytes || !TIPOS[extensao] || bytes.length < MENOR_FOTO) continue;
        let numero = usadas.get(caminho!);
        if (numero === undefined) {
          if (imagens.length >= MAXIMO_FOTOS_DOC) continue;
          imagens.push({ dados: bytes, tipo: TIPOS[extensao] });
          numero = imagens.length;
          usadas.set(caminho!, numero);
        }
        linha += ` [Foto ${numero}] `;
      }
    }
    linhas.push(linha.trim());
  }

  const texto = linhas
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!texto && imagens.length === 0) throw new ErroDocumento("Esse documento está vazio.");
  return { texto, imagens };
}
