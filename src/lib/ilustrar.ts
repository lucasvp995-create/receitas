import "server-only";

import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { clienteIa, fotosDoLink, guardarCapa, guardarFotoDoDocumento, type FotoDoc } from "@/lib/importar";

// Uma foto ilustrativa para a receita que ficou sem foto: uma foto de verdade do prato,
// achada no Wikimedia Commons (grátis, sem chave) e, se houver PEXELS_API_KEY, no Pexels
// (grátis, com chave). O Haiku escolhe a busca e depois olha as miniaturas e escolhe a que
// mostra o prato; se nenhuma mostra, a receita continua sem foto. Custa menos de meio
// centavo de dólar por receita. A foto fica guardada como "ilustrativa-…" no Storage, para
// o app saber que pode trocá-la pela primeira foto que alguém da família postar.

type Prato = { titulo: string; descricao?: string | null; pais?: string | null; ingredientes?: string[] };
export type Candidata = { miniatura: string; grande: string; fonte: "pexels" | "wikimedia" | "web" | "link" };

const Busca = z.object({
  wikimedia: z.string(),
  pexels: z.string(),
});

const Escolha = z.object({ foto: z.number().int().nullable() });

const AGENTE = "ReceitasDaFamilia/1.0 (livro de receitas particular)";

async function json(url: string, cabecalhos: Record<string, string>) {
  const resposta = await fetch(url, { headers: cabecalhos, signal: AbortSignal.timeout(10_000) }).catch(() => null);
  return resposta?.ok ? resposta.json().catch(() => null) : null;
}

async function noWikimedia(busca: string): Promise<Candidata[]> {
  if (!busca.trim()) return [];
  const url =
    "https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=8" +
    `&gsrsearch=${encodeURIComponent(`filetype:bitmap ${busca}`)}&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=330`;
  const dados = await json(url, { "User-Agent": AGENTE });
  const paginas = Object.values(dados?.query?.pages ?? {}) as {
    index?: number;
    imageinfo?: { thumburl?: string; url?: string; mime?: string; width?: number }[];
  }[];
  return paginas
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .map((pagina) => pagina.imageinfo?.[0])
    .filter((info) => info?.thumburl && info.url && /^image\/(jpeg|png|webp)$/.test(info.mime ?? "") && (info.width ?? 0) >= 500)
    .map((info) => ({
      miniatura: info!.thumburl!,
      // Para a capa: a original, se não for enorme, ou a miniatura de 1280 px.
      grande:
        (info!.width ?? 0) <= 2000 ? info!.url! : info!.thumburl!.replace(/\/\d+px-([^/?]+)(\?|$)/, "/1280px-$1$2"),
      fonte: "wikimedia" as const,
    }));
}

async function noPexels(busca: string): Promise<Candidata[]> {
  const chave = process.env.PEXELS_API_KEY?.trim();
  if (!chave || !busca.trim()) return [];
  const dados = await json(
    `https://api.pexels.com/v1/search?query=${encodeURIComponent(busca)}&per_page=8&orientation=landscape`,
    { Authorization: chave },
  );
  return ((dados?.photos ?? []) as { src?: { medium?: string; large?: string } }[])
    .filter((foto) => foto.src?.medium && foto.src.large)
    .map((foto) => ({ miniatura: foto.src!.medium!, grande: foto.src!.large!, fonte: "pexels" as const }));
}

function sobreOPrato(prato: Prato) {
  return [
    `Prato: ${prato.titulo}`,
    prato.descricao ? `Descrição: ${prato.descricao}` : "",
    prato.pais ? `País: ${prato.pais}` : "",
    prato.ingredientes?.length ? `Ingredientes: ${prato.ingredientes.slice(0, 15).join("; ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

// Fotos do prato na internet, as melhores primeiro, das duas fontes intercaladas.
export async function candidatasDoPrato(prato: Prato, quantas = 10): Promise<Candidata[]> {
  const busca = await clienteIa().beta.messages.parse({
    model: "claude-haiku-5-5",
    max_tokens: 1000,
    output_config: { effort: "low", format: betaZodOutputFormat(Busca) },
    system:
      "Você escreve buscas de fotos para achar uma foto do prato pronto. wikimedia: o nome mais comum do prato em inglês ou no idioma de origem, 1 a 3 palavras (ex.: \"sfiha\", \"feijoada\", \"pastel de nata\"). pexels: 2 a 4 palavras em inglês que descrevam a aparência do prato (ex.: \"meat flatbread\", \"black bean stew\").",
    messages: [{ role: "user", content: sobreOPrato(prato) }],
  });
  const termos = busca.parsed_output;
  if (!termos) return [];
  const [wikimedia, pexels] = await Promise.all([noWikimedia(termos.wikimedia), noPexels(termos.pexels)]);
  const candidatas: Candidata[] = [];
  for (let i = 0; i < 8; i++) {
    if (pexels[i]) candidatas.push(pexels[i]);
    if (wikimedia[i]) candidatas.push(wikimedia[i]);
  }
  return candidatas.slice(0, quantas);
}

// Baixamos as miniaturas aqui para a IA ver: se uma não abrir, ela só fica de fora.
async function comMiniatura(candidata: Candidata) {
  const resposta = await fetch(candidata.miniatura, {
    headers: { "User-Agent": AGENTE },
    redirect: "follow",
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  const tipo = resposta?.headers.get("content-type")?.split(";")[0].trim() ?? "";
  if (!resposta?.ok || !/^image\/(jpeg|png|webp)$/.test(tipo)) return null;
  const dados = Buffer.from(await resposta.arrayBuffer());
  if (dados.length < 5_000 || dados.length > 3_000_000) return null;
  return { ...candidata, imagem: { media_type: tipo as "image/jpeg" | "image/png" | "image/webp", data: dados.toString("base64") } };
}

export async function fotoIlustrativa(supabase: SupabaseClient, membroId: string, prato: Prato): Promise<string | null> {
  const ia = clienteIa();
  const sobre = sobreOPrato(prato);
  const candidatas = await candidatasDoPrato(prato);
  const baixadas = await Promise.all(candidatas.map(comMiniatura));
  const lista = baixadas.filter((candidata) => candidata !== null);
  if (lista.length === 0) return null;

  const escolha = await ia.beta.messages.parse({
    model: "claude-haiku-5-5",
    max_tokens: 1000,
    output_config: { effort: "low", format: betaZodOutputFormat(Escolha) },
    system:
      "Você escolhe a foto de capa de uma receita num livro de receitas de família. Escolha a foto que mostra ESTE prato pronto, apetitoso, como seria servido. Evite fotos com pessoas em destaque, texto, logotipos, embalagens, cardápios, ou de outro prato parecido. Responda com o número da foto, ou null se nenhuma mostra este prato.",
    messages: [
      {
        role: "user",
        content: [
          ...lista.flatMap((candidata, indice) => [
            { type: "text" as const, text: `Foto ${indice + 1}:` },
            { type: "image" as const, source: { type: "base64" as const, ...candidata.imagem } },
          ]),
          { type: "text", text: sobre },
        ],
      },
    ],
  });
  const numero = escolha.parsed_output?.foto;
  const escolhida = numero ? lista[numero - 1] : undefined;
  if (!escolhida) return null;
  return guardarCapa(supabase, membroId, [escolhida.grande, escolhida.miniatura], `ilustrativa-${escolhida.fonte}-`);
}

// A capa de uma receita nova, na ordem: a foto do prato que estava no documento,
// a foto do link de origem, e por fim uma foto ilustrativa. null se nada servir.
export async function escolherCapa(
  supabase: SupabaseClient,
  membroId: string,
  prato: Prato,
  { fotoDoDocumento, fotosDoLink = [] }: { fotoDoDocumento?: FotoDoc; fotosDoLink?: string[] } = {},
): Promise<string | null> {
  if (fotoDoDocumento) {
    const capa = await guardarFotoDoDocumento(supabase, membroId, fotoDoDocumento).catch(() => null);
    if (capa) return capa;
  }
  // Capa de TikTok e Instagram muitas vezes é um rosto ou um texto: só serve se mostrar o prato.
  const doLink = fotosDoLink.filter((foto) => !eFotoDeRedeSocial(foto));
  for (const foto of fotosDoLink.filter(eFotoDeRedeSocial).slice(0, 1)) {
    if (await mostraOPrato(foto, prato).catch(() => false)) doLink.unshift(foto);
  }
  if (doLink.length) {
    const capa = await guardarCapa(supabase, membroId, doLink).catch(() => null);
    if (capa) return capa;
  }
  return fotoIlustrativa(supabase, membroId, prato).catch((erro) => {
    console.error("foto ilustrativa", erro);
    return null;
  });
}

// Fotos que vêm do TikTok ou do Instagram (capas de post).
export function eFotoDeRedeSocial(endereco: string) {
  try {
    return /(tiktokcdn|muscdn|cdninstagram|fbcdn)/.test(new URL(endereco).hostname);
  } catch {
    return false;
  }
}

const Veredito = z.object({ mostra_o_prato: z.boolean() });

// A foto mostra este prato pronto, com clareza? (Haiku, uma fração de centavo.)
export async function mostraOPrato(endereco: string, prato: Prato): Promise<boolean> {
  const resposta = await fetch(endereco, { headers: { "User-Agent": AGENTE }, signal: AbortSignal.timeout(10_000) }).catch(
    () => null,
  );
  const tipo = resposta?.headers.get("content-type")?.split(";")[0].trim() ?? "";
  if (!resposta?.ok || !/^image\/(jpeg|png|webp)$/.test(tipo)) return false;
  const dados = Buffer.from(await resposta.arrayBuffer());
  if (dados.length > 3_700_000) return false;
  const veredito = await clienteIa().beta.messages.parse({
    model: "claude-haiku-5-5",
    max_tokens: 1000,
    output_config: { effort: "low", format: betaZodOutputFormat(Veredito) },
    system:
      "Você confere a foto de capa de uma receita num livro de receitas de família. mostra_o_prato = true só se a foto mostra o prato pronto com clareza, como capa de livro de receitas (um título pequeno por cima pode). false se mostra principalmente uma pessoa, um texto grande, a receita escrita, uma planilha ou tela, ingredientes crus, ou outro prato.",
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: tipo as "image/jpeg" | "image/png" | "image/webp", data: dados.toString("base64") } },
          { type: "text", text: `Prato: ${prato.titulo}` },
        ],
      },
    ],
  });
  return veredito.parsed_output?.mostra_o_prato === true;
}

// Páginas de receita do prato achadas na busca da web (a ferramenta de busca da Anthropic,
// cerca de 1 centavo de dólar por busca), e a foto do prato que cada página publica.
export async function fotosDaWeb(prato: Prato, quantas = 8): Promise<Candidata[]> {
  const resposta = await clienteIa().beta.messages.create({
    model: "claude-haiku-5-5",
    max_tokens: 4000,
    output_config: { effort: "low" },
    tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 2 }],
    system:
      "Você acha páginas de receita com foto do prato pronto. Faça uma busca na web pelo nome do prato com a palavra receita, no idioma do prato (português para pratos brasileiros ou portugueses). Depois responda só \"ok\".",
    messages: [{ role: "user", content: sobreOPrato(prato) }],
  });
  const paginas: string[] = [];
  for (const bloco of resposta.content) {
    if (bloco.type !== "web_search_tool_result" || !Array.isArray(bloco.content)) continue;
    for (const resultado of bloco.content) {
      if (resultado.type === "web_search_result" && !paginas.includes(resultado.url)) paginas.push(resultado.url);
    }
  }
  const fotos = await Promise.all(paginas.slice(0, 10).map((pagina) => fotosDoLink(pagina).catch((): string[] => [])));
  const vistas = new Set<string>();
  return fotos
    .flatMap((daPagina) => daPagina.slice(0, 1))
    .filter((foto) => !vistas.has(foto) && vistas.add(foto))
    .slice(0, quantas)
    .map((foto) => ({ miniatura: foto, grande: foto, fonte: "web" as const }));
}

const semMiniatura = ({ miniatura, grande, fonte }: Candidata): Candidata => ({ miniatura, grande, fonte });

const Ranking = z.object({ fotos: z.array(z.number().int()) });

// Das fotos achadas, as que mostram este prato, da melhor para a pior (Haiku olha todas).
// Se a IA aprovar menos que "minimo", completa com as outras, na ordem em que vieram.
export async function melhoresFotos(prato: Prato, candidatas: Candidata[], quantas = 6, minimo = 3): Promise<Candidata[]> {
  const lista = (await Promise.all(candidatas.slice(0, 16).map(comMiniatura))).filter((candidata) => candidata !== null);
  if (lista.length <= 1) return lista.map(semMiniatura);
  const ranking = await clienteIa()
    .beta.messages.parse({
      model: "claude-haiku-5-5",
      max_tokens: 1000,
      output_config: { effort: "low", format: betaZodOutputFormat(Ranking) },
      system:
        "Você ajuda a escolher a foto de capa de uma receita num livro de receitas de família. Liste os números das fotos que mostram ESTE prato pronto, da mais bonita para a menos bonita. Deixe de fora fotos de outro prato, com pessoas em destaque, texto grande, logotipos, embalagens, prints de tela ou ingredientes crus.",
      messages: [
        {
          role: "user",
          content: [
            ...lista.flatMap((candidata, indice) => [
              { type: "text" as const, text: `Foto ${indice + 1}:` },
              { type: "image" as const, source: { type: "base64" as const, ...candidata.imagem } },
            ]),
            { type: "text", text: sobreOPrato(prato) },
          ],
        },
      ],
    })
    .catch(() => null);
  const aprovadas = (ranking?.parsed_output?.fotos ?? []).filter((n) => n >= 1 && n <= lista.length);
  const ordem = [...new Set(aprovadas)].map((n) => lista[n - 1]);
  for (const candidata of lista) {
    if (ordem.length >= minimo) break;
    if (!ordem.includes(candidata)) ordem.push(candidata);
  }
  return ordem.slice(0, quantas).map(semMiniatura);
}
