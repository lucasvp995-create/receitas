"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { criarReceita, editarReceita, procurarParecidas, type DadosReceita } from "@/lib/acoes";
import type { Parecida } from "@/lib/parecidas";
import {
  CATEGORIAS,
  DIFICULDADES,
  eFotoIlustrativa,
  eSubtitulo,
  formatarTempo,
  PAISES,
  SECOES,
  type Rascunho,
  type Receita,
  type Secao,
} from "@/lib/livro";
import { escalarLinha } from "@/lib/porcoes";
import { reduzirFoto } from "@/lib/fotos";
import { TelaCarregando } from "@/components/Carregando";
import { createClient } from "@/lib/supabase/client";

type Props = {
  membroId: string;
  receita?: Receita;
  // Receita lida pela IA, para revisar antes de guardar.
  rascunho?: Rascunho;
  secaoInicial?: Secao;
  aoCancelar?: () => void;
};

const COR = { salgado: "text-salgado", doce: "text-doce", bebidas: "text-bebidas" };

function escalarTexto(texto: string, fator: number) {
  if (fator === 1) return texto;
  return texto
    .split("\n")
    .map((linha) => (eSubtitulo(linha) ? linha : escalarLinha(linha, fator).map((pedaco) => pedaco.texto).join("")))
    .join("\n");
}

function linhasDe(texto: string) {
  return texto.split("\n").map((linha) => linha.trim()).filter(Boolean);
}

export function FormularioReceita({ membroId, receita, rascunho, secaoInicial, aoCancelar }: Props) {
  const inicial = receita ?? rascunho;
  const [secao, setSecao] = useState<Secao>(inicial?.secao ?? secaoInicial ?? "salgado");
  const [foto, setFoto] = useState<File | null>(null);
  const [previa, setPrevia] = useState<string | null>(inicial?.foto_capa ?? null);
  // Tirou a foto de propósito: ao guardar, não pomos uma foto ilustrativa no lugar.
  const [semFoto, setSemFoto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, iniciar] = useTransition();
  // Receitas do livro iguais ou parecidas com esta nova; quem adiciona decide.
  const [parecidas, setParecidas] = useState<Parecida[] | null>(null);
  const mesmoAssim = useRef(false);
  const formulario = useRef<HTMLFormElement>(null);
  const [tempo, setTempo] = useState(inicial?.tempo_minutos ? String(inicial.tempo_minutos) : "");
  // Os ingredientes como vieram, para as porções de "base"; o que se vê e se guarda
  // é recalculado para "porcoes" quando "ajustar" está ligado.
  const [ingredientesBase, setIngredientesBase] = useState(inicial?.ingredientes.join("\n") ?? "");
  const [base, setBase] = useState<number | null>(inicial?.porcoes ?? null);
  const [porcoes, setPorcoes] = useState<number | null>(inicial?.porcoes ?? null);
  const [ajustar, setAjustar] = useState(true);
  const [passos, setPassos] = useState(inicial?.passos.join("\n") ?? "");
  // Uma receita lida pela IA abre como lista para conferir; o resto, direto para escrever.
  const [editando, setEditando] = useState({ ingredientes: !rascunho, passos: !rascunho });

  const fator = ajustar && base && porcoes ? porcoes / base : 1;
  const ingredientes = escalarTexto(ingredientesBase, fator);
  const tempoEscrito = formatarTempo(Number.parseInt(tempo, 10) || null);

  function mudarPorcoes(novas: number | null) {
    setPorcoes(novas);
    if (!base && novas) setBase(novas);
  }

  function editarIngredientes() {
    // Ao abrir para editar, as quantidades recalculadas passam a ser as da receita.
    setIngredientesBase(ingredientes);
    setBase(porcoes);
    setEditando((atual) => ({ ...atual, ingredientes: true }));
  }

  function escolherFoto(evento: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    if (!arquivo) return;
    setFoto(arquivo);
    setPrevia(URL.createObjectURL(arquivo));
  }

  function removerFoto() {
    setFoto(null);
    setPrevia(null);
    setSemFoto(true);
  }

  function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const form = new FormData(evento.currentTarget);
    const campo = (nome: string) => String(form.get(nome) ?? "");
    setErro(null);

    iniciar(async () => {
      if (!receita && !mesmoAssim.current) {
        const { parecidas: achadas } = await procurarParecidas(campo("titulo"), ingredientes).catch(() => ({ parecidas: [] }));
        if (achadas.length) {
          setParecidas(achadas);
          return;
        }
      }

      let fotoCapa = previa && !foto ? previa : null;
      if (foto) {
        try {
          const supabase = createClient();
          const caminho = `${membroId}/${crypto.randomUUID()}.jpg`;
          const { error } = await supabase.storage
            .from("fotos")
            .upload(caminho, await reduzirFoto(foto), { contentType: "image/jpeg" });
          if (error) throw error;
          fotoCapa = supabase.storage.from("fotos").getPublicUrl(caminho).data.publicUrl;
        } catch {
          setErro("Não consegui enviar a foto. Tente outra ou salve sem foto.");
          return;
        }
      }

      const dados: DadosReceita = {
        titulo: campo("titulo"),
        secao,
        pais: campo("pais"),
        categoria: campo("categoria"),
        descricao: campo("descricao"),
        tempo_minutos: tempo,
        porcoes: porcoes ? String(porcoes) : "",
        dificuldade: campo("dificuldade"),
        ingredientes,
        passos,
        dicas: campo("dicas"),
        fonte_url: campo("fonte_url"),
        credito: campo("credito"),
        foto_capa: fotoCapa,
        origem: rascunho?.origem,
        buscar_foto: !semFoto,
      };
      const resultado = receita ? await editarReceita(receita.id, dados) : await criarReceita(dados);
      if (resultado?.erro) setErro(resultado.erro);
    });
  }

  const rotulo = "mb-1.5 block text-sm font-semibold";
  const ajuda = "mt-1 text-sm text-tinta-suave";
  const botaoPasso = "grid size-8 shrink-0 place-items-center rounded-full text-lg leading-none hover:bg-papel-escuro disabled:opacity-30";
  const corSecao = { salgado: "peer-checked:border-salgado peer-checked:bg-salgado/10 peer-checked:text-salgado", doce: "peer-checked:border-doce peer-checked:bg-doce/10 peer-checked:text-doce", bebidas: "peer-checked:border-bebidas peer-checked:bg-bebidas/10 peer-checked:text-bebidas" };

  return (
    <form ref={formulario} onSubmit={enviar} className="space-y-6">
      {salvando && (
        <TelaCarregando
          titulo={receita ? "Salvando…" : "Guardando no livro…"}
          frases={[
            ...(receita ? [] : ["Conferindo se ela já está no livro"]),
            ...(foto ? ["Enviando a foto"] : []),
            "Colando na página",
          ]}
          ficar={Boolean(foto)}
          textoFicar="Se sair agora, a foto não chega e a receita pode não ser guardada."
          sair={{ titulo: "Ainda estou guardando", texto: "Se sair agora, a receita pode não ser guardada." }}
        />
      )}
      <div>
        <label htmlFor="titulo" className={rotulo}>Nome da receita</label>
        <input id="titulo" name="titulo" required defaultValue={inicial?.titulo} placeholder="Ex.: Carbonara do vô" className="campo text-lg font-semibold" />
      </div>

      <fieldset>
        <legend className={rotulo}>É salgado, doce ou bebida?</legend>
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(SECOES) as Secao[]).map((opcao) => (
            <label key={opcao} className="cursor-pointer">
              <input type="radio" name="secao" value={opcao} checked={secao === opcao} onChange={() => setSecao(opcao)} className="peer sr-only" />
              <span className={`block rounded-lg border-2 border-borda bg-papel-claro py-2.5 text-center caixa text-sm transition peer-focus-visible:ring-2 peer-focus-visible:ring-dourado ${corSecao[opcao]}`}>
                {SECOES[opcao].nome}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="pais" className={rotulo}>País de origem</label>
          <input id="pais" name="pais" list="lista-paises" defaultValue={inicial?.pais ?? "Brasil"} className="campo" />
          <datalist id="lista-paises">
            {PAISES.map((pais) => <option key={pais} value={pais} />)}
          </datalist>
        </div>
        <div>
          <label htmlFor="categoria" className={rotulo}>Tipo de prato <span className="font-normal text-tinta-suave">(opcional)</span></label>
          <input id="categoria" name="categoria" list="lista-categorias" defaultValue={inicial?.categoria ?? ""} placeholder="Ex.: Massa, Bolo, Drink" className="campo" />
          <datalist id="lista-categorias">
            {CATEGORIAS.map((categoria) => <option key={categoria} value={categoria} />)}
          </datalist>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="credito" className={rotulo}>Receita de <span className="font-normal text-tinta-suave">(opcional)</span></label>
          <input id="credito" name="credito" maxLength={120} defaultValue={inicial?.credito ?? ""} placeholder="Ex.: Joshua Weissman, Vó Lúcia" className="campo" />
          <p className={ajuda}>O chef, o canal ou a pessoa que criou. Vazio, o livro mostra o site de onde veio.</p>
        </div>
        <div>
          <label htmlFor="fonte_url" className={rotulo}>Link original <span className="font-normal text-tinta-suave">(opcional)</span></label>
          <input id="fonte_url" name="fonte_url" type="url" inputMode="url" defaultValue={inicial?.fonte_url ?? ""} placeholder="https://…" className="campo" />
        </div>
      </div>

      <div>
        <label htmlFor="descricao" className={rotulo}>Uma frase sobre ela <span className="font-normal text-tinta-suave">(opcional)</span></label>
        <input id="descricao" name="descricao" defaultValue={inicial?.descricao ?? ""} placeholder="Ex.: Cremosa, sem creme de leite, como em Roma." className="campo" />
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="tempo_minutos" className={rotulo}>Tempo total (min)</label>
          <input id="tempo_minutos" type="number" inputMode="numeric" min={1} value={tempo} onChange={(evento) => setTempo(evento.target.value)} className="campo" />
          {tempoEscrito && Number(tempo) >= 60 && <p className={ajuda} aria-live="polite">= {tempoEscrito}</p>}
        </div>
        <div>
          <span id="rotulo-porcoes" className={rotulo}>Rende</span>
          <div role="group" aria-labelledby="rotulo-porcoes" className="campo flex items-center justify-between gap-1 px-1.5 py-1">
            <button type="button" onClick={() => mudarPorcoes(Math.max(1, (porcoes ?? 2) - 1))} disabled={porcoes === 1} className={botaoPasso} aria-label="Menos porções">−</button>
            <input
              id="porcoes"
              type="number"
              inputMode="numeric"
              min={1}
              max={99}
              value={porcoes ?? ""}
              onChange={(evento) => mudarPorcoes(Number.parseInt(evento.target.value, 10) || null)}
              aria-label="Porções"
              className="w-10 bg-transparent text-center font-semibold [appearance:textfield] focus:outline-none [&::-webkit-inner-spin-button]:appearance-none"
            />
            <button type="button" onClick={() => mudarPorcoes(Math.min(99, (porcoes ?? 0) + 1))} disabled={porcoes === 99} className={botaoPasso} aria-label="Mais porções">+</button>
          </div>
          <p className={ajuda}>{porcoes === 1 ? "porção" : "porções"}</p>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <label htmlFor="dificuldade" className={rotulo}>Dificuldade</label>
          <select id="dificuldade" name="dificuldade" defaultValue={inicial?.dificuldade ?? ""} className="campo">
            <option value="">—</option>
            {Object.entries(DIFICULDADES).map(([valor, nome]) => <option key={valor} value={valor}>{nome}</option>)}
          </select>
        </div>
      </div>

      {base && porcoes && porcoes !== base && (
        <div className="-mt-2 rounded-lg border border-borda bg-papel-claro px-4 py-3 text-sm" aria-live="polite">
          <label className="flex cursor-pointer items-start gap-2.5">
            <input type="checkbox" checked={ajustar} onChange={(evento) => setAjustar(evento.target.checked)} className="mt-0.5 size-4 accent-current" />
            <span>
              <strong>Ajustar os ingredientes para {porcoes} {porcoes === 1 ? "porção" : "porções"}</strong>
              <span className="block text-tinta-suave">
                {ajustar
                  ? `A receita original rende ${base}. As quantidades abaixo já foram recalculadas.`
                  : `Só o número muda: as quantidades continuam as da receita original (${base}).`}
              </span>
            </span>
          </label>
        </div>
      )}

      <div>
        <div className="mb-1.5 flex items-baseline justify-between gap-3">
          <label htmlFor="ingredientes" className="text-sm font-semibold">
            Ingredientes{!editando.ingredientes && <span className="font-normal text-tinta-suave"> ({linhasDe(ingredientes).filter((l) => !eSubtitulo(l)).length})</span>}
          </label>
          {!editando.ingredientes && (
            <button type="button" onClick={editarIngredientes} className="text-sm font-semibold underline">Editar</button>
          )}
        </div>
        {editando.ingredientes ? (
          <>
            <textarea id="ingredientes" required rows={Math.min(16, Math.max(8, linhasDe(ingredientes).length + 1))} value={ingredientes} onChange={(evento) => { setIngredientesBase(evento.target.value); setBase(porcoes); }} placeholder={"400 g de espaguete\n150 g de guanciale\n4 gemas\nPara finalizar:\nPecorino ralado a gosto"} className="campo leading-relaxed" />
            <p className={ajuda}>Um ingrediente por linha. Termine uma linha com “:” para criar um subtítulo, como “Para o molho:”.</p>
          </>
        ) : (
          <ul className="rounded-lg border border-borda bg-papel-claro px-4 py-3">
            {linhasDe(ingredientesBase).map((linha, indice) =>
              eSubtitulo(linha) ? (
                <li key={indice} className={`caixa pt-3 pb-1 text-xs first:pt-0 ${COR[secao]}`}>{linha.replace(/:\s*$/, "")}</li>
              ) : (
                <li key={indice} className="flex gap-2.5 border-b border-borda/60 py-1.5 leading-snug last:border-0">
                  <span className={`mt-[0.45em] size-1.5 shrink-0 rounded-full bg-current ${COR[secao]}`} aria-hidden />
                  <span>
                    {escalarLinha(linha, fator).map((pedaco, posicao) =>
                      pedaco.mudou ? <strong key={posicao} className={COR[secao]}>{pedaco.texto}</strong> : pedaco.texto,
                    )}
                  </span>
                </li>
              ),
            )}
          </ul>
        )}
      </div>

      <div>
        <div className="mb-1.5 flex items-baseline justify-between gap-3">
          <label htmlFor="passos" className="text-sm font-semibold">
            Modo de preparo{!editando.passos && <span className="font-normal text-tinta-suave"> ({linhasDe(passos).length} passos)</span>}
          </label>
          {!editando.passos && (
            <button type="button" onClick={() => setEditando((atual) => ({ ...atual, passos: true }))} className="text-sm font-semibold underline">Editar</button>
          )}
        </div>
        {editando.passos ? (
          <>
            <textarea id="passos" required rows={Math.min(16, Math.max(8, linhasDe(passos).length + 2))} value={passos} onChange={(evento) => setPassos(evento.target.value)} placeholder={"Cozinhe a massa em água com sal.\nDoure o guanciale na frigideira.\nMisture tudo fora do fogo com as gemas."} className="campo leading-relaxed" />
            <p className={ajuda}>Um passo por linha. O livro numera sozinho.</p>
          </>
        ) : (
          <ol className="rounded-lg border border-borda bg-papel-claro px-4 py-3">
            {linhasDe(passos).map((passo, indice) => (
              <li key={indice} className="flex gap-3 border-b border-borda/60 py-2 leading-snug last:border-0">
                <span className={`caixa w-5 shrink-0 text-right tracking-normal ${COR[secao]}`}>{indice + 1}</span>
                <span>{passo}</span>
              </li>
            ))}
          </ol>
        )}
        {fator !== 1 && (
          <p className={ajuda}>O modo de preparo continua com as medidas da receita original.</p>
        )}
      </div>

      <div>
        <label htmlFor="dicas" className={rotulo}>Dicas <span className="font-normal text-tinta-suave">(opcional)</span></label>
        <textarea id="dicas" name="dicas" rows={3} defaultValue={inicial?.dicas ?? ""} placeholder="Segredos, substituições, como servir…" className="campo leading-relaxed" />
      </div>

      <div>
        <span className={rotulo}>Foto do prato <span className="font-normal text-tinta-suave">(opcional)</span></span>
        {previa ? (
          <div className="flex items-end gap-3">
            <div className="relative h-32 w-44 overflow-hidden rounded-lg border border-borda">
              <Image src={previa} alt="Prévia da foto" fill sizes="176px" className="object-cover" unoptimized />
            </div>
            <div className="space-y-2">
              {!foto && eFotoIlustrativa(previa) && (
                <p className="max-w-56 text-sm text-tinta-suave">
                  Foto ilustrativa, achada na internet. Troque por uma sua quando quiser.
                </p>
              )}
              <div className="flex flex-wrap gap-3">
                <label className="cursor-pointer text-sm font-semibold text-tinta underline">
                  Trocar foto
                  <input type="file" accept="image/*" onChange={escolherFoto} className="sr-only" />
                </label>
                <button type="button" onClick={removerFoto} className="text-sm text-salgado underline">Remover foto</button>
              </div>
            </div>
          </div>
        ) : (
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-borda bg-papel-claro px-4 py-8 text-center text-tinta-suave hover:border-tinta-suave">
            <span className="font-semibold text-tinta">Escolher ou tirar uma foto</span>
            <span className="text-sm">
              {receita || semFoto ? "JPG, PNG ou HEIC do celular" : "Sem foto, o livro põe uma foto ilustrativa do prato"}
            </span>
            <input type="file" accept="image/*" onChange={escolherFoto} className="sr-only" />
          </label>
        )}
      </div>

      {erro && <p role="alert" className="rounded-lg bg-salgado/10 px-4 py-3 text-salgado">{erro}</p>}

      {parecidas?.length ? (
        <div role="alert" className="rounded-lg border-2 border-dourado bg-dourado/10 px-4 py-4">
          <p className="font-semibold">
            {parecidas.some((p) => p.tipo === "igual")
              ? "Essa receita já está no livro."
              : parecidas.length === 1
                ? "O livro já tem uma receita muito parecida."
                : "O livro já tem receitas muito parecidas."}
          </p>
          <ul className="mt-2 space-y-1">
            {parecidas.map((parecida) => (
              <li key={parecida.id}>
                <Link href={`/receita/${parecida.id}`} target="_blank" className="font-semibold underline">
                  {parecida.titulo}
                </Link>
                <span className="text-tinta-suave"> · {parecida.tipo === "igual" ? "mesmo nome" : "parecida"}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" onClick={aoCancelar ?? (() => history.back())} className="rounded-full border-2 border-borda bg-papel-claro px-5 py-2.5 font-semibold hover:bg-papel-escuro">
              Descartar esta
            </button>
            <button
              type="button"
              disabled={salvando}
              onClick={() => {
                mesmoAssim.current = true;
                setParecidas(null);
                formulario.current?.requestSubmit();
              }}
              className="rounded-full argila-botao bg-capa px-5 py-2.5 font-semibold text-papel hover:bg-capa-escura disabled:opacity-60"
            >
              Guardar mesmo assim
            </button>
          </div>
        </div>
      ) : null}

      <div className={`flex items-center gap-3 border-t border-borda pt-5 ${parecidas?.length ? "hidden" : ""}`}>
        <button disabled={salvando} className="rounded-full argila-botao bg-capa px-6 py-3 font-semibold text-papel hover:bg-capa-escura disabled:opacity-60">
          {salvando ? "Salvando…" : receita ? "Salvar alterações" : "Guardar no livro"}
        </button>
        <button type="button" onClick={aoCancelar ?? (() => history.back())} className="rounded-full px-4 py-3 text-tinta-suave hover:bg-papel-escuro">
          Cancelar
        </button>
      </div>
    </form>
  );
}
