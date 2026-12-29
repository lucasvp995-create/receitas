import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { CATEGORIAS, PAISES, type Rascunho } from "@/lib/livro";
import { ErroDocumento, eDocx, lerDocx, type ImagemDoc } from "@/lib/documento";

// Lê uma receita de um site, de um vídeo do YouTube, de fotos ou de um texto colado
// e devolve um rascunho já no formato do livro, em português do Brasil.

const LIMITE_TEXTO = 150_000;
// Texto da página mandado à IA: o bastante para uma receita, pouco para ler rápido.
const LIMITE_PAGINA = 40_000;
const NAVEGADOR = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
  "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
};

// O que se leu de um link: o texto para a IA e fotos do prato para a capa.
type Lido = { texto: string; fotos: string[] };

export class ErroImportacao extends Error {}

// Traduz as falhas da API da Anthropic numa frase que diz à família o que aconteceu
// (e a quem configura o app, o que conferir na Vercel ou no Console da Anthropic).
export function mensagemDaIa(erro: unknown) {
  if (erro instanceof Anthropic.AuthenticationError) {
    return "A chave da IA (ANTHROPIC_API_KEY) na Vercel está errada ou foi apagada. Confira a chave e publique de novo.";
  }
  if (erro instanceof Anthropic.PermissionDeniedError) {
    return "A conta da Anthropic não tem permissão para usar a IA. Confira a conta no Console da Anthropic.";
  }
  if (erro instanceof Anthropic.BadRequestError && /credit|billing|balance/i.test(erro.message)) {
    return "A conta da Anthropic está sem créditos. Adicione créditos em Billing no Console da Anthropic.";
  }
  if (erro instanceof Anthropic.NotFoundError) {
    return "O modelo de IA usado pelo app não foi encontrado. O app precisa de uma atualização.";
  }
  if (erro instanceof Anthropic.RateLimitError || erro instanceof Anthropic.InternalServerError) {
    return "A IA está ocupada agora. Tente de novo em um minuto.";
  }
  if (erro instanceof Anthropic.APIConnectionTimeoutError) {
    return "A IA demorou demais para responder. Tente de novo, ou cole só o trecho da receita.";
  }
  if (erro instanceof Anthropic.APIError && erro.status) {
    return `A IA recusou o pedido (erro ${erro.status}). Tente de novo; se continuar, avise quem cuida do app.`;
  }
  return "Algo deu errado ao ler a receita. Tente de novo.";
}

export function clienteIa() {
  if (!process.env.ANTHROPIC_API_KEY?.trim()) {
    throw new ErroImportacao(
      "A IA ainda não está configurada: falta a chave ANTHROPIC_API_KEY nas variáveis da Vercel.",
    );
  }
  // Responde antes de a Vercel derrubar a função (maxDuration = 300 s em /importar).
  return new Anthropic({ timeout: 240_000, maxRetries: 1 });
}

// Até quantas receitas guardamos de um mesmo vídeo ou página.
const MAXIMO_RECEITAS = 6;

const ReceitaLida = z.object({
  titulo: z.string(),
  secao: z.enum(["salgado", "doce", "bebidas"]),
  pais: z.string(),
  categoria: z.string().nullable(),
  descricao: z.string(),
  tempo_minutos: z.number().int().nullable(),
  porcoes: z.number().int().nullable(),
  dificuldade: z.enum(["facil", "media", "dificil"]).nullable(),
  ingredientes: z.array(z.string()),
  passos: z.array(z.string()),
  dicas: z.string().nullable(),
  credito: z.string().nullable(),
  foto_do_prato: z.number().int().nullable(),
});

// Um vídeo pode ensinar várias receitas (um jantar inteiro, "3 molhos", "5 drinks"):
// a IA devolve todas e quem importa escolhe qual guardar.
const ReceitasLidas = z.object({ receitas: z.array(ReceitaLida) });

const INSTRUCOES = `Você organiza o livro de receitas de uma família brasileira. Recebe o conteúdo de um site, de um vídeo, de fotos de um livro ou caderno, ou um texto colado, e transcreve a receita para o formato do livro.

Regras:
- Escreva tudo em português do Brasil, natural e caseiro. Traduza receitas em outros idiomas, inclusive o nome quando houver um nome comum em português (mantenha nomes clássicos como "Carbonara" ou "Pad thai").
- Medidas: converta onças, libras, °F, polegadas e "sticks" de manteiga para g, ml, °C e cm. "Cup" vira "xícara" e "tablespoon"/"teaspoon" viram "colher (sopa)"/"colher (chá)".
- Ingredientes: um por item, com a quantidade no começo ("200 g de farinha de trigo", "2 ovos", "Sal a gosto"). Se a receita tem partes (massa, recheio, molho), crie um item de subtítulo terminado em dois-pontos, como "Para o molho:", antes dos ingredientes daquela parte.
- Passos: um por item, sem numeração, em frases curtas no imperativo. Inclua temperaturas e tempos que a fonte der.
- Não invente ingredientes nem quantidades que a fonte não dá. Se a fonte não informa o rendimento, estime as porções pelas quantidades; se não informa o tempo total, estime somando os tempos dos passos.
- secao: "salgado", "doce" ou "bebidas" (drinks, sucos, cafés, licores).
- pais: o país de origem do prato, em português. Prefira um destes nomes: ${PAISES.join(", ")}.
- categoria: de preferência uma destas: ${CATEGORIAS.join(", ")}.
- descricao: uma frase curta e acolhedora sobre o prato (até 25 palavras), sem exageros.
- dicas: segredos, substituições e sugestões que a fonte der, em texto corrido; null se não houver.
- credito: quem criou a receita, como deve aparecer em "Receita de …": o nome do chef, do canal do vídeo, do autor do blog (o "author" do JSON-LD) ou do livro, como "Joshua Weissman", "Rita Lobo" ou "Panelinha". Use o nome da pessoa em vez do nome do site quando a fonte der os dois. null se a fonte não disser (texto colado ou foto sem autor).
- Ignore propagandas, comentários de leitores e histórias que não sejam da receita.
- Capa de post do TikTok ou do Instagram, marcada [Foto 1]: use foto_do_prato = 1 só se ela mostra o prato pronto com clareza (pode ter um título pequeno por cima). Use null se ela mostra principalmente uma pessoa, um texto grande, ingredientes crus ou a receita escrita.
- Mais de uma receita: se a fonte ensina várias receitas completas (um vídeo com entrada, prato e sobremesa, "3 molhos para massa", um post com vários drinks), devolva cada uma como um item separado de "receitas", na ordem em que aparecem, cada uma com seus próprios ingredientes e passos. Uma receita com partes (massa e recheio, bolo e cobertura) é uma receita só. No máximo ${MAXIMO_RECEITAS}.
- Só conta como receita o que a fonte ensina de fato, com ingredientes e modo de fazer. Ignore pratos só citados, mostrados de passagem ou anunciados para outro vídeo, e ignore partes do vídeo sobre outros assuntos (viagem, conversa, produtos, rotina).
- foto_do_prato: quando a fonte é um documento com fotos marcadas no texto como [Foto N], o número N da foto que mostra ESTE prato pronto (a que serviria de capa). Use null se nenhuma foto mostra o prato pronto: print de planilha, tabela, tela de celular ou de site, foto de texto ou da página escrita, ingredientes soltos, logotipo e sempre que a fonte não tiver fotos numeradas.
- Se a fonte não tiver nenhuma receita, devolva "receitas" vazia.`;

const PEDIDO_QUAL = (qual: string) =>
  `\n\nQuem está importando quer só esta receita da fonte: "${qual}". Devolva em "receitas" só a receita (ou as receitas) que corresponde a esse pedido; se nenhuma corresponder, devolva todas as que houver.`;

function textoDoHtml(html: string) {
  return html
    .replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|li|h[1-6]|div|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, decimal) => String.fromCodePoint(Number(decimal)))
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

// Muitos blogs de receita publicam a receita estruturada (schema.org/Recipe) em JSON-LD.
function receitaEstruturada(html: string) {
  const blocos = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)];
  return blocos.map((bloco) => bloco[1].trim()).filter((json) => /"Recipe"/.test(json));
}

// A foto do prato que a página publica: a "image" da receita no JSON-LD, ou a og:image.
function fotoDoJson(valor: unknown): string | null {
  if (!valor) return null;
  if (typeof valor === "string") return valor;
  if (Array.isArray(valor)) {
    for (const item of valor) {
      const foto = fotoDoJson(item);
      if (foto) return foto;
    }
    return null;
  }
  if (typeof valor === "object" && "url" in valor) return fotoDoJson((valor as { url: unknown }).url);
  return null;
}

function receitasDoJson(valor: unknown): Record<string, unknown>[] {
  if (Array.isArray(valor)) return valor.flatMap(receitasDoJson);
  if (!valor || typeof valor !== "object") return [];
  const objeto = valor as Record<string, unknown>;
  const tipo = objeto["@type"];
  const eReceita = tipo === "Recipe" || (Array.isArray(tipo) && tipo.includes("Recipe"));
  return [...(eReceita ? [objeto] : []), ...receitasDoJson(objeto["@graph"])];
}

function fotoDaPagina(html: string, base: URL): string | null {
  let foto: string | null = null;
  for (const json of receitaEstruturada(html)) {
    try {
      foto = receitasDoJson(JSON.parse(json)).map((receita) => fotoDoJson(receita.image)).find(Boolean) ?? null;
    } catch {
      continue;
    }
    if (foto) break;
  }
  foto ??= meta(html, "og:image") ?? meta(html, "twitter:image");
  if (!foto) return null;
  try {
    return new URL(foto, base).toString();
  } catch {
    return null;
  }
}

function verificarLink(texto: string) {
  let url: URL;
  try {
    url = new URL(texto.trim());
  } catch {
    throw new ErroImportacao("Esse link não parece válido. Copie o endereço completo, começando com https://");
  }
  const privado = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|\[?::1\]?$|0\.)/;
  if (!/^https?:$/.test(url.protocol) || privado.test(url.hostname)) {
    throw new ErroImportacao("Só consigo abrir links de sites públicos (https://…).");
  }
  return url;
}

async function baixar(url: string) {
  const resposta = await fetch(url, {
    headers: NAVEGADOR,
    redirect: "follow",
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
  if (!resposta?.ok) {
    throw new ErroImportacao("Não consegui abrir esse link. O site pode estar bloqueando leitores; tente uma foto ou cole o texto da receita.");
  }
  return resposta.text();
}

export function eYoutube(url: URL) {
  return /(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(url.hostname);
}

function jsonDepoisDe(html: string, marcador: string) {
  const inicio = html.indexOf(marcador);
  if (inicio < 0) return null;
  const abre = html.indexOf("{", inicio);
  let profundidade = 0;
  let emTexto = false;
  for (let i = abre; i < html.length; i++) {
    const c = html[i];
    if (emTexto) {
      if (c === "\\") i++;
      else if (c === '"') emTexto = false;
    } else if (c === '"') emTexto = true;
    else if (c === "{") profundidade++;
    else if (c === "}" && --profundidade === 0) {
      try {
        return JSON.parse(html.slice(abre, i + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

type Legenda = { baseUrl: string; languageCode: string; kind?: string };
type Video = { titulo: string; canal: string; descricao: string; legendas: string; idioma?: string };

function idDoVideo(url: URL) {
  if (url.hostname.endsWith("youtu.be")) return url.pathname.slice(1, 12);
  return url.searchParams.get("v") ?? url.pathname.match(/\/(?:shorts|embed|live)\/([\w-]{11})/)?.[1] ?? null;
}

// A API oficial do YouTube devolve a descrição completa e funciona de qualquer servidor.
type ResultadoApi = { video: Video } | { problema: string };

async function videoPelaApi(id: string): Promise<ResultadoApi> {
  const chave = process.env.YOUTUBE_API_KEY?.trim();
  if (!chave) {
    return { problema: "falta a chave YOUTUBE_API_KEY nas variáveis da Vercel (e publicar de novo depois de adicionar)" };
  }
  const resposta = await fetch(
    `https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${id}&key=${encodeURIComponent(chave)}`,
    { signal: AbortSignal.timeout(10_000) },
  ).catch(() => null);
  if (!resposta) return { problema: "a API do YouTube não respondeu" };
  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    const motivo: string = dados?.error?.errors?.[0]?.reason ?? dados?.error?.status ?? "";
    console.error("youtube api", resposta.status, JSON.stringify(dados?.error ?? {}));
    if (/accessNotConfigured|SERVICE_DISABLED/i.test(motivo) || /has not been used|is disabled/i.test(dados?.error?.message ?? "")) {
      return { problema: "a YouTube Data API v3 não está ativada no projeto do Google Cloud dessa chave" };
    }
    if (/keyInvalid|API_KEY_INVALID|badRequest/i.test(motivo) || resposta.status === 400) {
      return { problema: "a chave YOUTUBE_API_KEY é inválida (confira se foi copiada inteira)" };
    }
    if (/quota/i.test(motivo)) return { problema: "a cota diária grátis da API do YouTube acabou; amanhã volta" };
    if (resposta.status === 403) {
      return { problema: "o Google recusou a chave YOUTUBE_API_KEY (confira as restrições da chave no Google Cloud)" };
    }
    return { problema: `a API do YouTube deu erro ${resposta.status}` };
  }
  const trecho = dados?.items?.[0]?.snippet;
  if (!trecho) return { problema: "o vídeo não existe ou é privado" };
  return { video: { titulo: trecho.title, canal: trecho.channelTitle, descricao: trecho.description ?? "", legendas: "" } };
}

// A página do vídeo traz também as legendas, mas o YouTube às vezes pede login a servidores.
async function videoPelaPagina(id: string): Promise<Video | null> {
  const resposta = await fetch(`https://www.youtube.com/watch?v=${id}`, {
    headers: NAVEGADOR,
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!resposta?.ok) return null;
  const player = jsonDepoisDe(await resposta.text(), "ytInitialPlayerResponse");
  const detalhes = player?.videoDetails;
  if (!detalhes) return null;

  const faixas: Legenda[] = player.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
  const faixa =
    faixas.find((f) => f.kind !== "asr" && f.languageCode.startsWith("pt")) ??
    faixas.find((f) => f.kind !== "asr") ??
    faixas[0];
  let legendas = "";
  if (faixa) {
    const resposta = await fetch(`${faixa.baseUrl}&fmt=json3`, {
      headers: NAVEGADOR,
      signal: AbortSignal.timeout(15_000),
    }).catch(() => null);
    const dados = resposta?.ok ? await resposta.json().catch(() => null) : null;
    legendas = (dados?.events ?? [])
      .flatMap((evento: { segs?: { utf8: string }[] }) => evento.segs ?? [])
      .map((seg: { utf8: string }) => seg.utf8)
      .join("")
      .replace(/\s+/g, " ")
      .trim();
  }
  return {
    titulo: detalhes.title,
    canal: detalhes.author,
    descricao: detalhes.shortDescription ?? "",
    legendas,
    idioma: faixa?.languageCode,
  };
}

// Muitos cozinheiros só põem na descrição um link para a receita no site deles.
const NAO_E_RECEITA =
  /(^|\.)(youtube\.com|youtu\.be|instagram\.com|tiktok\.com|facebook\.com|fb\.me|twitter\.com|x\.com|threads\.net|pinterest\.com|patreon\.com|discord\.gg|twitch\.tv|spotify\.com|apple\.com|amazon\.[a-z.]+|amzn\.to|linktr\.ee|shopify\.com|snapchat\.com)$/;

function linksDaDescricao(descricao: string) {
  const vistos = new Set<string>();
  const links: URL[] = [];
  for (const [bruto] of descricao.matchAll(/https?:\/\/[^\s<>"')\]]+/g)) {
    let url: URL;
    try {
      url = verificarLink(bruto.replace(/[.,;:!?]+$/, ""));
    } catch {
      continue;
    }
    if (NAO_E_RECEITA.test(url.hostname) || vistos.has(url.href)) continue;
    vistos.add(url.href);
    links.push(url);
  }
  // Primeiro os que parecem página de receita.
  return links.sort((a, b) => Number(/recipe|receita|post/i.test(b.pathname)) - Number(/recipe|receita|post/i.test(a.pathname)));
}

async function receitaDosLinks(descricao: string): Promise<Lido | null> {
  for (const url of linksDaDescricao(descricao).slice(0, 3)) {
    const pagina = await lerSite(url).catch(() => null);
    if (pagina && /JSON-LD|ingredient|ingrediente/i.test(pagina.texto)) {
      return { texto: `Página da receita linkada na descrição (${url}):\n${pagina.texto}`, fotos: pagina.fotos };
    }
  }
  return null;
}

// Transcrição do que é falado no vídeo (YouTube, Instagram, TikTok), pela Supadata.
// Só é chamada quando a descrição e os links não trazem a receita: o plano grátis tem 100 por mês.
const API_TRANSCRICAO = "https://api.supadata.ai/v1/transcript";

function pareceReceita(texto: string) {
  const sinais = texto.match(
    /ingredient|ingrediente|\b\d+\s?(g|kg|ml|l|oz|lb|cups?|xícaras?|colher(es)?|tbsp|tsp)\b|modo de preparo|instructions|method/gi,
  );
  return (sinais?.length ?? 0) >= 3;
}

async function transcricao(url: string): Promise<string | null> {
  const chave = process.env.SUPADATA_API_KEY?.trim();
  if (!chave) return null;
  const pedir = (endereco: string) =>
    fetch(endereco, { headers: { "x-api-key": chave }, signal: AbortSignal.timeout(30_000) })
      .then(async (r) => ({ ok: r.ok, status: r.status, dados: await r.json().catch(() => null) }))
      .catch(() => null);

  let resposta = await pedir(`${API_TRANSCRICAO}?url=${encodeURIComponent(url)}&text=true&mode=auto`);
  if (!resposta?.ok) {
    if (resposta) console.error("supadata", resposta.status, JSON.stringify(resposta.dados));
    return null;
  }
  // Vídeos longos ou sem legenda viram um trabalho assíncrono: espera até ~1 minuto.
  const trabalho: string | undefined = resposta.dados?.jobId;
  for (let tentativa = 0; trabalho && tentativa < 12; tentativa++) {
    await new Promise((pronto) => setTimeout(pronto, 5_000));
    resposta = await pedir(`${API_TRANSCRICAO}/${trabalho}`);
    const situacao = resposta?.dados?.status;
    if (situacao === "completed") break;
    if (!resposta?.ok || situacao === "failed") return null;
  }
  const conteudo = resposta?.dados?.content;
  const texto = typeof conteudo === "string" ? conteudo : Array.isArray(conteudo) ? conteudo.map((c) => c.text).join(" ") : "";
  return texto.trim() ? texto.trim().slice(0, 60_000) : null;
}

// Do vídeo usamos o título, a descrição (onde muita gente escreve a receita) e as legendas.
async function lerYoutube(url: URL): Promise<Lido> {
  const id = idDoVideo(url);
  if (!id) throw new ErroImportacao("Não reconheci esse link do YouTube. Copie o link pelo botão Compartilhar do vídeo.");
  const [resultadoApi, pagina] = await Promise.all([videoPelaApi(id), videoPelaPagina(id)]);
  const api = "video" in resultadoApi ? resultadoApi.video : null;
  const video = pagina ?? api;
  const descricao = video
    ? api?.descricao && api.descricao.length > video.descricao.length
      ? api.descricao
      : video.descricao
    : "";
  const linkada = descricao ? await receitaDosLinks(descricao) : null;
  const falada =
    !linkada && !video?.legendas && !pareceReceita(descricao) ? await transcricao(`https://www.youtube.com/watch?v=${id}`) : null;

  if (!video && !falada) {
    const motivo = "problema" in resultadoApi ? ` Motivo: ${resultadoApi.problema}.` : "";
    throw new ErroImportacao(
      `O YouTube não deixou ler esse vídeo.${motivo} Enquanto isso, abra a descrição do vídeo, copie a receita e cole na aba Texto.`,
    );
  }
  if (!descricao.trim() && !video?.legendas && !falada) {
    throw new ErroImportacao(
      "Esse vídeo não tem descrição escrita e não consegui ouvir o que é falado nele. Cole o texto ou mande um print.",
    );
  }
  return {
    texto: [
      video ? `Vídeo do YouTube: ${video.titulo}` : "Vídeo do YouTube",
      video ? `Canal: ${video.canal}` : "",
      descricao ? `Descrição do vídeo:\n${descricao}` : "",
      video?.legendas ? `Legendas do vídeo (${video.idioma}):\n${video.legendas}` : "",
      linkada?.texto ?? "",
      falada ? `Transcrição do que é falado no vídeo:\n${falada}` : "",
    ]
      .filter(Boolean)
      .join("\n\n"),
    // A miniatura do vídeo em alta (nem todo vídeo tem), a comum, ou a foto da página linkada.
    fotos: [`https://i.ytimg.com/vi/${id}/maxresdefault.jpg`, `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, ...(linkada?.fotos ?? [])],
  };
}

async function lerSite(url: URL): Promise<Lido> {
  const html = await baixar(url.toString());
  const titulo = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? "";
  const estruturada = receitaEstruturada(html);
  // Com a receita estruturada, um pedaço do texto basta para dicas; sem ela, vai mais texto.
  const texto = textoDoHtml(html).slice(0, estruturada.length ? 8_000 : LIMITE_PAGINA);
  const foto = fotoDaPagina(html, url);
  return {
    texto: [
      `Página: ${titulo}`,
      estruturada.length ? `Receita estruturada da página (JSON-LD):\n${estruturada.join("\n").slice(0, 60_000)}` : "",
      `Texto da página:\n${texto}`,
    ]
      .filter(Boolean)
      .join("\n\n"),
    fotos: foto ? [foto] : [],
  };
}

// Instagram e TikTok: a legenda do post e a imagem de capa (muita gente põe a receita
// escrita na capa). Se a legenda não tem a receita, ouvimos o vídeo (transcricao).
export function eRedeSocial(url: URL) {
  return /(^|\.)(instagram\.com|tiktok\.com)$/.test(url.hostname);
}

type Post = { texto: string; imagem: string | null };

function meta(html: string, nome: string) {
  const valor =
    html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${nome}["'][^>]+content=["']([^"']*)["']`, "i"))?.[1] ??
    html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${nome}["']`, "i"))?.[1];
  return valor ? textoDoHtml(valor) : null;
}

async function lerTiktok(url: URL): Promise<Post | null> {
  const resposta = await fetch(`https://www.tiktok.com/oembed?url=${encodeURIComponent(url.toString())}`, {
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  const dados = resposta?.ok ? await resposta.json().catch(() => null) : null;
  if (!dados?.title) return null;
  return { texto: `Post do TikTok de ${dados.author_name ?? "?"}:\n${dados.title}`, imagem: dados.thumbnail_url ?? null };
}

async function lerInstagram(url: URL): Promise<Post | null> {
  // O Instagram mostra a legenda nas etiquetas de pré-visualização de links.
  const resposta = await fetch(url.toString(), {
    headers: { "User-Agent": "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)" },
    redirect: "follow",
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!resposta?.ok) return null;
  const html = await resposta.text();
  const legenda = meta(html, "og:description") ?? meta(html, "description");
  if (!legenda) return null;
  return {
    texto: `Post do Instagram: ${meta(html, "og:title") ?? ""}\nLegenda:\n${legenda}`,
    imagem: meta(html, "og:image"),
  };
}

async function imagemEmBase64(endereco: string | null) {
  if (!endereco) return null;
  const resposta = await fetch(endereco, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
  const tipo = resposta?.headers.get("content-type") ?? "";
  if (!resposta?.ok || !/^image\/(jpeg|png|webp|gif)/.test(tipo)) return null;
  const dados = Buffer.from(await resposta.arrayBuffer());
  if (dados.length > 4_000_000) return null;
  return { media_type: tipo.split(";")[0] as "image/jpeg" | "image/png" | "image/webp" | "image/gif", data: dados.toString("base64") };
}

async function lerRedeSocial(url: URL): Promise<{ conteudo: Anthropic.Beta.BetaContentBlockParam[]; fotos: string[] }> {
  const post = url.hostname.endsWith("tiktok.com") ? await lerTiktok(url) : await lerInstagram(url);
  const falada = !post || !pareceReceita(post.texto) ? await transcricao(url.toString()) : null;
  if (!post && falada) {
    return { conteudo: [{ type: "text", text: `Fonte: ${url}\n\nTranscrição do que é falado no vídeo:\n${falada}` }], fotos: [] };
  }
  if (!post) {
    throw new ErroImportacao(
      "Não consegui abrir esse post (ele pode ser privado). Copie a legenda e use a aba Texto, ou mande um print na aba Foto.",
    );
  }
  const imagem = await imagemEmBase64(post.imagem);
  return {
    conteudo: [
      ...(imagem ? [{ type: "image" as const, source: { type: "base64" as const, ...imagem } }] : []),
      {
        type: "text",
        text: `Fonte: ${url}\n\n${post.texto}${imagem ? "\n\nA imagem [Foto 1] é a capa do post; ela pode ter a receita escrita." : ""}${falada ? `\n\nTranscrição do que é falado no vídeo:\n${falada}` : ""}`,
      },
    ],
    fotos: post.imagem ? [post.imagem] : [],
  };
}

// Google Docs e arquivos .docx no Google Drive: baixamos como Word (com as fotos).
// Só funciona se o documento estiver compartilhado com "Qualquer pessoa com o link".
function linkDoGoogle(url: URL): string[] | null {
  const download = (id: string) => `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`;
  if (url.hostname === "docs.google.com") {
    const id = url.pathname.match(/^\/document\/(?:u\/\d+\/)?d\/([\w-]+)/)?.[1];
    // Um Google Docs exporta como Word; um .docx guardado no Drive (aberto no Docs, "rtpof=true")
    // só baixa pelo Drive.
    return id ? [`https://docs.google.com/document/d/${id}/export?format=docx`, download(id)] : null;
  }
  if (url.hostname === "drive.google.com") {
    const id = url.pathname.match(/\/file\/(?:u\/\d+\/)?d\/([\w-]+)/)?.[1] ?? url.searchParams.get("id");
    return id ? [download(id)] : null;
  }
  return null;
}

const DOC_PRIVADO =
  "Não consegui abrir esse documento: ele é privado. No Google Docs, toque em Compartilhar e mude o acesso para \"Qualquer pessoa com o link\", ou baixe como Word (.docx) e use a aba Documento.";

async function lerDocDoGoogle(enderecos: string[]) {
  for (const endereco of enderecos) {
    const resposta = await fetch(endereco, { redirect: "follow", signal: AbortSignal.timeout(60_000) }).catch(() => null);
    if (!resposta?.ok) continue;
    const dados = new Uint8Array(await resposta.arrayBuffer());
    // Documento privado volta como a página de login do Google, não como .docx.
    if (!eDocx(dados)) continue;
    try {
      return lerDocx(dados);
    } catch (erro) {
      if (erro instanceof ErroDocumento) throw new ErroImportacao(erro.message);
      throw erro;
    }
  }
  throw new ErroImportacao(DOC_PRIVADO);
}

// Uma foto do documento como a IA recebe: até ~3,7 MB (o limite da API é 5 MB em base64).
export type FotoDoc = { data: string; media_type: ImagemDoc["tipo"] } | null;

function fotosParaIa(imagens: ImagemDoc[]): FotoDoc[] {
  return imagens.map((imagem) =>
    imagem.dados.length > 3_700_000 ? null : { data: Buffer.from(imagem.dados).toString("base64"), media_type: imagem.tipo },
  );
}

function conteudoDoDocumento(nome: string, texto: string, fotos: FotoDoc[]): Anthropic.Beta.BetaContentBlockParam[] {
  const blocos: Anthropic.Beta.BetaContentBlockParam[] = [];
  fotos.forEach((foto, indice) => {
    if (!foto) return;
    blocos.push({ type: "text", text: `[Foto ${indice + 1}]` });
    blocos.push({ type: "image", source: { type: "base64", ...foto } });
  });
  blocos.push({
    type: "text",
    text: `Documento${nome ? ` "${nome}"` : ""} com a receita. As fotos acima aparecem no texto como [Foto N], no lugar onde estão no documento. Se uma foto tiver a receita escrita, leia também.\n\n${texto.slice(0, LIMITE_TEXTO)}`,
  });
  return blocos;
}

export type Entrada =
  | { tipo: "link"; url: string; qual?: string }
  | { tipo: "fotos"; imagens: string[] }
  // Um .docx aberto no celular: o texto com [Foto N] e as fotos em JPEG base64 ("" se não abriu).
  | { tipo: "documento"; nome: string; texto: string; imagens: string[] }
  | { tipo: "texto"; texto: string };

// "fotos" são endereços de fotos do prato na fonte, da melhor para a pior, para a capa.
// Num documento, "fotosDoc" são as fotos que estavam nele e "fotoDoPrato" diz, para cada
// receita, qual delas mostra o prato (índice em fotosDoc), ou null.
export type Lida = { rascunhos: Rascunho[]; fotos: string[]; fotosDoc: FotoDoc[]; fotoDoPrato: (number | null)[] };

export async function lerReceita(entrada: Entrada): Promise<Lida> {
  let conteudo: Anthropic.Beta.BetaContentBlockParam[];
  let fonte: string | null = null;
  let fotos: string[] = [];
  let fotosDoc: FotoDoc[] = [];

  const doGoogle = entrada.tipo === "link" ? linkDoGoogle(verificarLink(entrada.url)) : null;

  if (entrada.tipo === "link" && doGoogle) {
    fonte = verificarLink(entrada.url).toString();
    const lido = await lerDocDoGoogle(doGoogle);
    fotosDoc = fotosParaIa(lido.imagens);
    conteudo = conteudoDoDocumento("", lido.texto, fotosDoc);
  } else if (entrada.tipo === "documento") {
    const texto = entrada.texto.trim();
    fotosDoc = entrada.imagens
      .slice(0, 8)
      .map((dados) => (dados && dados.length < 5_000_000 ? { data: dados, media_type: "image/jpeg" as const } : null));
    if (texto.length < 20 && !fotosDoc.some(Boolean)) {
      throw new ErroImportacao("Esse documento não tem uma receita que eu consiga ler.");
    }
    conteudo = conteudoDoDocumento(entrada.nome, texto, fotosDoc);
  } else if (entrada.tipo === "link") {
    const url = verificarLink(entrada.url);
    fonte = url.toString();
    if (eRedeSocial(url)) {
      ({ conteudo, fotos } = await lerRedeSocial(url));
    } else {
      const lido = eYoutube(url) ? await lerYoutube(url) : await lerSite(url);
      const texto = lido.texto;
      fotos = lido.fotos;
      if (texto.length > LIMITE_TEXTO) {
        throw new ErroImportacao("Essa página é grande demais para ler. Tente uma foto ou cole só o trecho da receita.");
      }
      conteudo = [{ type: "text", text: `Fonte: ${fonte}\n\n${texto}` }];
    }
  } else if (entrada.tipo === "fotos") {
    if (entrada.imagens.length === 0) throw new ErroImportacao("Escolha pelo menos uma foto.");
    conteudo = [
      ...entrada.imagens.map((dados) => ({
        type: "image" as const,
        source: { type: "base64" as const, media_type: "image/jpeg" as const, data: dados },
      })),
      {
        type: "text",
        text:
          entrada.imagens.length > 1
            ? "As fotos são páginas da mesma receita, em ordem. Transcreva a receita."
            : "Transcreva a receita da foto.",
      },
    ];
  } else {
    const texto = entrada.texto.trim();
    if (texto.length < 20) throw new ErroImportacao("Cole o texto da receita, com ingredientes e modo de preparo.");
    if (texto.length > LIMITE_TEXTO) throw new ErroImportacao("Esse texto é grande demais. Cole só a receita.");
    conteudo = [{ type: "text", text: texto }];
  }

  const qual = entrada.tipo === "link" ? entrada.qual?.trim().slice(0, 200) : "";
  if (qual) {
    const ultimo = conteudo.at(-1);
    if (ultimo?.type === "text") conteudo = [...conteudo.slice(0, -1), { ...ultimo, text: ultimo.text + PEDIDO_QUAL(qual) }];
  }

  const client = clienteIa();
  const resposta = await client.beta.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 32000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(ReceitasLidas) },
    system: INSTRUCOES,
    messages: [{ role: "user", content: conteudo }],
  });

  const lidas = resposta.parsed_output?.receitas.filter((lida) => lida.ingredientes.length > 0).slice(0, MAXIMO_RECEITAS);
  if (resposta.stop_reason === "refusal" || !lidas) {
    throw new ErroImportacao("Não consegui transcrever essa receita. Tente de outro jeito.");
  }
  if (lidas.length === 0) {
    throw new ErroImportacao(
      entrada.tipo === "link"
        ? "Não encontrei a receita nesse link, nem escrita nem falada. Cole o texto ou mande um print."
        : "Não encontrei uma receita aqui. Confira se os ingredientes e o modo de preparo aparecem.",
    );
  }

  const rascunhos = lidas.map((lida): Rascunho => ({
    titulo: lida.titulo,
    secao: lida.secao,
    pais: lida.pais || "Brasil",
    categoria: lida.categoria,
    descricao: lida.descricao || null,
    tempo_minutos: lida.tempo_minutos && lida.tempo_minutos > 0 ? lida.tempo_minutos : null,
    porcoes: lida.porcoes && lida.porcoes > 0 ? lida.porcoes : null,
    dificuldade: lida.dificuldade,
    ingredientes: lida.ingredientes,
    passos: lida.passos,
    dicas: lida.dicas,
    foto_capa: null,
    fonte_url: fonte,
    credito: lida.credito?.trim().slice(0, 120) || null,
    origem: "importada",
  }));
  // A capa do TikTok ou do Instagram só vira capa se a IA viu o prato pronto nela;
  // senão a receita ganha a foto ilustrativa do prato.
  if (entrada.tipo === "link" && eRedeSocial(verificarLink(entrada.url)) && !lidas.some((lida) => lida.foto_do_prato === 1)) {
    fotos = [];
  }
  const fotoDoPrato = lidas.map((lida) => {
    const indice = (lida.foto_do_prato ?? 0) - 1;
    return indice >= 0 && fotosDoc[indice] ? indice : null;
  });
  return { rascunhos, fotos, fotosDoc, fotoDoPrato };
}

// Só as fotos de um link, sem ler a receita: para receitas antigas que ficaram sem foto.
export async function fotosDoLink(endereco: string): Promise<string[]> {
  let url: URL;
  try {
    url = verificarLink(endereco);
  } catch {
    return [];
  }
  if (eYoutube(url)) {
    const id = idDoVideo(url);
    return id ? [`https://i.ytimg.com/vi/${id}/maxresdefault.jpg`, `https://i.ytimg.com/vi/${id}/hqdefault.jpg`] : [];
  }
  if (eRedeSocial(url)) {
    const post = url.hostname.endsWith("tiktok.com") ? await lerTiktok(url) : await lerInstagram(url);
    return post?.imagem ? [post.imagem] : [];
  }
  const html = await baixar(url.toString()).catch(() => null);
  const foto = html ? fotoDaPagina(html, url) : null;
  return foto ? [foto] : [];
}

// Copia a foto do prato para o nosso Storage: links do Instagram e do TikTok expiram,
// e a página de origem pode sair do ar. Sem foto boa, a receita fica sem capa, como antes.
export async function guardarCapa(supabase: SupabaseClient, membroId: string, fotos: string[], prefixo = "") {
  for (const endereco of fotos.slice(0, 4)) {
    let url: URL;
    try {
      url = verificarLink(endereco);
    } catch {
      continue;
    }
    const resposta = await fetch(url, { headers: NAVEGADOR, redirect: "follow", signal: AbortSignal.timeout(10_000) }).catch(
      () => null,
    );
    const tipo = resposta?.headers.get("content-type")?.split(";")[0].trim() ?? "";
    const extensao = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[tipo];
    if (!resposta?.ok || !extensao) continue;
    const dados = await resposta.arrayBuffer().catch(() => null);
    // Muito pequena é ícone ou miniatura vazia; muito grande não vale guardar.
    if (!dados || dados.byteLength < 8_000 || dados.byteLength > 8_000_000) continue;
    const caminho = `${membroId}/${prefixo}${crypto.randomUUID()}.${extensao}`;
    const { error } = await supabase.storage.from("fotos").upload(caminho, dados, { contentType: tipo });
    if (error) {
      console.error("guardar capa", error);
      return null;
    }
    return supabase.storage.from("fotos").getPublicUrl(caminho).data.publicUrl;
  }
  return null;
}

// Guarda no Storage uma foto que veio de dentro de um documento.
export async function guardarFotoDoDocumento(supabase: SupabaseClient, membroId: string, foto: NonNullable<FotoDoc>) {
  const extensao = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" }[foto.media_type];
  const caminho = `${membroId}/${crypto.randomUUID()}.${extensao}`;
  const { error } = await supabase.storage
    .from("fotos")
    .upload(caminho, Buffer.from(foto.data, "base64"), { contentType: foto.media_type });
  if (error) {
    console.error("guardar foto do documento", error);
    return null;
  }
  return supabase.storage.from("fotos").getPublicUrl(caminho).data.publicUrl;
}
