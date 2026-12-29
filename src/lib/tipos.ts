import { semAcento, type Secao } from "@/lib/livro";

// Os tipos de cada capítulo, como as categorias do iFood. Os que têm "icone" usam o ícone de
// massinha do Lucas (public/icones/tipos/<id>.webp); os outros, o emoji "provisorio" até ele chegar.
export type Tipo = { id: string; nome: string; provisorio: string; palavras: string[]; icone?: boolean };

export const TIPOS: Record<Secao, Tipo[]> = {
  salgado: [
    { id: "massas", icone: true, nome: "Massas", provisorio: "🍝", palavras: ["massa", "macarrao", "nhoque", "lasanha", "risoto"] },
    { id: "carnes", icone: true, nome: "Carnes", provisorio: "🥩", palavras: ["carne", "boi", "porco", "prato principal"] },
    { id: "aves", icone: true, nome: "Aves", provisorio: "🍗", palavras: ["ave", "frango", "peru", "pato"] },
    { id: "peixes", icone: true, nome: "Peixes e frutos do mar", provisorio: "🐟", palavras: ["peixe", "bacalhau", "camarao", "fruto"] },
    { id: "sopas", icone: true, nome: "Sopas", provisorio: "🍲", palavras: ["sopa", "caldo", "creme"] },
    { id: "saladas", icone: true, nome: "Saladas", provisorio: "🥗", palavras: ["salada"] },
    { id: "paes", icone: true, nome: "Pães e salgadinhos", provisorio: "🥐", palavras: ["pao", "salgadinho", "lanche", "entrada", "petisco", "torta salgada"] },
    { id: "molhos", icone: true, nome: "Molhos", provisorio: "🫙", palavras: ["molho"] },
    { id: "acompanhamentos", icone: true, nome: "Acompanhamentos", provisorio: "🍚", palavras: ["acompanhamento", "arroz", "farofa", "legume"] },
  ],
  doce: [
    { id: "bolos", icone: true, nome: "Bolos", provisorio: "🍰", palavras: ["bolo"] },
    { id: "tortas", icone: true, nome: "Tortas", provisorio: "🥧", palavras: ["torta"] },
    { id: "geladas", icone: true, nome: "Sobremesas geladas", provisorio: "🍨", palavras: ["gelad", "sorvete", "mousse", "pave"] },
    { id: "docinhos", icone: true, nome: "Docinhos", provisorio: "🍬", palavras: ["docinho", "brigadeiro"] },
    { id: "biscoitos", icone: true, nome: "Biscoitos", provisorio: "🍪", palavras: ["biscoito", "bolacha", "cookie"] },
    { id: "sobremesas", icone: true, nome: "Outras sobremesas", provisorio: "🍮", palavras: ["sobremesa", "pudim"] },
  ],
  bebidas: [
    { id: "sucos", icone: true, nome: "Sucos", provisorio: "🧃", palavras: ["suco", "vitamina"] },
    { id: "drinks", icone: true, nome: "Drinks", provisorio: "🍹", palavras: ["drink", "coquetel", "caipirinha"] },
    { id: "cafes", icone: true, nome: "Cafés e chás", provisorio: "☕", palavras: ["cafe", "cha"] },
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

export function eTipoDaSecao(secao: Secao, tipo: string | null | undefined): tipo is string {
  return !!tipo && TIPOS[secao].some((t) => t.id === tipo);
}

// O tipo guardado na receita vale; sem ele (ou se a receita mudou de capítulo), o palpite pelo "Tipo de prato".
export function tipoEfetivo(secao: Secao, tipo: string | null | undefined, categoria: string | null) {
  return eTipoDaSecao(secao, tipo) ? tipo : tipoDaReceita(secao, categoria);
}
