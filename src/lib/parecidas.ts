import { semAcento } from "@/lib/livro";

// Acha receitas do livro iguais ou muito parecidas com uma nova, sem IA (de graça):
// compara as palavras do nome e as dos ingredientes.

export type ReceitaParaComparar = {
  id: string;
  titulo: string;
  ingredientes: string[];
};

export type Parecida = {
  id: string;
  titulo: string;
  // "igual": mesmo nome; "parecida": nome ou ingredientes quase iguais.
  tipo: "igual" | "parecida";
};

// Palavras que não dizem qual é a receita.
const VAZIAS = new Set(
  `a o as os e de da do das dos du com sem em no na nos nas para pra pro ao aos um uma uns umas ou
  receita receitas facil faceis simples rapida rapido rapidas caseira caseiro caseiras especial
  gostosa gostoso deliciosa delicioso perfeita perfeito melhor tradicional classica classico
  original verdadeira verdadeiro vo vovo avo tia mae minha meu nossa estilo jeito tipo versao
  g kg mg ml l litro litros xicara xicaras xic colher colheres sopa cha cafe sobremesa copo copos
  lata latas pacote pacotes unidade unidades pitada gosto q b qb grama gramas quilo dente dentes
  pedaco pedacos fatia fatias meio meia inteiro inteira picado picada picados picadas ralado ralada
  bem mais menos cerca aproximadamente opcional fresco fresca frescos frescas grande grandes pequeno
  pequena pequenos pequenas medio media medios medias morno morna quente fria frio`.split(/\s+/),
);

function raiz(palavra: string) {
  // Plural simples: "ovos" e "ovo", "tomates" e "tomate", "pães"/"paes" e "pao".
  if (palavra.length > 4 && palavra.endsWith("oes")) return palavra.slice(0, -3) + "ao";
  if (palavra.length > 4 && palavra.endsWith("aes")) return palavra.slice(0, -3) + "ao";
  if (palavra.length > 3 && palavra.endsWith("s")) return palavra.slice(0, -1);
  return palavra;
}

// Esfirra, esfiha, sfiha: a família escreve de vários jeitos.
const MESMA_PALAVRA: Record<string, string> = {
  esfiha: "esfirra",
  sfiha: "esfirra",
  esfirras: "esfirra",
  esfihas: "esfirra",
  strogonoff: "estrogonofe",
  stroganoff: "estrogonofe",
  strogonofe: "estrogonofe",
  estrogonof: "estrogonofe",
};

export function palavras(texto: string) {
  const lista = semAcento(texto)
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((palavra) => palavra.length > 1 && !VAZIAS.has(palavra))
    .map((palavra) => MESMA_PALAVRA[palavra] ?? raiz(palavra));
  return new Set(lista);
}

function semelhanca(a: Set<string>, b: Set<string>) {
  if (!a.size || !b.size) return 0;
  let comuns = 0;
  for (const palavra of a) if (b.has(palavra)) comuns++;
  return comuns / (a.size + b.size - comuns);
}

function nomeLimpo(titulo: string) {
  return [...palavras(titulo)].sort().join(" ");
}

export function compararReceitas(nova: Omit<ReceitaParaComparar, "id">, outra: ReceitaParaComparar): Parecida["tipo"] | null {
  const nomeNovo = nomeLimpo(nova.titulo);
  if (nomeNovo && nomeNovo === nomeLimpo(outra.titulo)) return "igual";

  const nomeA = palavras(nova.titulo);
  const nomeB = palavras(outra.titulo);
  const nome = semelhanca(nomeA, nomeB);
  // "Tártaro de atum" e "Tártaro de atum e abacate": um nome está inteiro dentro do outro.
  const [menor, maior] = nomeA.size <= nomeB.size ? [nomeA, nomeB] : [nomeB, nomeA];
  const dentro = menor.size >= 2 && [...menor].every((palavra) => maior.has(palavra));
  const ingredientesNovos = palavras(nova.ingredientes.join(" "));
  const ingredientesOutros = palavras(outra.ingredientes.join(" "));
  const ingredientes = semelhanca(ingredientesNovos, ingredientesOutros);
  const poucos = Math.min(ingredientesNovos.size, ingredientesOutros.size) < 4;

  if (nome >= 0.5 && ingredientes >= 0.5) return "parecida";
  if ((nome >= 0.75 || dentro) && (poucos || ingredientes >= 0.25)) return "parecida";
  if (!poucos && ingredientes >= 0.8 && nome >= 0.25) return "parecida";
  return null;
}

export function acharParecidas(nova: Omit<ReceitaParaComparar, "id">, livro: ReceitaParaComparar[], limite = 3): Parecida[] {
  const achadas: Parecida[] = [];
  for (const outra of livro) {
    const tipo = compararReceitas(nova, outra);
    if (tipo) achadas.push({ id: outra.id, titulo: outra.titulo, tipo });
  }
  return achadas.sort((a, b) => (a.tipo === b.tipo ? 0 : a.tipo === "igual" ? -1 : 1)).slice(0, limite);
}
