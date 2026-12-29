import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icone } from "@/components/Icone";
import { NavegarCapitulo, type Ordem } from "@/components/NavegarCapitulo";
import { OrganizarTipos } from "@/components/OrganizarTipos";
import { receitasDoCapitulo } from "@/lib/dados";
import { eSecao, SECOES } from "@/lib/livro";
import { eTipoDaSecao } from "@/lib/tipos";

const COR_TITULO = { salgado: "text-salgado", doce: "text-doce", bebidas: "text-bebidas" };
const ORDENS: Ordem[] = ["az", "novas", "amassadas"];

export async function generateMetadata({ params }: PageProps<"/secao/[secao]">): Promise<Metadata> {
  const { secao } = await params;
  return { title: eSecao(secao) ? SECOES[secao].nome : "Capítulo" };
}

export default async function SecaoPage({ params, searchParams }: PageProps<"/secao/[secao]">) {
  const { secao } = await params;
  if (!eSecao(secao)) notFound();
  const busca = await searchParams;
  const texto = (valor: unknown) => (typeof valor === "string" && valor ? valor : null);
  const ordem = texto(busca.ordem);

  const { receitas, temTipo } = await receitasDoCapitulo(secao);
  const semTipo = temTipo ? receitas.filter((r) => !eTipoDaSecao(secao, r.tipo)).length : 0;

  return (
    <div>
      <p className="caixa text-xs text-tinta-suave">
        <Link href="/" className="hover:underline">Índice</Link> / Capítulo
      </p>
      <div className="mt-1 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className={`caixa text-4xl sm:text-5xl ${COR_TITULO[secao]}`}>{SECOES[secao].nome}</h1>
          <p className="mt-1 font-serif text-lg text-tinta-suave italic">{SECOES[secao].frase}</p>
        </div>
        <Icone nome={secao} tamanho={88} />
      </div>

      <OrganizarTipos secao={secao} semTipo={semTipo} />

      {receitas.length > 0 ? (
        <NavegarCapitulo
          secao={secao}
          receitas={receitas}
          inicial={{
            tipo: texto(busca.tipo),
            pais: texto(busca.pais),
            busca: texto(busca.busca) ?? "",
            ordem: ORDENS.includes(ordem as Ordem) ? (ordem as Ordem) : "az",
          }}
        />
      ) : (
        <div className="argila mt-6 rounded-[1.75rem] p-8 text-center">
          <p className="text-tinta-suave">Nenhuma receita aqui ainda.</p>
          <Link
            href={`/nova?secao=${secao}`}
            className="mt-4 inline-block rounded-full argila-botao bg-capa px-5 py-2.5 font-semibold text-papel hover:bg-capa-escura"
          >
            Adicionar uma receita {secao === "bebidas" ? "de bebida" : secao === "doce" ? "doce" : "salgada"}
          </Link>
        </div>
      )}
    </div>
  );
}
