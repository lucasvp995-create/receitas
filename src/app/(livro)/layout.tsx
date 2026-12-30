import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { getMembro, marcoDaFamilia } from "@/lib/dados";
import { FestaDaFamilia } from "@/components/FestaDaFamilia";
import { sair } from "@/lib/acoes";
import { ConviteInstalar } from "@/components/ConviteInstalar";
import { BotaoVoltar } from "@/components/BotaoVoltar";

export default async function LivroLayout({ children }: LayoutProps<"/">) {
  const membro = await getMembro();
  const marco = await marcoDaFamilia();

  return (
    <>
      <header className="sticky top-0 z-20 px-2 pt-2 print:hidden">
        <div className="argila mx-auto flex h-14 max-w-5xl items-center gap-3 rounded-full pl-5 pr-2">
          <BotaoVoltar />
          <Link href="/" className="flex items-baseline gap-2 whitespace-nowrap text-tinta">
            <span className="font-display relevo text-2xl font-black" style={{ fontVariationSettings: '"SOFT" 100' }}>Receitas</span>
            <span className="caixa hidden text-[0.7rem] text-tinta-suave min-[380px]:inline">da Família</span>
          </Link>
          <nav className="ml-auto flex items-center gap-1 sm:gap-2">
            <Link
              href="/busca"
              aria-label="Buscar receitas"
              className="rounded-full p-2 text-tinta-suave hover:bg-papel-escuro hover:text-tinta"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" strokeLinecap="round" />
              </svg>
            </Link>
            <Link
              href="/nova"
              className="rounded-full argila-botao bg-capa px-3.5 py-1.5 text-sm whitespace-nowrap font-semibold text-papel hover:bg-capa-escura"
            >
              + Nova<span className="hidden sm:inline"> receita</span>
            </Link>
            <details className="relative">
              <summary className="list-none cursor-pointer rounded-full p-0.5 [&::-webkit-details-marker]:hidden" aria-label="Conta">
                <Avatar pessoa={membro} tamanho={32} />
              </summary>
              <div className="argila absolute right-0 mt-3 w-52 rounded-[1.4rem] p-2">
                <p className="truncate px-2 py-1.5 text-sm font-semibold">{membro.nome}</p>
                <Link href="/perfil" className="block rounded-lg px-2 py-1.5 text-sm text-tinta-suave hover:bg-papel-escuro hover:text-tinta">
                  Meu perfil
                </Link>
                <Link href="/favoritas" className="block rounded-lg px-2 py-1.5 text-sm text-tinta-suave hover:bg-papel-escuro hover:text-tinta">
                  Quero fazer
                </Link>
                <Link href="/importar" className="block rounded-lg px-2 py-1.5 text-sm text-tinta-suave hover:bg-papel-escuro hover:text-tinta">
                  Importar receita
                </Link>
                <Link href="/sugestoes" className="block rounded-lg px-2 py-1.5 text-sm text-tinta-suave hover:bg-papel-escuro hover:text-tinta">
                  Sugestões da IA
                </Link>
                <Link href="/compras" className="block rounded-lg px-2 py-1.5 text-sm text-tinta-suave hover:bg-papel-escuro hover:text-tinta">
                  Lista de compras
                </Link>
                <Link href="/instalar" className="block rounded-lg px-2 py-1.5 text-sm text-tinta-suave hover:bg-papel-escuro hover:text-tinta">
                  Instalar o app
                </Link>
                <Link href="/imprimir" className="block rounded-lg px-2 py-1.5 text-sm text-tinta-suave hover:bg-papel-escuro hover:text-tinta">
                  Imprimir o livro
                </Link>
                <form action={sair}>
                  <button className="w-full rounded-lg px-2 py-1.5 text-left text-sm text-tinta-suave hover:bg-papel-escuro hover:text-tinta">
                    Sair
                  </button>
                </form>
              </div>
            </details>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-16 pt-6 print:max-w-none print:p-0">
        <ConviteInstalar />
        {marco && <FestaDaFamilia dados={marco} recente={marco.recente} />}
        {children}
      </main>
    </>
  );
}
