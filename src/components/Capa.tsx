import Image from "next/image";
import capa from "../../public/capa-argila.webp";

// A capa do livro, toda de massinha: a panela de "AMASSAVA!" soltando o vapor que leva o
// título. É uma imagem só (65 KB); o que vier em `children` fica numa plaquinha sobre a mesa.
export function Capa({ children, compacta = false }: { children?: React.ReactNode; compacta?: boolean }) {
  return (
    <div className="argila-cor relative overflow-hidden rounded-[2rem] bg-dourado">
      <Image
        src={capa}
        alt="Livro de Receitas da Família. Amassava! Salgados, doces e bebidas."
        priority
        sizes={compacta ? "(min-width: 640px) 400px, 100vw" : "(min-width: 640px) 384px, 100vw"}
        placeholder="blur"
        className={`mx-auto block h-auto w-full ${
          compacta ? "sm:max-w-[400px]" : ""
        } sm:[mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]`}
      />
      {children && (
        <div className="absolute inset-x-0 bottom-[3.5%] flex justify-center px-4 text-center">{children}</div>
      )}
    </div>
  );
}

// A plaquinha creme sobre a mesa da capa (por exemplo, "7 receitas").
export function Plaquinha({ children }: { children: React.ReactNode }) {
  return <p className="argila caixa rounded-full px-5 py-2 text-xs tracking-[0.2em] text-tinta">{children}</p>;
}
