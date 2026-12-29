import { unzipSync } from "fflate";

// Lê um documento do Word (.docx) no próprio celular, sem mandar o arquivo inteiro
// para o servidor (ele pode ter dezenas de MB de fotos). Cada "Título 1" começa uma
// receita; o texto e as fotos até o próximo título são dela.

export type ReceitaDoDocumento = {
  titulo: string;
  texto: string;
  link: string | null;
  // As linhas entre "Ingredientes" e "Modo de preparo", para achar receitas repetidas.
  ingredientes: string[];
  fotos: Blob[];
};

function ingredientesDo(linhas: string[]) {
  const inicio = linhas.findIndex((linha) => /^ingredientes\b/i.test(linha));
  if (inicio < 0) return [];
  const fim = linhas.findIndex((linha, indice) => indice > inicio && /^(prepara|modo de|instru|como fazer)/i.test(linha));
  return linhas.slice(inicio + 1, fim < 0 ? undefined : fim);
}

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const A = "http://schemas.openxmlformats.org/drawingml/2006/main";

const TIPOS: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
};

function xml(arquivos: Record<string, Uint8Array>, caminho: string) {
  const dados = arquivos[caminho];
  if (!dados) return null;
  return new DOMParser().parseFromString(new TextDecoder().decode(dados), "application/xml");
}

// "Ttulo1" no Word em português, "Heading1" em inglês: vale o nome interno do estilo.
function estilosDeTitulo(arquivos: Record<string, Uint8Array>) {
  const titulos = new Set<string>();
  const estilos = xml(arquivos, "word/styles.xml");
  for (const estilo of Array.from(estilos?.getElementsByTagNameNS(W, "style") ?? [])) {
    const nome = estilo.getElementsByTagNameNS(W, "name")[0]?.getAttributeNS(W, "val")?.toLowerCase();
    if (nome === "heading 1" || nome === "title") titulos.add(estilo.getAttributeNS(W, "styleId") ?? "");
  }
  return titulos;
}

// "Para as rabanadas:" com cara de título ainda é parte da receita de cima.
function eContinuacao(titulo: string) {
  return /^para\s/i.test(titulo) && titulo.endsWith(":");
}

export function separarReceitas(dados: Uint8Array): ReceitaDoDocumento[] {
  let arquivos: Record<string, Uint8Array>;
  try {
    arquivos = unzipSync(dados, { filter: (arquivo) => arquivo.name.startsWith("word/") });
  } catch {
    throw new Error("Esse arquivo não parece um documento do Word (.docx).");
  }
  const documento = xml(arquivos, "word/document.xml");
  if (!documento) throw new Error("Esse arquivo não parece um documento do Word (.docx).");

  const ligacoes = new Map<string, string>();
  for (const ligacao of Array.from(xml(arquivos, "word/_rels/document.xml.rels")?.getElementsByTagName("Relationship") ?? [])) {
    ligacoes.set(ligacao.getAttribute("Id") ?? "", ligacao.getAttribute("Target") ?? "");
  }
  const fotoDe = (id: string) => {
    const alvo = ligacoes.get(id);
    if (!alvo) return null;
    const caminho = alvo.startsWith("/") ? alvo.slice(1) : `word/${alvo}`;
    const bytes = arquivos[caminho];
    const tipo = TIPOS[caminho.split(".").pop()?.toLowerCase() ?? ""];
    // Muito pequena é um ícone ou um enfeite, não a foto do prato.
    if (!bytes || !tipo || bytes.byteLength < 8_000) return null;
    return new Blob([bytes.slice().buffer], { type: tipo });
  };

  const titulos = estilosDeTitulo(arquivos);
  type Pedaco = { titulo: string; linhas: string[]; fotos: Blob[] };
  const pedacos: Pedaco[] = [];
  let atual: Pedaco | null = null;

  for (const paragrafo of Array.from(documento.getElementsByTagNameNS(W, "p"))) {
    const estilo = paragrafo.getElementsByTagNameNS(W, "pStyle")[0]?.getAttributeNS(W, "val") ?? "";
    const texto = Array.from(paragrafo.getElementsByTagNameNS(W, "t")).map((t) => t.textContent ?? "").join("").trim();

    if (titulos.has(estilo) && texto && !(atual && eContinuacao(texto))) {
      atual = { titulo: texto.replace(/[:.\s]+$/, ""), linhas: [], fotos: [] };
      pedacos.push(atual);
      continue;
    }
    // Antes do primeiro título vem a capa e o índice.
    if (!atual) continue;
    if (texto) atual.linhas.push(texto);
    for (const foto of Array.from(paragrafo.getElementsByTagNameNS(A, "blip"))) {
      const blob = fotoDe(foto.getAttributeNS(R, "embed") ?? "");
      if (blob) atual.fotos.push(blob);
    }
  }

  return pedacos
    .filter((receita) => receita.linhas.length >= 2)
    .map((receita) => ({
      titulo: receita.titulo,
      texto: `${receita.titulo}\n\n${receita.linhas.join("\n")}`,
      link: receita.linhas.find((linha) => /^https?:\/\/\S+$/.test(linha)) ?? null,
      ingredientes: ingredientesDo(receita.linhas),
      fotos: receita.fotos,
    }));
}
