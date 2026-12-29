import type { Metadata } from "next";
import { Icone } from "@/components/Icone";
import Link from "next/link";
import { FormularioReceita } from "@/components/FormularioReceita";
import { getMembro } from "@/lib/dados";
import { eSecao } from "@/lib/livro";

export const metadata: Metadata = { title: "Nova receita" };

export default async function NovaReceitaPage({ searchParams }: PageProps<"/nova">) {
  const membro = await getMembro();
  const { secao } = await searchParams;

  return (
    <div className="argila mx-auto max-w-2xl rounded-[2rem] px-5 py-7 sm:px-10">
      <div className="flex items-center gap-3">
        <Icone nome="nova" tamanho={72} />
        <h1 className="caixa text-2xl text-salgado">Nova receita</h1>
      </div>
      <Link
        href="/importar"
        className="mt-4 mb-7 flex items-center justify-between gap-3 argila-cor argila-botao rounded-[1.4rem] bg-dourado px-4 py-3"
      >
        <span>
          <span className="block font-semibold">Achou a receita em outro lugar?</span>
          <span className="text-sm text-tinta/80">Importe de um site, vídeo do YouTube ou foto, e a IA escreve para você.</span>
        </span>
        <span className="caixa shrink-0 text-xs">Importar →</span>
      </Link>
      <Link
        href="/sugestoes"
        className="-mt-4 mb-7 flex items-center justify-between gap-3 argila argila-botao rounded-[1.4rem] px-4 py-3"
      >
        <Icone nome="ideia" tamanho={48} className="-ml-1" />
        <span className="flex-1">
          <span className="block font-semibold">Sem ideia?</span>
          <span className="text-sm text-tinta-suave">A IA sugere receitas novas pensando no gosto da família.</span>
        </span>
        <span className="caixa shrink-0 text-xs">Sugestões →</span>
      </Link>
      <FormularioReceita membroId={membro.id} secaoInicial={typeof secao === "string" && eSecao(secao) ? secao : undefined} />
    </div>
  );
}
