"use client";

import { useState, useTransition } from "react";
import { mudarTipo } from "@/lib/acoes";
import { TIPOS } from "@/lib/tipos";
import type { Secao } from "@/lib/livro";

// O tipo da receita no capítulo. A IA escolhe; qualquer pessoa da família corrige aqui.
export function EscolherTipo({ receitaId, secao, atual }: { receitaId: string; secao: Secao; atual: string | null }) {
  const [tipo, setTipo] = useState(atual ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, iniciar] = useTransition();

  return (
    <div className="mt-3 flex flex-wrap items-center justify-end gap-2 text-xs print:hidden">
      <label htmlFor="tipo-da-receita" className="caixa">Tipo no capítulo</label>
      <select
        id="tipo-da-receita"
        value={tipo}
        disabled={salvando}
        onChange={(e) => {
          const novo = e.target.value;
          const antes = tipo;
          setTipo(novo);
          setErro(null);
          iniciar(async () => {
            const resultado = await mudarTipo(receitaId, novo);
            if (resultado?.erro) {
              setTipo(antes);
              setErro(resultado.erro);
            }
          });
        }}
        className="w-auto rounded-full border border-borda bg-papel-claro px-3 py-1 text-sm text-tinta"
      >
        {!tipo && <option value="">Escolher…</option>}
        {TIPOS[secao].map((t) => (
          <option key={t.id} value={t.id}>{t.nome}</option>
        ))}
      </select>
      {erro && <span className="w-full text-right text-salgado">{erro}</span>}
    </div>
  );
}
