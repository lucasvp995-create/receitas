import Image from "next/image";
import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { bandeira, formatarTempo, SECOES, type ResumoReceita } from "@/lib/livro";

const FUNDO_SEM_FOTO = {
  salgado: "bg-salgado",
  doce: "bg-doce",
  bebidas: "bg-bebidas",
};

export function CartaoReceita({ receita }: { receita: ResumoReceita }) {
  const tempo = formatarTempo(receita.tempo_minutos);
  return (
    <Link
      href={`/receita/${receita.id}`}
      className="argila group flex flex-col overflow-hidden rounded-[1.5rem] p-1.5 transition hover:-translate-y-0.5 active:translate-y-px"
    >
      <div className="relative aspect-[4/3] overflow-hidden rounded-[1.1rem] shadow-[inset_0_2px_6px_rgb(0_0_0/0.15)]">
        {receita.foto_capa ? (
          <Image
            src={receita.foto_capa}
            alt=""
            fill
            sizes="(min-width: 1024px) 300px, (min-width: 640px) 45vw, 50vw"
            className="object-cover transition duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div
            className={`argila-cor relevo flex h-full items-center justify-center rounded-[1.1rem] font-display text-6xl font-black text-papel-claro ${FUNDO_SEM_FOTO[receita.secao]}`}
            style={{ fontVariationSettings: '"SOFT" 100' }}
          >
            {receita.titulo.charAt(0).toUpperCase()}
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col px-2 pb-2 pt-2.5">
        <h3 className="caixa text-[0.95rem] leading-snug">{receita.titulo}</h3>
        <div className="mt-1 flex flex-1 items-end gap-2">
          <p className="min-w-0 flex-1 self-start text-sm text-tinta-suave">
            {bandeira(receita.pais)} {receita.pais}
            {receita.categoria ? ` · ${receita.categoria}` : ` · ${SECOES[receita.secao].nome}`}
            {tempo ? ` · ${tempo}` : ""}
          </p>
          {receita.autor && (
            <span title={`Adicionada por ${receita.autor.nome.split(" ")[0]}`} className="shrink-0">
              <span className="sr-only">Adicionada por {receita.autor.nome.split(" ")[0]}</span>
              <Avatar pessoa={receita.autor} tamanho={30} />
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

export function GradeReceitas({ receitas }: { receitas: ResumoReceita[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
      {receitas.map((receita) => (
        <CartaoReceita key={receita.id} receita={receita} />
      ))}
    </div>
  );
}

// Um subtítulo de seção com um fio fino, como nos livros.
export function Subtitulo({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="caixa mb-4 flex items-center gap-3 text-sm text-tinta-suave">
      {children}
      <span className="h-px flex-1 bg-borda" aria-hidden />
    </h2>
  );
}
