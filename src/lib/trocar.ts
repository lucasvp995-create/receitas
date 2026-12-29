import "server-only";

import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { clienteIa } from "@/lib/importar";
import { REGIOES, type Regiao } from "@/lib/regiao";

// Sugere o que usar no lugar de um ingrediente difícil de achar, para aquela receita.
// Usa o Haiku, o modelo mais barato: cada pedido custa menos de um décimo de centavo de dólar,
// e a resposta fica guardada no banco para a família toda não pagar de novo.

const Troca = z.object({
  linha: z.string(),
  nome: z.string(),
  o_que_muda: z.string(),
});

const Trocas = z.object({ trocas: z.array(Troca) });

export type OpcaoTroca = z.infer<typeof Troca>;

const instrucoes = (regiao: Regiao) => `Você ajuda uma família brasileira que está cozinhando em casa${regiao === "portugal" ? ", em Portugal" : ", no Brasil"}. Um ingrediente da receita é difícil de achar ou caro, e a pessoa quer trocar por outro.

Sugira de 2 a 3 substitutos que funcionem NESTA receita, do mais parecido para o menos parecido.

Regras:
- Tudo em português do Brasil, simples e caseiro.
- Prefira coisas fáceis de achar ${REGIOES[regiao].mercado} e mais baratas que o original.${
  regiao === "portugal"
    ? '\n- Escreva em português do Brasil, mas use produtos que existem em Portugal. Quando o nome em Portugal for diferente, ponha entre parênteses, como "creme de leite fresco (natas)" ou "queijo flamengo (parecido com o prato)".'
    : ""
}
- linha: o item pronto para a lista de ingredientes, com a quantidade ajustada para a mesma receita, no mesmo estilo do original (quantidade no começo; g, ml, xícara, colher). Ex.: "150 g de muçarela ralada".
- nome: só o nome curto do substituto. Ex.: "Muçarela".
- o_que_muda: uma frase curta (até 20 palavras) dizendo o que muda no sabor, na textura ou no preparo.
- Se o ingrediente não tiver substituto razoável nesta receita, devolva uma lista vazia.`;

export async function sugerirTrocas({
  titulo,
  ingredientes,
  passos,
  linha,
  regiao,
}: {
  titulo: string;
  ingredientes: string[];
  passos: string[];
  linha: string;
  regiao: Regiao;
}): Promise<OpcaoTroca[]> {
  const contexto = [
    `Receita: ${titulo}`,
    `Ingredientes:\n${ingredientes.map((item) => `- ${item}`).join("\n")}`,
    `Modo de preparo:\n${passos.map((passo, i) => `${i + 1}. ${passo}`).join("\n")}`,
    `Onde a pessoa vai comprar: ${REGIOES[regiao].nome}`,
    `Ingrediente para trocar: ${linha}`,
  ].join("\n\n");

  const resposta = await clienteIa().beta.messages.parse({
    model: "claude-haiku-5-5",
    max_tokens: 4000,
    output_config: { effort: "low", format: betaZodOutputFormat(Trocas) },
    system: instrucoes(regiao),
    messages: [{ role: "user", content: contexto }],
  });

  const lidas = resposta.parsed_output?.trocas;
  if (resposta.stop_reason === "refusal" || !lidas) throw new Error("sem trocas");
  return lidas
    .filter((troca) => troca.linha.trim() && troca.nome.trim())
    .slice(0, 3)
    .map((troca) => ({ linha: troca.linha.trim(), nome: troca.nome.trim(), o_que_muda: troca.o_que_muda.trim() }));
}
