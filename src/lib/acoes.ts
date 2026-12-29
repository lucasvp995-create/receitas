"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMembro, gostoDaFamilia } from "@/lib/dados";
import { createClient } from "@/lib/supabase/server";
import { eIlustracao } from "@/components/Ilustracoes";
import { eAvatarFamilia } from "@/components/AvataresFamilia";
import {
  ErroImportacao,
  fotosDoLink,
  guardarCapa,
  lerReceita,
  mensagemDaIa,
  type Entrada,
} from "@/lib/importar";
import { candidatasDoPrato, escolherCapa, fotoIlustrativa, fotosDaWeb, melhoresFotos } from "@/lib/ilustrar";
import { sugerirReceitas, type Sugestao } from "@/lib/sugerir";
import { sugerirTrocas, type OpcaoTroca } from "@/lib/trocar";
import { eRegiao } from "@/lib/regiao";
import { DIFICULDADES, eFotoIlustrativa, eSecao, type Rascunho } from "@/lib/livro";
import { acharParecidas, type Parecida } from "@/lib/parecidas";
import { escolherTipos } from "@/lib/organizar";
import { eTipoDaSecao } from "@/lib/tipos";

export type DadosReceita = {
  titulo: string;
  secao: string;
  pais: string;
  categoria: string;
  descricao: string;
  tempo_minutos: string;
  porcoes: string;
  dificuldade: string;
  ingredientes: string;
  passos: string;
  dicas: string;
  fonte_url: string;
  credito: string;
  foto_capa: string | null;
  origem?: string;
  // false quando a pessoa tirou a foto de propósito: aí não pomos uma ilustrativa.
  buscar_foto?: boolean;
};

export type ResultadoSalvar = { erro: string } | undefined;

function linhas(texto: string) {
  return texto
    .split("\n")
    .map((linha) => linha.trim())
    .filter(Boolean);
}

// "1. Cozinhe a massa" e "Passo 2 - ..." viram só o texto: a numeração é do livro.
function semNumeracao(passo: string) {
  return passo.replace(/^(passo\s*)?\d+\s*[.)\-–:]\s*/i, "");
}

function inteiro(texto: string) {
  const numero = Number.parseInt(texto, 10);
  return Number.isFinite(numero) && numero > 0 ? numero : null;
}

// Enquanto o 0004_credito.sql não roda no Supabase, a coluna "credito" não existe:
// salvamos sem ela em vez de falhar.
function semColunaCredito(erro: { code?: string; message?: string } | null) {
  return Boolean(erro && /credito/.test(erro.message ?? "") && /PGRST204|42703/.test(erro.code ?? ""));
}

function semCredito(receita: Record<string, unknown>) {
  const copia = { ...receita };
  delete copia.credito;
  return copia;
}

type Validacao = { erro: string } | { receita: Record<string, unknown> };

function validar(dados: DadosReceita): Validacao {
  const titulo = dados.titulo.trim();
  if (!titulo) return { erro: "Dê um nome para a receita." };
  if (!eSecao(dados.secao)) return { erro: "Escolha Salgado, Doce ou Bebidas." };

  const ingredientes = linhas(dados.ingredientes);
  const passos = linhas(dados.passos).map(semNumeracao).filter(Boolean);
  if (ingredientes.length === 0) return { erro: "Coloque pelo menos um ingrediente." };
  if (passos.length === 0) return { erro: "Escreva o modo de preparo." };

  const fonte = dados.fonte_url.trim();
  if (fonte && !/^https?:\/\//i.test(fonte)) {
    return { erro: "O link da fonte precisa começar com http:// ou https://" };
  }

  return {
    receita: {
      titulo,
      secao: dados.secao,
      pais: dados.pais.trim() || "Brasil",
      categoria: dados.categoria.trim() || null,
      descricao: dados.descricao.trim() || null,
      tempo_minutos: inteiro(dados.tempo_minutos),
      porcoes: inteiro(dados.porcoes),
      dificuldade: dados.dificuldade in DIFICULDADES ? dados.dificuldade : null,
      ingredientes,
      passos,
      dicas: dados.dicas.trim() || null,
      fonte_url: fonte || null,
      credito: dados.credito.trim().slice(0, 120) || null,
      foto_capa: dados.foto_capa,
    },
  };
}

export async function criarReceita(dados: DadosReceita): Promise<ResultadoSalvar> {
  const membro = await getMembro();
  const validado = validar(dados);
  if ("erro" in validado) return { erro: validado.erro };

  const supabase = await createClient();
  // Receita sem foto ganha uma foto ilustrativa do prato (a família troca depois postando a sua).
  if (!validado.receita.foto_capa && dados.buscar_foto !== false) {
    validado.receita.foto_capa = await fotoIlustrativa(supabase, membro.id, {
      titulo: validado.receita.titulo as string,
      descricao: validado.receita.descricao as string | null,
      pais: validado.receita.pais as string,
      ingredientes: validado.receita.ingredientes as string[],
    }).catch((erro) => {
      console.error("foto ilustrativa", erro);
      return null;
    });
  }
  const nova = {
    ...validado.receita,
    autor_id: membro.id,
    origem: dados.origem === "importada" || dados.origem === "sugerida" ? dados.origem : "familia",
  };
  let { data, error } = await supabase.from("receitas").insert(nova).select("id").single();
  if (semColunaCredito(error)) {
    ({ data, error } = await supabase.from("receitas").insert(semCredito(nova)).select("id").single());
  }
  if (error || !data) return { erro: "Não consegui salvar. Tente de novo." };

  revalidatePath("/", "layout");
  redirect(`/receita/${data.id}?nova=1`);
}

export async function editarReceita(id: string, dados: DadosReceita): Promise<ResultadoSalvar> {
  await getMembro();
  const validado = validar(dados);
  if ("erro" in validado) return { erro: validado.erro };

  const supabase = await createClient();
  let { data, error } = await supabase.from("receitas").update(validado.receita).eq("id", id).select("id");
  if (semColunaCredito(error)) {
    ({ data, error } = await supabase.from("receitas").update(semCredito(validado.receita)).eq("id", id).select("id"));
  }
  if (error || !data?.length) return { erro: "Não consegui salvar. Só quem adicionou a receita pode editá-la." };

  revalidatePath("/", "layout");
  redirect(`/receita/${id}`);
}

export type ResultadoImportar = { erro: string } | { rascunhos: Rascunho[] };

export async function importarReceita(entrada: Entrada): Promise<ResultadoImportar> {
  const membro = await getMembro();
  try {
    const { rascunhos, fotos, fotosDoc, fotoDoPrato } = await lerReceita(entrada);
    const supabase = await createClient();
    // A foto do prato vem junto: a do documento, a do link ou, sem nenhuma, uma ilustrativa.
    // Quem confere pode trocar ou tirar antes de salvar. Com várias receitas na mesma fonte,
    // cada uma fica com a sua foto do documento; a foto do link é a mesma para todas.
    const doLink = fotos.length ? await guardarCapa(supabase, membro.id, fotos).catch(() => null) : null;
    const comFoto = await Promise.all(
      rascunhos.map(async (rascunho, indice) => {
        const daFoto = fotoDoPrato[indice];
        const capa =
          daFoto !== null
            ? await escolherCapa(supabase, membro.id, rascunho, { fotoDoDocumento: fotosDoc[daFoto] })
            : (doLink ?? (await escolherCapa(supabase, membro.id, rascunho)));
        return { ...rascunho, foto_capa: capa };
      }),
    );
    return { rascunhos: comFoto };
  } catch (erro) {
    if (erro instanceof ErroImportacao) return { erro: erro.message };
    console.error("importar receita", erro);
    return { erro: mensagemDaIa(erro) };
  }
}

export type ResultadoCapas = { tentadas: string[]; achadas: number; bloqueadas: number; restam: boolean };

// Põe foto nas receitas salvas sem foto, poucas por vez (quem chama repete, mandando as
// já tentadas em "pular"): a foto do link original ou, sem ela, uma foto ilustrativa.
// Nunca troca uma foto que já existe.
export async function buscarCapasQueFaltam(pular: string[]): Promise<ResultadoCapas> {
  const membro = await getMembro();
  const supabase = await createClient();
  const { data } = await supabase
    .from("receitas")
    .select("id, titulo, descricao, pais, ingredientes, fonte_url, autor_id")
    .is("foto_capa", null)
    .order("criado_em", { ascending: false })
    .limit(pular.length + 6);
  const fila = (data ?? []).filter((receita) => !pular.includes(receita.id)).slice(0, 6);

  // Sem o 0006_capas.sql, só dá para pôr foto nas receitas que a própria pessoa adicionou.
  const teste = await supabase.rpc("por_capa", { receita: crypto.randomUUID(), foto: "" });
  const temFuncao = !teste.error;

  let achadas = 0;
  let bloqueadas = 0;
  await Promise.all(
    fila.map(async (receita) => {
      const minha = receita.autor_id === membro.id;
      if (!minha && !temFuncao) {
        bloqueadas++;
        return;
      }
      const fotos = receita.fonte_url ? await fotosDoLink(receita.fonte_url).catch(() => []) : [];
      const capa = await escolherCapa(supabase, membro.id, receita, { fotosDoLink: fotos });
      if (!capa) return;
      const { data: posta } = temFuncao
        ? await supabase.rpc("por_capa", { receita: receita.id, foto: capa })
        : await supabase.from("receitas").update({ foto_capa: capa }).eq("id", receita.id).is("foto_capa", null).select("id");
      if (posta === true || (Array.isArray(posta) && posta.length)) achadas++;
      else await supabase.storage.from("fotos").remove([capa.slice(capa.indexOf(`/fotos/${membro.id}/`) + 7)]);
    }),
  );

  if (achadas) revalidatePath("/", "layout");
  return { tentadas: fila.map((receita) => receita.id), achadas, bloqueadas, restam: fila.length === 6 };
}

// Mudar a capa ----------------------------------------------------------------------
// Qualquer pessoa da família muda a capa de qualquer receita (0009_mudar_capa.sql);
// sem esse arquivo, só quem adicionou a receita.

export type ResultadoCapa = { erro: string } | { capa: string };

async function mudarCapaPara(receitaId: string, foto: string): Promise<ResultadoCapa> {
  const membro = await getMembro();
  const supabase = await createClient();
  const { data: posta, error } = await supabase.rpc("mudar_capa", { receita: receitaId, foto });
  if (posta === true) {
    revalidatePath("/", "layout");
    return { capa: foto };
  }
  if (error) {
    // Sem o 0009: dá certo se a receita é da própria pessoa.
    const { data } = await supabase
      .from("receitas")
      .update({ foto_capa: foto })
      .eq("id", receitaId)
      .eq("autor_id", membro.id)
      .select("id");
    if (data?.length) {
      revalidatePath("/", "layout");
      return { capa: foto };
    }
    return { erro: "Só quem adicionou a receita pode mudar a capa, até o arquivo 0009_mudar_capa.sql rodar no Supabase." };
  }
  return { erro: "Não consegui mudar a capa. Tente de novo." };
}

// Uma foto que a pessoa acabou de enviar (no Storage dela) ou uma foto da família na receita.
export async function porCapaDaFamilia(receitaId: string, foto: string): Promise<ResultadoCapa> {
  return mudarCapaPara(receitaId, foto);
}

export type OpcaoCapa = { miniatura: string; grande: string; fonte: "pexels" | "wikimedia" | "web" | "link" };

const HOSTS_DE_FOTO = { pexels: /^images\.pexels\.com$/, wikimedia: /^(upload|thumb)\.wikimedia\.org$/ };

// "Buscar fotos desta receita": fotos do link de origem e fotos do prato na internet, para escolher.
export async function opcoesDeCapa(receitaId: string): Promise<{ erro: string } | { opcoes: OpcaoCapa[] }> {
  await getMembro();
  const supabase = await createClient();
  const { data: receita } = await supabase
    .from("receitas")
    .select("titulo, descricao, pais, ingredientes, fonte_url")
    .eq("id", receitaId)
    .maybeSingle();
  if (!receita) return { erro: "Não achei essa receita." };
  try {
    // A foto do link de origem, fotos de páginas de receita achadas na web e fotos de bancos
    // de fotos grátis; a IA olha todas e mostra as que são deste prato, as melhores primeiro.
    const [doLink, daWeb, dosBancos] = await Promise.all([
      receita.fonte_url ? fotosDoLink(receita.fonte_url).catch((): string[] => []) : Promise.resolve<string[]>([]),
      fotosDaWeb(receita).catch((erro) => {
        console.error("fotos da web", erro);
        return [];
      }),
      candidatasDoPrato(receita, 8).catch(() => []),
    ]);
    // Do YouTube vêm duas miniaturas do mesmo vídeo: basta a primeira.
    const opcoes: OpcaoCapa[] = await melhoresFotos(receita, [
      ...doLink.slice(0, 1).map((url) => ({ miniatura: url, grande: url, fonte: "link" as const })),
      ...daWeb,
      ...dosBancos,
    ]);
    if (!opcoes.length) return { erro: "Não achei fotos desse prato. Tente enviar uma foto sua." };
    return { opcoes };
  } catch (erro) {
    if (erro instanceof ErroImportacao) return { erro: erro.message };
    console.error("opcoes de capa", erro);
    return { erro: "Não consegui buscar fotos agora. Tente de novo." };
  }
}

export async function porCapaDaInternet(receitaId: string, opcao: OpcaoCapa): Promise<ResultadoCapa> {
  const membro = await getMembro();
  const supabase = await createClient();
  let aceita = false;
  try {
    const host = new URL(opcao.grande).hostname;
    if (opcao.fonte === "link") {
      const { data: receita } = await supabase.from("receitas").select("fonte_url").eq("id", receitaId).maybeSingle();
      aceita = Boolean(receita?.fonte_url && (await fotosDoLink(receita.fonte_url).catch((): string[] => [])).includes(opcao.grande));
    } else if (opcao.fonte === "web") {
      // Foto de uma página de receita: guardarCapa só baixa de sites públicos e só imagens.
      aceita = opcao.grande === opcao.miniatura && /^https?:$/.test(new URL(opcao.grande).protocol);
    } else {
      aceita =
        Boolean(HOSTS_DE_FOTO[opcao.fonte]) &&
        HOSTS_DE_FOTO[opcao.fonte].test(host) &&
        HOSTS_DE_FOTO[opcao.fonte].test(new URL(opcao.miniatura).hostname);
    }
  } catch {
    aceita = false;
  }
  if (!aceita) return { erro: "Essa foto não é uma das opções. Busque de novo." };
  const capa = await guardarCapa(
    supabase,
    membro.id,
    [opcao.grande, opcao.miniatura],
    opcao.fonte === "link" ? "" : `ilustrativa-${opcao.fonte}-`,
  ).catch(() => null);
  if (!capa) return { erro: "Não consegui baixar essa foto. Escolha outra." };
  const resultado = await mudarCapaPara(receitaId, capa);
  if ("erro" in resultado) await supabase.storage.from("fotos").remove([capa.slice(capa.indexOf(`/fotos/${membro.id}/`) + 7)]);
  return resultado;
}

export type ResultadoSugerir = { erro: string } | { sugestoes: Sugestao[] };

export async function pedirSugestoes(pedido: string, secao: string): Promise<ResultadoSugerir> {
  await getMembro();
  try {
    const gosto = await gostoDaFamilia();
    const sugestoes = await sugerirReceitas({
      pedido: pedido.slice(0, 500),
      secao: eSecao(secao) ? secao : null,
      ...gosto,
    });
    return { sugestoes };
  } catch (erro) {
    if (erro instanceof ErroImportacao) return { erro: erro.message };
    console.error("sugerir receitas", erro);
    const mensagem = mensagemDaIa(erro);
    return { erro: mensagem.startsWith("Algo deu errado") ? "Não consegui pensar em sugestões agora. Tente de novo." : mensagem };
  }
}

export type ResultadoTrocar = { trocas: OpcaoTroca[] } | { erro: string };

// Sugestões para trocar um ingrediente. A troca escolhida vale só para quem está
// cozinhando (fica na tela); a receita da família não muda. Respostas já dadas ficam
// guardadas em "trocas" e voltam de graça para quem pedir a mesma troca depois.
export async function trocarIngrediente(receitaId: string, indice: number, onde: string): Promise<ResultadoTrocar> {
  await getMembro();
  const regiao = eRegiao(onde) ? onde : "brasil";
  const supabase = await createClient();
  const { data: receita } = await supabase
    .from("receitas")
    .select("titulo, ingredientes, passos")
    .eq("id", receitaId)
    .maybeSingle();
  const linha = receita?.ingredientes?.[indice] as string | undefined;
  if (!receita || !linha) return { erro: "Não achei esse ingrediente na receita." };

  // Sem o 0007_trocas.sql rodado, a tabela não existe: seguimos sem guardar.
  const { data: guardada } = await supabase
    .from("trocas")
    .select("opcoes")
    .eq("receita_id", receitaId)
    .eq("ingrediente", linha)
    .eq("regiao", regiao)
    .maybeSingle();
  if (Array.isArray(guardada?.opcoes)) return { trocas: guardada.opcoes as OpcaoTroca[] };

  try {
    const trocas = await sugerirTrocas({
      titulo: receita.titulo,
      ingredientes: receita.ingredientes,
      passos: receita.passos,
      linha,
      regiao,
    });
    if (trocas.length) {
      await supabase.from("trocas").insert({ receita_id: receitaId, ingrediente: linha, regiao, opcoes: trocas });
    }
    return { trocas };
  } catch (erro) {
    if (erro instanceof ErroImportacao) return { erro: erro.message };
    console.error("trocar ingrediente", erro);
    const mensagem = mensagemDaIa(erro);
    return { erro: mensagem.startsWith("Algo deu errado") ? "Não consegui pensar em trocas agora. Tente de novo." : mensagem };
  }
}

export async function apagarReceita(id: string) {
  await getMembro();
  const supabase = await createClient();
  await supabase.from("receitas").delete().eq("id", id);
  revalidatePath("/", "layout");
  redirect("/");
}

// A família no livro -----------------------------------------------------------

export type Alvo = { receita_id: string } | { versao_id: string };

export async function alternarAmassava(receitaId: string, alvo: Alvo, ligar: boolean) {
  const membro = await getMembro();
  const supabase = await createClient();
  if (ligar) {
    await supabase.from("amassavas").insert({ ...alvo, autor_id: membro.id });
  } else {
    const [coluna, id] = Object.entries(alvo)[0];
    await supabase.from("amassavas").delete().eq(coluna, id).eq("autor_id", membro.id);
  }
  revalidatePath(`/receita/${receitaId}`);
}

export async function postarVersao(receitaId: string, fotoUrl: string, recado: string): Promise<ResultadoSalvar> {
  const membro = await getMembro();
  const supabase = await createClient();
  const { error } = await supabase.from("versoes").insert({
    receita_id: receitaId,
    autor_id: membro.id,
    foto_url: fotoUrl,
    recado: recado.trim().slice(0, 1000) || null,
  });
  if (error) return { erro: "Não consegui postar. Tente de novo." };
  // A primeira foto da família no lugar da foto ilustrativa (ou de nenhuma): precisa do 0008_capa_da_familia.sql.
  const { data: receita } = await supabase.from("receitas").select("foto_capa, autor_id").eq("id", receitaId).maybeSingle();
  if (receita && (!receita.foto_capa || eFotoIlustrativa(receita.foto_capa))) {
    const { error: semFuncao } = await supabase.rpc("capa_da_familia", { receita: receitaId, foto: fotoUrl });
    if (semFuncao && receita.autor_id === membro.id) {
      await supabase.from("receitas").update({ foto_capa: fotoUrl }).eq("id", receitaId);
    }
  }
  revalidatePath("/", "layout");
}

export async function apagarVersao(receitaId: string, versaoId: string, fotoUrl: string) {
  const membro = await getMembro();
  const supabase = await createClient();
  const { data } = await supabase.from("versoes").delete().eq("id", versaoId).eq("autor_id", membro.id).select("id");
  const caminho = fotoUrl.split("/storage/v1/object/public/fotos/")[1];
  // Se a foto virou a capa da receita, o arquivo fica: a capa continua.
  const { data: eCapa } = await supabase.from("receitas").select("id").eq("foto_capa", fotoUrl).limit(1);
  if (data?.length && caminho && !eCapa?.length) await supabase.storage.from("fotos").remove([caminho]);
  revalidatePath("/", "layout");
  revalidatePath(`/receita/${receitaId}`);
}

export async function comentar(receitaId: string, texto: string): Promise<ResultadoSalvar> {
  const membro = await getMembro();
  const limpo = texto.trim();
  if (!limpo) return { erro: "Escreva alguma coisa." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("comentarios")
    .insert({ receita_id: receitaId, autor_id: membro.id, texto: limpo.slice(0, 2000) });
  if (error) return { erro: "Não consegui enviar. Tente de novo." };
  revalidatePath(`/receita/${receitaId}`);
}

export async function apagarComentario(receitaId: string, comentarioId: string) {
  const membro = await getMembro();
  const supabase = await createClient();
  await supabase.from("comentarios").delete().eq("id", comentarioId).eq("autor_id", membro.id);
  revalidatePath(`/receita/${receitaId}`);
}

export async function alternarFavorito(receitaId: string, ligar: boolean) {
  const membro = await getMembro();
  const supabase = await createClient();
  if (ligar) await supabase.from("favoritos").insert({ receita_id: receitaId, perfil_id: membro.id });
  else await supabase.from("favoritos").delete().eq("receita_id", receitaId).eq("perfil_id", membro.id);
  revalidatePath(`/receita/${receitaId}`);
  revalidatePath("/favoritas");
}

export async function salvarPerfil(nome: string, avatar: string | null): Promise<ResultadoSalvar> {
  const membro = await getMembro();
  const limpo = nome.trim().slice(0, 60);
  if (!limpo) return { erro: "Escreva seu nome." };

  const ilustracao = avatar?.match(/^ilustracao:([a-z]+)$/)?.[1];
  const familia = avatar?.match(/^familia:([a-z]+)$/)?.[1];
  const valido =
    avatar === null ||
    (ilustracao && eIlustracao(ilustracao)) ||
    (familia && eAvatarFamilia(familia)) ||
    /^https:\/\/lh3\.googleusercontent\.com\//.test(avatar) ||
    avatar.includes(`/storage/v1/object/public/fotos/${membro.id}/`);
  if (!valido) return { erro: "Escolha outro avatar." };

  const supabase = await createClient();
  const { error } = await supabase.from("perfis").update({ nome: limpo, avatar_url: avatar }).eq("id", membro.id);
  if (error) return { erro: "Não consegui salvar. Tente de novo." };
  revalidatePath("/", "layout");
}

// Lista de compras ---------------------------------------------------------------

export async function porNaLista(receitaId: string | null, titulo: string | null, itens: string[]) {
  const membro = await getMembro();
  const linhas = itens.map((item) => item.trim().slice(0, 300)).filter(Boolean).slice(0, 80);
  if (linhas.length === 0) return;
  const supabase = await createClient();
  await supabase.from("compras").insert(
    linhas.map((texto) => ({ texto, perfil_id: membro.id, receita_id: receitaId, receita_titulo: titulo })),
  );
  revalidatePath("/compras");
}

export async function marcarCompra(id: string, feito: boolean) {
  const membro = await getMembro();
  const supabase = await createClient();
  await supabase.from("compras").update({ feito }).eq("id", id).eq("perfil_id", membro.id);
  revalidatePath("/compras");
}

export async function limparCompras(soMarcados: boolean) {
  const membro = await getMembro();
  const supabase = await createClient();
  let consulta = supabase.from("compras").delete().eq("perfil_id", membro.id);
  if (soMarcados) consulta = consulta.eq("feito", true);
  await consulta;
  revalidatePath("/compras");
}

export async function sair() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export type ResultadoParecidas = { parecidas: Parecida[] };

// Antes de guardar uma receita nova: já existe uma igual ou muito parecida no livro?
// Quem adiciona decide se descarta ou guarda mesmo assim.
export async function procurarParecidas(titulo: string, ingredientes: string): Promise<ResultadoParecidas> {
  await getMembro();
  const supabase = await createClient();
  const { data } = await supabase.from("receitas").select("id, titulo, ingredientes");
  return { parecidas: acharParecidas({ titulo, ingredientes: linhas(ingredientes) }, data ?? []) };
}

export type ResultadoDoDocumento = { erro: string } | { salvas: { id: string; titulo: string }[] };

// Uma receita de um documento grande (o livro de receitas da família no Word): a IA passa
// para o jeito do livro e ela já vai direto para o livro, sem a tela de conferir, porque
// são dezenas. "foto_capa" é a foto que estava no documento, já enviada pelo celular;
// sem ela, vale a foto do link da receita ou uma foto ilustrativa do prato.
export async function guardarReceitaDoDocumento(entrada: {
  texto: string;
  link: string | null;
  // As fotos que estavam na receita do documento, já reduzidas no celular (JPEG base64).
  // A IA escolhe a que mostra o prato; print de planilha ou de texto não vira capa.
  fotos: string[];
}): Promise<ResultadoDoDocumento> {
  const membro = await getMembro();
  const supabase = await createClient();
  try {
    const { rascunhos, fotosDoc, fotoDoPrato } = await lerReceita({
      tipo: "documento",
      nome: "",
      texto: entrada.texto.slice(0, 60_000),
      imagens: entrada.fotos.slice(0, 4),
    });
    const link = entrada.link && /^https?:\/\/\S+$/.test(entrada.link) ? entrada.link.slice(0, 500) : null;
    const precisaDoLink = link && fotoDoPrato.some((indice) => indice === null);
    const fotosDaFonte = precisaDoLink ? await fotosDoLink(link).catch(() => []) : [];
    const salvas: { id: string; titulo: string }[] = [];
    for (const [posicao, rascunho] of rascunhos.entries()) {
      const daFoto = fotoDoPrato[posicao];
      const foto = await escolherCapa(supabase, membro.id, rascunho, {
        fotoDoDocumento: daFoto !== null ? fotosDoc[daFoto] : undefined,
        fotosDoLink: fotosDaFonte,
      }).catch(() => null);
      const nova = {
        titulo: rascunho.titulo,
        secao: rascunho.secao,
        pais: rascunho.pais || "Brasil",
        categoria: rascunho.categoria,
        descricao: rascunho.descricao,
        tempo_minutos: rascunho.tempo_minutos,
        porcoes: rascunho.porcoes,
        dificuldade: rascunho.dificuldade,
        ingredientes: rascunho.ingredientes,
        passos: rascunho.passos.map(semNumeracao).filter(Boolean),
        dicas: rascunho.dicas,
        fonte_url: link,
        credito: rascunho.credito,
        foto_capa: foto,
        autor_id: membro.id,
        origem: "importada",
      };
      let { data, error } = await supabase.from("receitas").insert(nova).select("id").single();
      if (semColunaCredito(error)) {
        ({ data, error } = await supabase.from("receitas").insert(semCredito(nova)).select("id").single());
      }
      if (data) salvas.push({ id: data.id, titulo: rascunho.titulo });
      else console.error("guardar receita do documento", error);
    }
    if (!salvas.length) return { erro: "Não consegui guardar essa receita." };
    revalidatePath("/", "layout");
    return { salvas };
  } catch (erro) {
    if (erro instanceof ErroImportacao) return { erro: erro.message };
    console.error("receita do documento", erro);
    return { erro: mensagemDaIa(erro) };
  }
}

// As receitas do documento que já estão no livro (ou quase), para a pessoa decidir.
export async function conferirParecidas(lista: { titulo: string; ingredientes: string[] }[]): Promise<Parecida[][]> {
  await getMembro();
  const supabase = await createClient();
  const { data } = await supabase.from("receitas").select("id, titulo, ingredientes");
  return lista.slice(0, 500).map((receita) => acharParecidas(receita, data ?? []));
}

// Navegar por tipo -------------------------------------------------------------

export type ResultadoOrganizar = { organizadas: number; restam: boolean; semColuna?: boolean; erro?: string };

// A IA põe num tipo as receitas do capítulo que ainda não têm, 40 por vez.
export async function organizarTipos(secao: string): Promise<ResultadoOrganizar> {
  await getMembro();
  if (!eSecao(secao)) return { organizadas: 0, restam: false };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("receitas")
    .select("id, titulo, categoria, ingredientes, tipo")
    .eq("secao", secao);
  if (error) return { organizadas: 0, restam: false, semColuna: true };

  const faltam = (data ?? []).filter((r) => !eTipoDaSecao(secao, r.tipo));
  if (faltam.length === 0) return { organizadas: 0, restam: false };
  const lote = faltam.slice(0, 40);
  try {
    const escolhas = await escolherTipos(secao, lote);
    const { data: mudadas, error: erroRpc } = await supabase.rpc("definir_tipos", { lista: escolhas });
    if (erroRpc) return { organizadas: 0, restam: false, semColuna: true };
    revalidatePath(`/secao/${secao}`);
    return { organizadas: Number(mudadas ?? 0), restam: faltam.length > lote.length && Number(mudadas ?? 0) > 0 };
  } catch (erro) {
    console.error("organizarTipos", erro);
    return { organizadas: 0, restam: false, erro: erro instanceof ErroImportacao ? erro.message : "A IA não respondeu agora." };
  }
}

// Qualquer pessoa da família corrige o tipo de qualquer receita.
export async function mudarTipo(receitaId: string, tipo: string): Promise<ResultadoSalvar> {
  await getMembro();
  const supabase = await createClient();
  const { data: receita } = await supabase.from("receitas").select("secao").eq("id", receitaId).maybeSingle();
  if (!receita || !eSecao(receita.secao) || (tipo && !eTipoDaSecao(receita.secao, tipo))) {
    return { erro: "Tipo inválido." };
  }
  const { error } = await supabase.rpc("definir_tipos", { lista: [{ id: receitaId, tipo }] });
  if (error) return { erro: "Falta rodar o arquivo 0010_tipos.sql no Supabase." };
  revalidatePath(`/receita/${receitaId}`);
  revalidatePath(`/secao/${receita.secao}`);
}
