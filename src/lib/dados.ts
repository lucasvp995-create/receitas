import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  semAcento,
  type Comentario,
  type ItemCompra,
  type Pessoa,
  type Receita,
  type ResumoReceita,
  type Secao,
  type Versao,
  type VersaoRecente,
} from "@/lib/livro";

// O autor vem pela chave explícita: perfis tem dois caminhos até receitas (autor e favoritos).
const CAMPOS_RESUMO =
  "id, titulo, secao, pais, categoria, tempo_minutos, foto_capa, autor:perfis!receitas_autor_id_fkey(nome, avatar_url)";

export type Membro = { id: string; nome: string; avatar_url: string | null };

// Quem está lendo o livro. Sem login vai para /login; sem convite, para /sem-acesso.
export const getMembro = cache(async (): Promise<Membro> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id) redirect("/login");

  const { data: perfil } = await supabase
    .from("perfis")
    .select("id, nome, avatar_url")
    .eq("id", id)
    .maybeSingle();
  if (!perfil) redirect("/sem-acesso");
  return perfil;
});

export async function contarPorSecao() {
  const supabase = await createClient();
  const { data } = await supabase.from("receitas").select("secao");
  const contagem: Record<Secao, number> = { salgado: 0, doce: 0, bebidas: 0 };
  for (const { secao } of data ?? []) contagem[secao as Secao]++;
  return contagem;
}

// Receitas sem foto: ganham a foto do link de origem ou uma foto ilustrativa.
export async function capasQueFaltam() {
  const supabase = await createClient();
  const { count } = await supabase.from("receitas").select("id", { count: "exact", head: true }).is("foto_capa", null);
  return count ?? 0;
}

export async function receitasRecentes(limite = 6) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("receitas")
    .select(CAMPOS_RESUMO)
    .order("criado_em", { ascending: false })
    .limit(limite);
  return (data ?? []) as unknown as ResumoReceita[];
}

export type ReceitaDoCapitulo = ResumoReceita & {
  tipo: string | null;
  criado_em: string;
  amassavas: number;
  // Título, ingredientes etc. em minúsculas sem acento, para a busca por "frango".
  texto_busca: string;
};

// O capítulo com o que a navegação precisa. Sem a coluna "tipo" (0010_tipos.sql ainda não
// rodou), funciona igual e avisa com temTipo = false.
export async function receitasDoCapitulo(secao: Secao) {
  const supabase = await createClient();
  const campos = `${CAMPOS_RESUMO}, criado_em, texto_busca, amassavas(count)`;
  let temTipo = true;
  const comTipo = await supabase.from("receitas").select(`${campos}, tipo`).eq("secao", secao);
  let data: unknown[] | null = comTipo.data;
  if (comTipo.error) {
    temTipo = false;
    const semTipo = await supabase.from("receitas").select(campos).eq("secao", secao);
    if (semTipo.error) console.error("receitasDoCapitulo", secao, semTipo.error);
    data = semTipo.data;
  }
  type Linha = Omit<ReceitaDoCapitulo, "amassavas" | "tipo"> & { tipo?: string | null; amassavas: { count: number }[] };
  const receitas = ((data ?? []) as unknown as Linha[]).map(({ amassavas, ...r }) => ({
    ...r,
    tipo: r.tipo ?? null,
    amassavas: amassavas?.[0]?.count ?? 0,
  })) satisfies ReceitaDoCapitulo[];
  return { receitas, temTipo };
}

export async function buscarReceitas(termo: string) {
  const palavras = semAcento(termo).split(/\s+/).filter(Boolean).slice(0, 5);
  if (palavras.length === 0) return [];
  const supabase = await createClient();
  let consulta = supabase.from("receitas").select(CAMPOS_RESUMO);
  for (const palavra of palavras) {
    consulta = consulta.ilike("texto_busca", `%${palavra.replace(/[%_\\]/g, "")}%`);
  }
  const { data } = await consulta.order("titulo").limit(60);
  return (data ?? []) as unknown as ResumoReceita[];
}

export async function getReceita(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("receitas")
    .select("*, autor:perfis!receitas_autor_id_fkey(nome, avatar_url)")
    .eq("id", id)
    .maybeSingle();
  // Um erro aqui virava "Página arrancada" sem pista nenhuma; agora fica no log da Vercel.
  if (error) console.error("getReceita", id, error);
  return data as Receita | null;
}

const PESSOA = "autor:perfis(nome, avatar_url)";

// Tudo o que a família fez em volta de uma receita: versões, amassavas, comentários.
export async function getFamiliaDaReceita(receitaId: string) {
  const supabase = await createClient();
  const [versoes, amassavas, comentarios, favorito] = await Promise.all([
    supabase
      .from("versoes")
      .select(`id, foto_url, recado, criado_em, autor_id, ${PESSOA}, amassavas(autor_id, ${PESSOA})`)
      .eq("receita_id", receitaId)
      .order("criado_em", { ascending: false }),
    supabase.from("amassavas").select(`autor_id, ${PESSOA}`).eq("receita_id", receitaId).order("criado_em"),
    supabase
      .from("comentarios")
      .select(`id, texto, criado_em, autor_id, ${PESSOA}`)
      .eq("receita_id", receitaId)
      .order("criado_em"),
    supabase.from("favoritos").select("receita_id").eq("receita_id", receitaId).maybeSingle(),
  ]);
  return {
    versoes: (versoes.data ?? []) as unknown as Versao[],
    amassavas: (amassavas.data ?? []) as unknown as { autor_id: string; autor: Pessoa | null }[],
    comentarios: (comentarios.data ?? []) as unknown as Comentario[],
    favorito: Boolean(favorito.data),
  };
}

export async function versoesRecentes(limite = 8) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("versoes")
    .select(`id, foto_url, criado_em, ${PESSOA}, receita:receitas(id, titulo, secao)`)
    .order("criado_em", { ascending: false })
    .limit(limite);
  return (data ?? []) as unknown as VersaoRecente[];
}

export async function receitasFavoritas() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("favoritos")
    .select(`receita:receitas(${CAMPOS_RESUMO})`)
    .order("criado_em", { ascending: false });
  return ((data ?? []) as unknown as { receita: ResumoReceita | null }[])
    .map((linha) => linha.receita)
    .filter((receita): receita is ResumoReceita => Boolean(receita));
}

// A foto da conta Google, para poder voltar a ela no perfil.
export async function fotoDoGoogle() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const metadados = (data?.claims?.user_metadata ?? {}) as { avatar_url?: string; picture?: string };
  return metadados.avatar_url ?? metadados.picture ?? null;
}

// O que o livro já tem e o que a família mais amassou, para orientar as sugestões.
export async function gostoDaFamilia() {
  const supabase = await createClient();
  const [receitas, amassavas] = await Promise.all([
    supabase.from("receitas").select("id, titulo").order("criado_em", { ascending: false }).limit(300),
    supabase.from("amassavas").select("receita_id").not("receita_id", "is", null),
  ]);
  const titulos = new Map((receitas.data ?? []).map((r) => [r.id as string, r.titulo as string]));
  const contagem = new Map<string, number>();
  for (const { receita_id } of amassavas.data ?? []) {
    contagem.set(receita_id, (contagem.get(receita_id) ?? 0) + 1);
  }
  const favoritas = [...contagem.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([id]) => titulos.get(id))
    .filter((titulo): titulo is string => Boolean(titulo));
  return { noLivro: [...titulos.values()], favoritas };
}

export async function listaDeCompras() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("compras")
    .select("id, texto, receita_id, receita_titulo, feito")
    .order("criado_em");
  return (data ?? []) as ItemCompra[];
}

// O livro inteiro (ou um capítulo) para imprimir, na ordem do sumário.
export async function receitasParaImprimir(secao: Secao | null) {
  const supabase = await createClient();
  let consulta = supabase.from("receitas").select("*, autor:perfis!receitas_autor_id_fkey(nome, avatar_url)");
  if (secao) consulta = consulta.eq("secao", secao);
  const { data } = await consulta.order("titulo");
  const ordem = { salgado: 0, doce: 1, bebidas: 2 };
  return ((data ?? []) as Receita[]).sort((a, b) => ordem[a.secao] - ordem[b.secao]);
}

// Para a festa de "Nova receita desbloqueada": quantas receitas a pessoa já pôs no livro, e o livro todo.
export async function contarMinhasReceitas(autorId: string) {
  const supabase = await createClient();
  const [minhas, todas] = await Promise.all([
    supabase.from("receitas").select("id", { count: "exact", head: true }).eq("autor_id", autorId),
    supabase.from("receitas").select("id", { count: "exact", head: true }),
  ]);
  return { minhas: minhas.count ?? 0, livro: todas.count ?? 0 };
}

// Marcos do livro da família: 50, 100, 150... até 300, depois de 100 em 100, e de 250 em 250 após 1000.
export function marcoAlcancado(total: number) {
  if (total < 50) return 0;
  if (total < 300) return Math.floor(total / 50) * 50;
  if (total < 1000) return Math.floor(total / 100) * 100;
  return Math.floor(total / 250) * 250;
}
export function proximoMarco(marco: number) {
  return marco < 300 ? marco + 50 : marco < 1000 ? marco + 100 : marco + 250;
}

export type Marco = {
  marco: number;
  total: number;
  proximo: number;
  // A receita que fez o livro chegar ao marco (a 100ª, por exemplo) e quem pôs.
  daVez: { id: string; titulo: string; autor: Pessoa | null } | null;
  familia: (Pessoa & { id: string; receitas: number })[];
};

// A festa da família só aparece se o marco foi batido nos últimos 30 dias:
// um celular novo não comemora de novo os 100 de meses atrás.
const DIAS_DA_FESTA = 30;

// Volta o marco mesmo se antigo (recente: false), para o ?festa=1 poder mostrar de novo.
export const marcoDaFamilia = cache(async (): Promise<(Marco & { recente: boolean }) | null> => {
  const supabase = await createClient();
  const [{ data: receitas }, { data: perfis }] = await Promise.all([
    supabase.from("receitas").select("id, titulo, autor_id, criado_em").order("criado_em").order("id"),
    supabase.from("perfis").select("id, nome, avatar_url").order("criado_em"),
  ]);
  const lista = receitas ?? [];
  const marco = marcoAlcancado(lista.length);
  if (!marco) return null;

  const daVez = lista[marco - 1];
  const recente = Date.now() - new Date(daVez.criado_em).getTime() < DIAS_DA_FESTA * 86_400_000;

  const porAutor = new Map<string, number>();
  for (const r of lista) porAutor.set(r.autor_id, (porAutor.get(r.autor_id) ?? 0) + 1);
  const familia = (perfis ?? []).map((p) => ({ ...p, receitas: porAutor.get(p.id) ?? 0 }));
  const autor = familia.find((p) => p.id === daVez.autor_id);

  return {
    marco,
    recente,
    total: lista.length,
    proximo: proximoMarco(marco),
    daVez: { id: daVez.id, titulo: daVez.titulo, autor: autor ? { nome: autor.nome, avatar_url: autor.avatar_url } : null },
    familia,
  };
});
