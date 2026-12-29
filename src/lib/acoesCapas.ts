"use server";

import { revalidatePath } from "next/cache";
import { getMembro } from "@/lib/dados";
import { escolherCapa, mostraOPrato } from "@/lib/ilustrar";
import { eFotoIlustrativa } from "@/lib/livro";
import { createClient } from "@/lib/supabase/server";

export type ResultadoConferir = { tentadas: string[]; trocadas: number; restam: boolean };

// Receitas já salvas do TikTok e do Instagram: a capa veio da capa do post, que muitas vezes
// é um rosto ou um texto. Se a IA vê que a capa não mostra o prato, ela vira uma foto do prato.
// Não mexe em fotos da família, em capas que alguém da família escolheu (de outra pessoa que
// não quem adicionou), nem em fotos ilustrativas. Poucas por vez: quem chama repete.
export async function conferirCapasDeVideo(pular: string[]): Promise<ResultadoConferir> {
  const membro = await getMembro();
  const supabase = await createClient();
  const { data } = await supabase
    .from("receitas")
    .select("id, titulo, descricao, pais, ingredientes, foto_capa, autor_id")
    .or("fonte_url.ilike.%tiktok.com%,fonte_url.ilike.%instagram.com%")
    .not("foto_capa", "is", null)
    .order("criado_em", { ascending: false })
    .limit(pular.length + 5);
  const fila = (data ?? []).filter((receita) => !pular.includes(receita.id)).slice(0, 5);

  const capas = fila.map((receita) => receita.foto_capa as string);
  const { data: daFamilia } = capas.length
    ? await supabase.from("versoes").select("foto_url").in("foto_url", capas)
    : { data: [] };
  const fotosDaFamilia = new Set((daFamilia ?? []).map((versao) => versao.foto_url));

  let trocadas = 0;
  await Promise.all(
    fila.map(async (receita) => {
      const capa = receita.foto_capa as string;
      const daImportacao = capa.includes(`/storage/v1/object/public/fotos/${receita.autor_id}/`);
      if (eFotoIlustrativa(capa) || fotosDaFamilia.has(capa) || !daImportacao) return;
      if (await mostraOPrato(capa, receita).catch(() => true)) return;
      const nova = await escolherCapa(supabase, membro.id, receita);
      if (!nova) return;
      // Com o 0009_mudar_capa.sql, qualquer um da família; sem ele, só quem adicionou.
      const { data: posta, error } = await supabase.rpc("mudar_capa", { receita: receita.id, foto: nova });
      let ok = posta === true;
      if (error && receita.autor_id === membro.id) {
        const { data: feita } = await supabase
          .from("receitas")
          .update({ foto_capa: nova })
          .eq("id", receita.id)
          .eq("foto_capa", capa)
          .select("id");
        ok = Boolean(feita?.length);
      }
      if (ok) trocadas++;
      else await supabase.storage.from("fotos").remove([nova.slice(nova.indexOf(`/fotos/${membro.id}/`) + 7)]);
    }),
  );

  if (trocadas) revalidatePath("/", "layout");
  return { tentadas: fila.map((receita) => receita.id), trocadas, restam: fila.length === 5 };
}
