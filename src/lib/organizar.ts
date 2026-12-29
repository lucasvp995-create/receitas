import "server-only";

import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { clienteIa } from "@/lib/importar";
import { SECOES, type Secao } from "@/lib/livro";
import { TIPOS } from "@/lib/tipos";

// Põe cada receita num tipo do capítulo (Massas, Carnes, Bolos...). Usa o Haiku, o modelo
// mais barato: 40 receitas custam menos de um centavo de dólar.

export type ParaOrganizar = { id: string; titulo: string; categoria: string | null; ingredientes: string[] };

export async function escolherTipos(secao: Secao, receitas: ParaOrganizar[]) {
  const ids = TIPOS[secao].map((t) => t.id) as [string, ...string[]];
  const Resposta = z.object({
    receitas: z.array(z.object({ numero: z.number().int(), tipo: z.enum(ids) })),
  });

  const lista = receitas
    .map(
      (r, i) =>
        `${i + 1}. ${r.titulo}${r.categoria ? ` (tipo de prato: ${r.categoria})` : ""}\n   Ingredientes: ${r.ingredientes
          .slice(0, 8)
          .join("; ")
          .slice(0, 300)}`,
    )
    .join("\n");

  const resposta = await clienteIa().beta.messages.parse({
    model: "claude-haiku-5-5",
    max_tokens: 4000,
    output_config: { effort: "low", format: betaZodOutputFormat(Resposta) },
    system: `Você organiza o capítulo "${SECOES[secao].nome}" de um livro de receitas de família.
Ponha cada receita em exatamente um destes tipos:
${TIPOS[secao].map((t) => `- ${t.id}: ${t.nome}`).join("\n")}

Escolha pelo que a pessoa procuraria no cardápio: lasanha e risoto em massas, frango assado em aves,
bacalhau e camarão em peixes, coxinha, pastel e empada em paes. Responda uma linha por receita, pelo número.`,
    messages: [{ role: "user", content: lista }],
  });

  const lidas = resposta.parsed_output?.receitas;
  if (resposta.stop_reason === "refusal" || !lidas) throw new Error("sem tipos");
  return lidas
    .filter((l) => l.numero >= 1 && l.numero <= receitas.length)
    .map((l) => ({ id: receitas[l.numero - 1].id, tipo: l.tipo }));
}
