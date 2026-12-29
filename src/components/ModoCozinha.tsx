"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { eSubtitulo } from "@/lib/livro";
import { escalarLinha, formatarQuantidade } from "@/lib/porcoes";

const COR = { salgado: "text-salgado", doce: "text-doce", bebidas: "text-bebidas" };
const FUNDO = { salgado: "bg-salgado", doce: "bg-doce", bebidas: "bg-bebidas" };
const MULTIPLOS = [0.5, 1, 1.5, 2, 3, 4];

type Secao = keyof typeof COR;
type Timer = { id: string; rotulo: string; passo: number; fim: number; total: number; pausado?: number };

// "10 minutos", "10 a 12 min", "1 hora", "30 segundos" → segundos. Num intervalo, vale o menor.
const DURACAO = /(\d+(?:[.,]\d+)?)(?:\s*(?:a|-|–|ou)\s*\d+(?:[.,]\d+)?)?\s*(horas?|h\b|minutos?|min\b|segundos?|seg\b|s\b)/gi;

export function duracoesDoPasso(passo: string) {
  const achadas: { segundos: number; rotulo: string }[] = [];
  for (const trecho of passo.matchAll(DURACAO)) {
    const numero = Number(trecho[1].replace(",", "."));
    const unidade = trecho[2].toLowerCase();
    const segundos = unidade.startsWith("h") ? numero * 3600 : unidade.startsWith("m") ? numero * 60 : numero;
    if (segundos < 5 || segundos > 24 * 3600) continue;
    const rotulo = trecho[0].replace(/\s+/g, " ").trim();
    if (!achadas.some((d) => d.segundos === segundos)) achadas.push({ segundos, rotulo });
  }
  return achadas.slice(0, 3);
}

function relogio(segundos: number) {
  const s = Math.max(0, Math.ceil(segundos));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const resto = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${resto}` : `${m}:${resto}`;
}

// Lido só em toques e timers, nunca durante a renderização.
const marcaTempo = () => Date.now();

// Mantém a tela do celular acesa enquanto o modo cozinha está aberto.
function useTelaAcesa(ligado: boolean) {
  const [suportado, setSuportado] = useState<boolean | null>(null);
  useEffect(() => {
    if (!ligado) return;
    let trava: WakeLockSentinel | null = null;
    let ativo = true;
    const pedir = async () => {
      try {
        if (!("wakeLock" in navigator)) throw new Error("sem wake lock");
        trava = await navigator.wakeLock.request("screen");
        if (!ativo) trava.release();
        setSuportado(true);
      } catch {
        setSuportado(false);
      }
    };
    const aoVoltar = () => {
      if (document.visibilityState === "visible") pedir();
    };
    pedir();
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      ativo = false;
      document.removeEventListener("visibilitychange", aoVoltar);
      trava?.release().catch(() => {});
    };
  }, [ligado]);
  return suportado;
}

// Três bipes curtos, repetidos até alguém desligar o alarme.
function tocarAlarme(contexto: AudioContext) {
  const agora = contexto.currentTime;
  for (let i = 0; i < 3; i++) {
    const oscilador = contexto.createOscillator();
    const volume = contexto.createGain();
    oscilador.frequency.value = 880;
    volume.gain.setValueAtTime(0.0001, agora + i * 0.3);
    volume.gain.exponentialRampToValueAtTime(0.4, agora + i * 0.3 + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, agora + i * 0.3 + 0.2);
    oscilador.connect(volume).connect(contexto.destination);
    oscilador.start(agora + i * 0.3);
    oscilador.stop(agora + i * 0.3 + 0.22);
  }
  navigator.vibrate?.([200, 100, 200, 100, 200]);
}

export function ModoCozinha({
  titulo,
  secao,
  ingredientes,
  passos,
  porcoes,
  dicas,
}: {
  titulo: string;
  secao: Secao;
  ingredientes: string[];
  passos: string[];
  porcoes: number | null;
  dicas: string | null;
}) {
  const [aberto, setAberto] = useState(false);
  // 0 = separar os ingredientes, 1…n = passos, n + 1 = pronto.
  const [tela, setTela] = useState(0);
  const [separados, setSeparados] = useState<Set<number>>(new Set());
  const [pessoas, setPessoas] = useState(porcoes ?? 1);
  const [multiplo, setMultiplo] = useState(1);
  const [timers, setTimers] = useState<Timer[]>([]);
  const [agora, setAgora] = useState(() => Date.now());
  const audio = useRef<AudioContext | null>(null);
  const toque = useRef<{ x: number; y: number } | null>(null);
  const telaAcesa = useTelaAcesa(aberto);

  const total = passos.length + 1;
  const fator = porcoes ? pessoas / porcoes : MULTIPLOS[multiplo];
  const corTexto = COR[secao];

  const ir = useCallback((delta: number) => setTela((atual) => Math.min(total, Math.max(0, atual + delta))), [total]);

  // Trava a rolagem da página por trás e liga as setas do teclado.
  useEffect(() => {
    if (!aberto) return;
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const teclas = (evento: KeyboardEvent) => {
      if (evento.key === "ArrowRight" || evento.key === " ") { evento.preventDefault(); ir(1); }
      if (evento.key === "ArrowLeft") ir(-1);
      if (evento.key === "Escape") setAberto(false);
    };
    window.addEventListener("keydown", teclas);
    return () => {
      document.body.style.overflow = antes;
      window.removeEventListener("keydown", teclas);
    };
  }, [aberto, ir]);

  // Os timers continuam correndo mesmo com o modo cozinha fechado.
  const correndo = timers.some((t) => !t.pausado);
  useEffect(() => {
    if (!correndo) return;
    const intervalo = setInterval(() => setAgora(Date.now()), 250);
    return () => clearInterval(intervalo);
  }, [correndo]);

  const tocando = timers.filter((t) => !t.pausado && t.fim <= agora);
  useEffect(() => {
    if (!tocando.length || !audio.current) return;
    tocarAlarme(audio.current);
    const repetir = setInterval(() => audio.current && tocarAlarme(audio.current), 2500);
    return () => clearInterval(repetir);
  }, [tocando.length]);

  function iniciarTimer(passo: number, segundos: number, rotulo: string) {
    // O áudio só pode nascer de um toque do usuário (regra do iPhone).
    audio.current ??= new AudioContext();
    audio.current.resume().catch(() => {});
    const inicio = marcaTempo();
    setAgora(inicio);
    setTimers((atual) => [
      ...atual,
      { id: `${passo}-${segundos}-${inicio}`, rotulo, passo, fim: inicio + segundos * 1000, total: segundos },
    ]);
  }

  function pausar(id: string) {
    const instante = marcaTempo();
    setTimers((atual) =>
      atual.map((t) =>
        t.id !== id ? t : t.pausado ? { ...t, fim: instante + t.pausado, pausado: undefined } : { ...t, pausado: Math.max(0, t.fim - instante) },
      ),
    );
  }

  const tirar = (id: string) => setTimers((atual) => atual.filter((t) => t.id !== id));

  function alternarSeparado(indice: number) {
    setSeparados((atual) => {
      const novo = new Set(atual);
      if (novo.has(indice)) novo.delete(indice);
      else novo.add(indice);
      return novo;
    });
  }

  function aoSoltar(evento: React.TouchEvent) {
    const inicio = toque.current;
    toque.current = null;
    if (!inicio) return;
    const dx = evento.changedTouches[0].clientX - inicio.x;
    const dy = evento.changedTouches[0].clientY - inicio.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) ir(dx < 0 ? 1 : -1);
  }

  const itens = ingredientes.filter((linha) => !eSubtitulo(linha)).length;
  const rotuloPorcoes = porcoes
    ? `${pessoas} ${pessoas === 1 ? "porção" : "porções"}`
    : fator === 1 ? "Receita inteira" : fator === 0.5 ? "Meia receita" : `${formatarQuantidade(fator)}× a receita`;
  const botaoRedondo = "grid size-9 place-items-center rounded-full text-xl leading-none hover:bg-papel-escuro disabled:opacity-30";

  const botaoAbrir = (
    <button
      type="button"
      onClick={() => setAberto(true)}
      className={`caixa argila-botao flex items-center gap-2 rounded-full px-5 py-2.5 text-xs text-papel hover:brightness-110 ${FUNDO[secao]}`}
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path d="M4 11h16v2a7 7 0 0 1-7 7h-2a7 7 0 0 1-7-7z M2 11h2 M20 11h2" strokeLinejoin="round" strokeLinecap="round" />
        <path d="M9 7c0-1.5 1-1.5 1-3 M13 7c0-1.5 1-1.5 1-3" strokeLinecap="round" />
      </svg>
      {tela > 0 && tela <= passos.length ? `Voltar ao passo ${tela}` : "Modo cozinha"}
    </button>
  );

  const barraTimers = timers.length > 0 && (
    <div className="flex flex-wrap justify-center gap-2" aria-live="polite">
      {timers.map((t) => {
        const restante = t.pausado ?? t.fim - agora;
        const acabou = !t.pausado && restante <= 0;
        return (
          <div
            key={t.id}
            className={`flex items-center gap-1 rounded-full border py-1 pr-1 pl-3 text-sm ${
              acabou ? `animate-pulse border-transparent text-papel ${FUNDO[secao]}` : "border-borda bg-papel-claro"
            }`}
          >
            <button type="button" onClick={() => { setTela(t.passo); setAberto(true); }} className="flex items-baseline gap-2">
              <span className="caixa text-[0.65rem] opacity-70">Passo {t.passo}</span>
              <span className="font-semibold tabular-nums">{acabou ? "Pronto!" : relogio(restante / 1000)}</span>
            </button>
            {!acabou && (
              <button type="button" onClick={() => pausar(t.id)} className="caixa rounded-full px-2 py-1 text-[0.65rem] hover:bg-papel-escuro">
                {t.pausado ? "Seguir" : "Pausar"}
              </button>
            )}
            <button type="button" onClick={() => tirar(t.id)} aria-label={acabou ? "Desligar alarme" : "Cancelar timer"} className="grid size-7 place-items-center rounded-full text-base hover:bg-black/10">
              ×
            </button>
          </div>
        );
      })}
    </div>
  );

  if (!passos.length) return null;

  if (!aberto) {
    return (
      <div className="flex flex-col items-center gap-3 print:hidden">
        {botaoAbrir}
        {barraTimers}
      </div>
    );
  }

  const passoAtual = tela >= 1 && tela <= passos.length ? passos[tela - 1] : null;
  const duracoes = passoAtual ? duracoesDoPasso(passoAtual) : [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Modo cozinha: ${titulo}`}
      className="fixed inset-0 z-50 flex flex-col bg-papel print:hidden"
      onTouchStart={(e) => { toque.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
      onTouchEnd={aoSoltar}
    >
      {/* Topo: título, progresso e fechar */}
      <header className="shrink-0 border-b border-borda px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className={`caixa truncate text-xs ${corTexto}`}>{titulo}</p>
            <p className="mt-0.5 text-xs text-tinta-suave">
              {telaAcesa === true && "Tela sempre acesa"}
              {telaAcesa === false && "Este aparelho pode apagar a tela sozinho"}
            </p>
          </div>
          <button type="button" onClick={() => setAberto(false)} className="caixa rounded-full border border-borda px-4 py-2 text-xs hover:bg-papel-escuro">
            Sair
          </button>
        </div>
        <div className="mx-auto mt-3 flex max-w-2xl gap-1" aria-hidden>
          {Array.from({ length: total + 1 }, (_, i) => (
            <button
              key={i}
              type="button"
              tabIndex={-1}
              onClick={() => setTela(i)}
              className={`h-1.5 flex-1 rounded-full transition ${i <= tela ? FUNDO[secao] : "bg-borda"}`}
            />
          ))}
        </div>
      </header>

      {/* Conteúdo da tela atual */}
      <main className="flex-1 overflow-y-auto px-5 py-6">
        <div className="mx-auto flex min-h-full max-w-2xl flex-col">
          {tela === 0 && (
            <>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className={`caixa text-sm ${corTexto}`}>Antes de começar</h2>
                  <p className="mt-1 font-serif text-2xl">Separe os ingredientes</p>
                </div>
                <div className="flex items-center gap-1 rounded-full bg-papel-escuro/70 p-1 shadow-[inset_0_2px_4px_rgb(59_62_84/0.15)]" role="group" aria-label="Ajustar porções">
                  <button type="button" className={botaoRedondo} aria-label="Menos" disabled={porcoes ? pessoas <= 1 : multiplo <= 0} onClick={() => (porcoes ? setPessoas((p) => p - 1) : setMultiplo((m) => m - 1))}>−</button>
                  <span className="caixa min-w-28 text-center text-xs" aria-live="polite">{rotuloPorcoes}</span>
                  <button type="button" className={botaoRedondo} aria-label="Mais" disabled={porcoes ? pessoas >= 99 : multiplo >= MULTIPLOS.length - 1} onClick={() => (porcoes ? setPessoas((p) => p + 1) : setMultiplo((m) => m + 1))}>+</button>
                </div>
              </div>
              <p className="mt-3 text-sm text-tinta-suave">
                {separados.size ? `${separados.size} de ${itens} separados` : "Toque em cada um conforme for separando."}
              </p>
              <ul className="mt-4 divide-y divide-borda">
                {ingredientes.map((linha, indice) =>
                  eSubtitulo(linha) ? (
                    <li key={indice} className={`caixa pt-5 pb-2 text-xs ${corTexto}`}>{linha.replace(/:\s*$/, "")}</li>
                  ) : (
                    <li key={indice}>
                      <button
                        type="button"
                        onClick={() => alternarSeparado(indice)}
                        aria-pressed={separados.has(indice)}
                        className={`flex w-full items-center gap-3 py-3 text-left text-lg leading-snug ${separados.has(indice) ? "text-tinta-suave/60 line-through" : ""}`}
                      >
                        <span aria-hidden className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${separados.has(indice) ? `border-transparent text-papel ${FUNDO[secao]}` : "border-borda"}`}>
                          {separados.has(indice) && (
                            <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m2.5 6.2 2.3 2.3 4.7-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                          )}
                        </span>
                        <span>
                          {escalarLinha(linha, fator).map((pedaco, posicao) =>
                            pedaco.mudou ? <span key={posicao} className={corTexto}>{pedaco.texto}</span> : pedaco.texto,
                          )}
                        </span>
                      </button>
                    </li>
                  ),
                )}
              </ul>
              {fator !== 1 && (
                <p className="mt-4 text-sm text-tinta-suave">Os passos continuam com as medidas originais.</p>
              )}
            </>
          )}

          {passoAtual !== null && (
            <div className="my-auto py-4">
              <p className={`caixa text-sm ${corTexto}`}>
                Passo {tela} de {passos.length}
              </p>
              <p className="mt-4 font-serif text-[1.65rem] leading-snug sm:text-4xl sm:leading-snug">{passoAtual}</p>
              {duracoes.length > 0 && (
                <div className="mt-8 flex flex-wrap gap-3">
                  {duracoes.map((d) => {
                    const jaTem = timers.some((t) => t.passo === tela && t.total === d.segundos);
                    return (
                      <button
                        key={d.segundos}
                        type="button"
                        disabled={jaTem}
                        onClick={() => iniciarTimer(tela, d.segundos, d.rotulo)}
                        className="caixa flex items-center gap-2 rounded-full border-2 border-tinta px-4 py-2.5 text-xs hover:bg-tinta hover:text-papel disabled:border-borda disabled:text-tinta-suave disabled:hover:bg-transparent"
                      >
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                          <circle cx="12" cy="13" r="8" />
                          <path d="M12 9v4l2.5 2.5 M10 2h4" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        {jaTem ? "Timer ligado" : `Timer de ${d.rotulo}`}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tela === total && (
            <div className="my-auto py-6 text-center">
              <p className={`font-display text-5xl font-black ${corTexto}`}>Amassava!</p>
              <p className="mt-3 font-serif text-xl">Bom apetite.</p>
              {dicas && (
                <aside className="mt-8 border-l-4 border-dourado bg-dourado/10 px-4 py-3 text-left">
                  <h2 className="caixa text-xs">Dicas</h2>
                  <p className="mt-1 font-serif leading-relaxed whitespace-pre-line">{dicas}</p>
                </aside>
              )}
              <button
                type="button"
                onClick={() => {
                  setAberto(false);
                  setTela(0);
                  setSeparados(new Set());
                  requestAnimationFrame(() => document.getElementById("na-cozinha")?.scrollIntoView({ behavior: "smooth" }));
                }}
                className={`caixa mt-8 rounded-full px-6 py-3 text-xs text-papel ${FUNDO[secao]}`}
              >
                Postar a foto do seu prato
              </button>
            </div>
          )}
        </div>
      </main>

      {/* Rodapé: timers e botões grandes para avançar com a mão suja */}
      <footer className="shrink-0 border-t border-borda bg-papel-claro px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-2xl">
          {barraTimers && <div className="mb-3">{barraTimers}</div>}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => ir(-1)}
              disabled={tela === 0}
              className="caixa argila argila-botao flex-1 rounded-2xl py-4 text-sm hover:bg-papel-escuro disabled:opacity-30"
            >
              ← Voltar
            </button>
            {tela < total ? (
              <button type="button" onClick={() => ir(1)} className={`caixa flex-[2] rounded-2xl py-4 text-sm text-papel hover:brightness-110 ${FUNDO[secao]}`}>
                {tela === 0 ? "Começar" : tela === passos.length ? "Terminei" : "Próximo passo →"}
              </button>
            ) : (
              <button type="button" onClick={() => { setAberto(false); setTela(0); }} className="caixa argila-botao flex-[2] rounded-2xl bg-capa py-4 text-sm text-papel">
                Fechar
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
