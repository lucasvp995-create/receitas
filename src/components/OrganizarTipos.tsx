"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FaixaCarregando } from "@/components/Carregando";
import { organizarTipos } from "@/lib/acoes";

// Quando há receitas sem tipo no capítulo (antigas ou recém-adicionadas), a IA organiza
// sozinha, uma vez por visita, e a lista se atualiza. Ninguém precisa tocar em nada.
export function OrganizarTipos({ secao, semTipo }: { secao: string; semTipo: number }) {
  const router = useRouter();
  const [aviso, setAviso] = useState<string | null>(null);
  const [rodando, setRodando] = useState(false);
  const [feitas, setFeitas] = useState(0);
  const comecou = useRef(false);

  useEffect(() => {
    const chave = `tipos-organizados-${secao}`;
    if (semTipo === 0 || comecou.current || sessionStorage.getItem(chave)) return;
    comecou.current = true;
    sessionStorage.setItem(chave, "1");
    (async () => {
      setRodando(true);
      setAviso(`Organizando ${semTipo === 1 ? "1 receita" : `${semTipo} receitas`} por tipo…`);
      let total = 0;
      for (let rodada = 0; rodada < 10; rodada++) {
        const resultado = await organizarTipos(secao).catch(() => null);
        if (!resultado || resultado.semColuna || resultado.erro) break;
        total += resultado.organizadas;
        setFeitas(total);
        router.refresh();
        if (!resultado.restam) break;
      }
      setRodando(false);
      setAviso(total > 0 ? `Pronto: ${total === 1 ? "1 receita organizada" : `${total} receitas organizadas`} por tipo.` : null);
      setTimeout(() => setAviso(null), 4000);
    })();
  }, [secao, semTipo, router]);

  if (!aviso) return null;
  if (rodando) return <FaixaCarregando texto={aviso} feito={feitas} total={semTipo} />;
  return (
    <p role="status" className="argila-cor mt-4 rounded-2xl bg-dourado/25 px-4 py-2.5 text-sm">
      {aviso}
    </p>
  );
}
