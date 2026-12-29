import Link from "next/link";
import { Capa, Plaquinha } from "@/components/Capa";
import { GradeReceitas, Subtitulo } from "@/components/CartaoReceita";
import { BuscarCapas } from "@/components/BuscarCapas";
import { ConferirCapasDeVideo } from "@/components/ConferirCapasDeVideo";
import { Icone } from "@/components/Icone";
import { CozinhaRecente } from "@/components/CozinhaRecente";
import { capasQueFaltam, contarPorSecao, receitasRecentes, versoesRecentes } from "@/lib/dados";
import { SECOES, type Secao } from "@/lib/livro";

const PLACA = {
  salgado: "bg-salgado",
  doce: "bg-doce",
  bebidas: "bg-bebidas",
};

export default async function IndicePage() {
  const [contagem, recentes, cozinha, semCapa] = await Promise.all([
    contarPorSecao(),
    receitasRecentes(),
    versoesRecentes(),
    capasQueFaltam(),
  ]);
  const total = contagem.salgado + contagem.doce + contagem.bebidas;

  return (
    <div className="space-y-10">
      <ConferirCapasDeVideo />
      <Capa compacta>
        <Plaquinha>
          {total === 0 ? "Esperando a primeira receita" : `${total} ${total === 1 ? "receita" : "receitas"}`}
        </Plaquinha>
      </Capa>

      <section aria-labelledby="capitulos">
        <Subtitulo id="capitulos">Capítulos</Subtitulo>
        <div className="grid gap-3 sm:grid-cols-3">
          {(Object.keys(SECOES) as Secao[]).map((secao) => (
            <Link
              key={secao}
              href={`/secao/${secao}`}
              className={`argila-cor argila-botao group relative flex items-center gap-2 overflow-hidden rounded-[1.75rem] p-5 pr-3 text-papel-claro ${PLACA[secao]}`}
            >
              <span className="min-w-0 flex-1">
                <span className="caixa relevo block text-2xl">{SECOES[secao].nome}</span>
                <span className="mt-1 block font-serif text-papel-claro/85 italic">{SECOES[secao].frase}</span>
                <span className="argila caixa mt-4 inline-block rounded-full px-3 py-1 text-[0.7rem] text-tinta">
                  {contagem[secao]} {contagem[secao] === 1 ? "receita" : "receitas"} →
                </span>
              </span>
              <Icone nome={secao} tamanho={96} className="-my-2 transition group-hover:-rotate-6 group-hover:scale-105" />
            </Link>
          ))}
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2" aria-label="Atalhos">
        <Link href="/sugestoes" className="argila-cor argila-botao flex items-center gap-3 rounded-[1.5rem] bg-dourado p-3 pr-4">
          <Icone nome="ideia" tamanho={64} />
          <span>
            <span className="caixa text-sm">Sem ideia para hoje?</span>
            <span className="mt-1 block text-sm text-tinta/80">Peça sugestões de receitas novas para a IA →</span>
          </span>
        </Link>
        <Link href="/compras" className="argila argila-botao flex items-center gap-3 rounded-[1.5rem] p-3 pr-4">
          <Icone nome="compras" tamanho={64} />
          <span>
            <span className="caixa text-sm text-bebidas">Lista de compras</span>
            <span className="mt-1 block text-sm text-tinta-suave">Os ingredientes que você separou para comprar →</span>
          </span>
        </Link>
      </section>

      {cozinha.length > 0 && (
        <section aria-labelledby="cozinha">
          <Subtitulo id="cozinha">Na cozinha da família</Subtitulo>
          <CozinhaRecente versoes={cozinha} />
        </section>
      )}

      <section aria-labelledby="recentes">
        <Subtitulo id="recentes">Adicionadas recentemente</Subtitulo>
        {semCapa > 0 && (
          <div className="mb-4">
            <BuscarCapas semFoto={semCapa} />
          </div>
        )}
        {recentes.length > 0 ? (
          <GradeReceitas receitas={recentes} />
        ) : (
          <div className="argila rounded-[1.75rem] p-8 text-center">
            <p className="text-tinta-suave">Ainda não há receitas no livro.</p>
            <Link
              href="/nova"
              className="mt-4 inline-block rounded-full argila-botao bg-capa px-5 py-2.5 font-semibold text-papel hover:bg-capa-escura"
            >
              Escrever a primeira receita
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
