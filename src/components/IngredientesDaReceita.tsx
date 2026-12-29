"use client";

import { useState } from "react";
import { ListaIngredientes } from "@/components/ListaIngredientes";
import { ModoCozinha } from "@/components/ModoCozinha";

type Secao = "salgado" | "doce" | "bebidas";

// Junta o Modo cozinha e a lista de ingredientes para que uma troca escolhida
// ("Trocar ingrediente") apareça nos dois. As trocas ficam só nesta tela.
export function IngredientesDaReceita({
  receitaId,
  titulo,
  secao,
  ingredientes,
  passos,
  porcoes,
  dicas,
}: {
  receitaId: string;
  titulo: string;
  secao: Secao;
  ingredientes: string[];
  passos: string[];
  porcoes: number | null;
  dicas: string | null;
}) {
  const [trocas, setTrocas] = useState<Record<number, string>>({});
  const comTrocas = ingredientes.map((linha, indice) => trocas[indice] ?? linha);

  function aoTrocar(indice: number, linha: string | null) {
    setTrocas((atual) => {
      const novo = { ...atual };
      if (linha) novo[indice] = linha;
      else delete novo[indice];
      return novo;
    });
  }

  return (
    <>
      <div className="mt-6">
        <ModoCozinha titulo={titulo} secao={secao} ingredientes={comTrocas} passos={passos} porcoes={porcoes} dicas={dicas} />
      </div>

      <section className="mt-10" aria-label="Ingredientes">
        <ListaIngredientes
          ingredientes={ingredientes}
          secao={secao}
          porcoes={porcoes}
          receitaId={receitaId}
          titulo={titulo}
          trocas={trocas}
          aoTrocar={aoTrocar}
        />
      </section>
    </>
  );
}
