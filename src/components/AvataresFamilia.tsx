import Image from "next/image";

// Os avatares da família, guardados no perfil como "familia:<nome>".
// As imagens ficam em public/avatares/<nome>.webp.
export const AVATARES_FAMILIA = {
  lucas: "Lucas",
  mari: "Mari",
  luciane: "Luciane",
  carlos: "Carlos",
} as const;

export type NomeAvatarFamilia = keyof typeof AVATARES_FAMILIA;

export function eAvatarFamilia(valor: string): valor is NomeAvatarFamilia {
  return Object.hasOwn(AVATARES_FAMILIA, valor);
}

export function AvatarFamilia({ nome, tamanho }: { nome: NomeAvatarFamilia; tamanho: number }) {
  return (
    <Image
      src={`/avatares/${nome}.webp`}
      alt=""
      width={tamanho}
      height={tamanho}
      className="shrink-0 rounded-full"
      style={{ width: tamanho, height: tamanho }}
    />
  );
}
