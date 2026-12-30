"use client";

import { TelaCarregando } from "@/components/Carregando";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { opcoesDeCapa, porCapaDaFamilia, porCapaDaInternet, type OpcaoCapa, type ResultadoCapa } from "@/lib/acoes";
import { reduzirFoto } from "@/lib/fotos";
import { createClient } from "@/lib/supabase/client";

// "Mudar capa": qualquer pessoa da família troca a foto de capa de uma receita por uma foto
// sua, por uma das fotos que a família postou, ou por uma foto do prato achada na internet.
export function MudarCapa({
  receitaId,
  membroId,
  temCapa,
  fotosDaFamilia,
}: {
  receitaId: string;
  membroId: string;
  temCapa: boolean;
  fotosDaFamilia: string[];
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [opcoes, setOpcoes] = useState<OpcaoCapa[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [trabalhando, iniciar] = useTransition();
  const [buscando, iniciarBusca] = useTransition();

  function concluir(resultado: ResultadoCapa) {
    if ("erro" in resultado) {
      setErro(resultado.erro);
      return;
    }
    setAberto(false);
    setOpcoes(null);
    setAviso("Capa nova!");
    router.refresh();
  }

  function enviar(evento: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!arquivo) return;
    setErro(null);
    iniciar(async () => {
      try {
        const supabase = createClient();
        const caminho = `${membroId}/${crypto.randomUUID()}.jpg`;
        const { error } = await supabase.storage
          .from("fotos")
          .upload(caminho, await reduzirFoto(arquivo), { contentType: "image/jpeg" });
        if (error) throw error;
        concluir(await porCapaDaFamilia(receitaId, supabase.storage.from("fotos").getPublicUrl(caminho).data.publicUrl));
      } catch {
        setErro("Não consegui enviar a foto. Tente outra.");
      }
    });
  }

  function buscar() {
    setErro(null);
    iniciarBusca(async () => {
      const resultado = await opcoesDeCapa(receitaId).catch(() => ({ erro: "Não consegui buscar fotos agora. Tente de novo." }));
      if ("erro" in resultado) setErro(resultado.erro);
      else setOpcoes(resultado.opcoes);
    });
  }

  if (!aberto) {
    return (
      <div className="flex items-center gap-3 print:hidden">
        <button
          type="button"
          onClick={() => {
            setAberto(true);
            setAviso(null);
          }}
          className="argila argila-botao rounded-full px-4 py-2 text-sm font-semibold"
        >
          {temCapa ? "Mudar capa" : "Pôr uma capa"}
        </button>
        {aviso && <span className="text-sm text-bebidas" aria-live="polite">{aviso}</span>}
      </div>
    );
  }

  const ocupado = trabalhando || buscando;
  const botao = "argila-botao rounded-full px-4 py-2 text-sm font-semibold disabled:opacity-60";

  return (
    <section className="argila space-y-5 rounded-[1.75rem] p-4 sm:p-5 print:hidden" aria-label="Mudar capa">
      {trabalhando && (
        <TelaCarregando
          titulo="Guardando a foto…"
          frases={["Enviando a foto", "Colando na capa"]}
          ficar
          textoFicar="Se sair agora, a foto não chega."
          sair={{ titulo: "Ainda estou guardando", texto: "Se sair agora, a foto não chega." }}
        />
      )}
      {buscando && <TelaCarregando titulo="Procurando fotos…" frases={["Procurando na internet", "Separando as que mostram o prato"]} />}
      <div className="flex items-start justify-between gap-3">
        <p className="caixa text-xs">Mudar a capa</p>
        <button type="button" onClick={() => setAberto(false)} className="text-sm text-tinta-suave underline">
          Fechar
        </button>
      </div>

      <div className="flex flex-wrap gap-3">
        <label className={`${botao} cursor-pointer bg-capa text-papel hover:bg-capa-escura ${ocupado ? "pointer-events-none opacity-60" : ""}`}>
          {trabalhando ? "Guardando…" : "Enviar uma foto"}
          <input type="file" accept="image/*" onChange={enviar} className="sr-only" disabled={ocupado} />
        </label>
        <button type="button" onClick={buscar} disabled={ocupado} className={`${botao} argila`}>
          {buscando ? "Procurando na internet…" : opcoes ? "Buscar de novo" : "Buscar fotos desta receita"}
        </button>
      </div>

      {fotosDaFamilia.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-semibold">Fotos da família</p>
          <ul className="flex flex-wrap gap-2">
            {fotosDaFamilia.map((foto) => (
              <li key={foto}>
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => iniciar(async () => concluir(await porCapaDaFamilia(receitaId, foto)))}
                  className="relative block h-20 w-24 overflow-hidden rounded-lg border border-borda hover:ring-2 hover:ring-dourado disabled:opacity-60"
                  aria-label="Usar esta foto da família como capa"
                >
                  <Image src={foto} alt="" fill sizes="96px" className="object-cover" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {opcoes && (
        <div>
          <p className="mb-2 text-sm font-semibold">Toque na foto que mostra o prato</p>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {opcoes.map((opcao) => (
              <li key={opcao.grande}>
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => iniciar(async () => concluir(await porCapaDaInternet(receitaId, opcao)))}
                  className="relative block aspect-[4/3] w-full overflow-hidden rounded-lg border border-borda hover:ring-2 hover:ring-dourado disabled:opacity-60"
                  aria-label="Usar esta foto como capa"
                >
                  <Image src={opcao.miniatura} alt="" fill sizes="160px" className="object-cover" unoptimized />
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-tinta-suave">Fotos de sites de receita, do link da receita e de bancos de fotos grátis.</p>
        </div>
      )}

      {erro && <p role="alert" className="rounded-lg bg-salgado/10 px-4 py-3 text-sm text-salgado">{erro}</p>}
    </section>
  );
}
