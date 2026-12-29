import { semAcento, type Secao } from "@/lib/livro";

// Os tipos de cada capítulo, como as categorias do iFood. "provisorio" é o emoji usado
// até chegar o ícone de massinha do Lucas (public/icones/tipos/<id>.webp).
export type Tipo = { id: string; nome: string; provisorio: string; palavras: string[] };

export const TIPOS: Record<Secao, Tipo[]> = {
  salgado: [
    { id: "massas", nome: "Massas", provisorio: "🍝", palavras: ["massa", "macarrao", "nhoque", "lasanha", "risoto"] },
    { id: "carnes", nome: "Carnes", provisorio: "🥩", palavras: ["carne", "boi", "porco", "prato principal"] },
    { id: "aves", nome: "Aves", provisorio: "🍗", palavras: ["ave", "frango", "peru", "pato"] },
    { id: "peixes", nome: "Peixes e frutos do mar", provisorio: "🐟", palavras: ["peixe", "bacalhau", "camarao", "fruto"] },
    { id: "sopas", nome: "Sopas", provisorio: "🍲", palavras: ["sopa", "caldo", "creme"] },
    { id: "saladas", nome: "Saladas", provisorio: "🥗", palavras: ["salada"] },
    { id: "paes", nome: "Pães e salgadinhos", provisorio: "🥐", palavras: ["pao", "salgadinho", "lanche", "entrada", "petisco", "torta salgada"] },
    { id: "molhos", nome: "Molhos", provisorio: "🫙", palavras: ["molho"] },
    { id: "acompanhamentos", nome: "Acompanhamentos", provisorio: "🍚", palavras: ["acompanhamento", "arroz", "farofa", "legume"] },
  ],
  doce: [
    { id: "bolos", nome: "Bolos", provisorio: "🍰", palavras: ["bolo"] },
    { id: "tortas", nome: "Tortas", provisorio: "🥧", palavras: ["torta"] },
    { id: "geladas", nome: "Sobremesas geladas", provisorio: "🍨", palavras: ["gelad", "sorvete", "mousse", "pave"] },
    { id: "docinhos", nome: "Docinhos", provisorio: "🍬", palavras: ["docinho", "brigadeiro"] },
    { id: "biscoitos", nome: "Biscoitos", provisorio: "🍪", palavras: ["biscoito", "bolacha", "cookie"] },
    { id: "sobremesas", nome: "Outras sobremesas", provisorio: "🍮", palavras: ["sobremesa", "pudim"] },
  ],
  bebidas: [
    { id: "sucos", nome: "Sucos", provisorio: "🧃", palavras: ["suco", "vitamina"] },
    { id: "drinks", nome: "Drinks", provisorio: "🍹", palavras: ["drink", "coquetel", "caipirinha"] },
    { id: "cafes", nome: "Cafés e chás", provisorio: "☕", palavras: ["cafe", "cha"] },
  ],
};

// O tipo de uma receita a partir do "Tipo de prato" que ela já tem.
export function tipoDaReceita(secao: Secao, categoria: string | null) {
  if (!categoria) return null;
  const texto = semAcento(categoria);
  const exato = TIPOS[secao].find((t) => semAcento(t.nome) === texto || t.id === texto);
  if (exato) return exato.id;
  return TIPOS[secao].find((t) => t.palavras.some((p) => texto.includes(p)))?.id ?? null;
}
