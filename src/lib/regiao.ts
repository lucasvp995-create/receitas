// Onde a pessoa vai fazer as compras: muda o que é fácil de achar e barato nas trocas.
export const REGIOES = {
  brasil: { nome: "Brasil", mercado: "em supermercado brasileiro" },
  portugal: {
    nome: "Portugal",
    mercado: "em supermercado em Portugal (por exemplo, no Algarve: Continente, Pingo Doce, Lidl, Intermarché)",
  },
} as const;

export type Regiao = keyof typeof REGIOES;

export const eRegiao = (valor: string): valor is Regiao => valor in REGIOES;

const CHAVE = "receitas:regiao";

// Lembra a escolha neste aparelho; na primeira vez, adivinha pelo fuso horário.
export function regiaoDoAparelho(): Regiao {
  try {
    const salva = localStorage.getItem(CHAVE);
    if (salva && eRegiao(salva)) return salva;
  } catch {}
  const fuso = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  return /^(Europe\/Lisbon|Atlantic\/(Madeira|Azores))$/.test(fuso) ? "portugal" : "brasil";
}

export function guardarRegiao(regiao: Regiao) {
  try {
    localStorage.setItem(CHAVE, regiao);
  } catch {}
}
