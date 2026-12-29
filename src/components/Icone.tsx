import Image from "next/image";

// Os ícones de massinha que o Lucas mandou (public/icones/<nome>.webp, fundo transparente).
export type NomeIcone = "salgado" | "doce" | "bebidas" | "compras" | "ideia" | "nova";

export function Icone({ nome, tamanho, className = "" }: { nome: NomeIcone; tamanho: number; className?: string }) {
  return (
    <Image
      src={`/icones/${nome}.webp`}
      alt=""
      width={tamanho}
      height={tamanho}
      className={`shrink-0 drop-shadow-[0_6px_6px_rgb(43_45_62/0.25)] ${className}`}
      style={{ width: tamanho, height: tamanho }}
    />
  );
}
