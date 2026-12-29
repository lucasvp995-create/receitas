"use client";

import { useSyncExternalStore } from "react";

// O Chrome do Android avisa (beforeinstallprompt) quando o site pode virar app.
// Guardamos esse aviso para o botão "Instalar o app" abrir a instalação direto.
export type PedidoInstalar = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type Janela = Window & { __pedidoInstalar?: PedidoInstalar | null };

export type Aparelho = "iphone" | "android" | "outro";

export function ouvirPedidoInstalar() {
  const w = window as Janela;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    w.__pedidoInstalar = e as PedidoInstalar;
    window.dispatchEvent(new Event("pedido-instalar"));
  });
  window.addEventListener("appinstalled", () => {
    w.__pedidoInstalar = null;
    localStorage.setItem("app-instalado", "1");
  });
}

export function pedidoInstalar(): PedidoInstalar | null {
  return (window as Janela).__pedidoInstalar ?? null;
}

export function estaInstalado() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function qualAparelho(): Aparelho {
  const ua = navigator.userAgent;
  // iPad novo se apresenta como Mac, mas com tela de toque
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "iphone";
  if (/Android/.test(ua)) return "android";
  return "outro";
}

export async function instalarAgora(): Promise<boolean> {
  const pedido = pedidoInstalar();
  if (!pedido) return false;
  await pedido.prompt();
  const { outcome } = await pedido.userChoice;
  (window as Janela).__pedidoInstalar = null;
  window.dispatchEvent(new Event("pedido-instalar"));
  return outcome === "accepted";
}

const nada = () => () => {};

// Lê algo que só existe no navegador sem setState em efeito (no servidor: valor padrão)
export function useNoNavegador<T>(ler: () => T, noServidor: T): T {
  return useSyncExternalStore(nada, ler, () => noServidor);
}

function ouvirPedido(aviso: () => void) {
  window.addEventListener("pedido-instalar", aviso);
  return () => window.removeEventListener("pedido-instalar", aviso);
}

export function usePodeInstalarDireto() {
  return useSyncExternalStore(ouvirPedido, () => pedidoInstalar() !== null, () => false);
}
