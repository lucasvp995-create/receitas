// Desenha a festa do marco numa imagem 1080×1350 (bom para WhatsApp e Instagram),
// para a família salvar ou mandar no grupo. Tudo no navegador, sem servidor.
import type { Marco } from "@/lib/dados";

const L = 1080;
const A = 1350;
const CAPA = "#3b3e54";
const PAPEL = "#fffdf8";
const SALGADO = "#cc6455";
const MADEIRA = "#a8703c";

function carregar(src: string) {
  return new Promise<HTMLImageElement | null>((ok) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => ok(img);
    img.onerror = () => ok(null);
    img.src = src;
  });
}

function srcDoAvatar(avatar: string | null) {
  if (!avatar) return null;
  if (avatar.startsWith("familia:")) return `/avatares/${avatar.slice(8)}.webp`;
  if (avatar.startsWith("ilustracao:")) return null;
  return avatar;
}

function centro(ctx: CanvasRenderingContext2D, texto: string, y: number, fonte: string, cor: string) {
  ctx.font = fonte;
  ctx.fillStyle = cor;
  ctx.textAlign = "center";
  ctx.fillText(texto, L / 2, y);
}

function retanguloRedondo(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export async function imagemDoMarco(dados: Marco, fontes: { titulo: string; texto: string }): Promise<Blob | null> {
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  canvas.width = L;
  canvas.height = A;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const panela = await carregar("/abertura.webp");
  // O fundo pega a cor da própria imagem da panela, para não aparecer emenda.
  let fundo = "#cf9c4c";
  if (panela) {
    const amostra = document.createElement("canvas").getContext("2d");
    if (amostra) {
      amostra.drawImage(panela, 0, 0, 4, 4, 0, 0, 1, 1);
      const [r, g, b] = amostra.getImageData(0, 0, 1, 1).data;
      fundo = `rgb(${r} ${g} ${b})`;
    }
  }
  ctx.fillStyle = fundo;
  ctx.fillRect(0, 0, L, A);

  const T = (peso: number, px: number) => `${peso} ${px}px ${fontes.titulo}`;
  const B = (peso: number, px: number) => `${peso} ${px}px ${fontes.texto}`;

  ctx.save();
  ctx.letterSpacing = "8px";
  centro(ctx, "RECEITAS DA FAMÍLIA", 92, B(700, 26), "rgb(59 62 84 / 0.7)");
  ctx.restore();
  ctx.shadowColor = "rgb(0 0 0 / 0.15)";
  ctx.shadowOffsetY = 5;
  centro(ctx, "Parabéns, família!", 192, T(900, 104), CAPA);
  ctx.shadowColor = "transparent";
  centro(ctx, "o livro chegou a", 262, `italic 400 40px ${fontes.titulo}`, "rgb(59 62 84 / 0.8)");

  // Panela com o número na barriga
  const tam = 640;
  const py = 270;
  if (panela) {
    // Bordas esfumadas, para a foto se misturar com o fundo.
    const pedaco = document.createElement("canvas");
    pedaco.width = pedaco.height = tam;
    const pc = pedaco.getContext("2d");
    if (pc) {
      pc.drawImage(panela, 0, 0, tam, tam);
      pc.globalCompositeOperation = "destination-in";
      const mascara = pc.createRadialGradient(tam / 2, tam / 2, tam * 0.35, tam / 2, tam / 2, tam / 2);
      mascara.addColorStop(0, "black");
      mascara.addColorStop(1, "transparent");
      pc.fillStyle = mascara;
      pc.fillRect(0, 0, tam, tam);
      ctx.drawImage(pedaco, (L - tam) / 2, py);
    }
  }
  centro(ctx, String(dados.marco), py + tam * 0.57 + 125, T(900, 150), CAPA);
  ctx.save();
  ctx.letterSpacing = "10px";
  centro(ctx, "RECEITAS", py + tam * 0.57 + 172, B(700, 30), "rgb(59 62 84 / 0.75)");
  ctx.restore();

  // Carimbo
  ctx.save();
  ctx.translate(L / 2 + 245, py + 300);
  ctx.rotate(-0.24);
  ctx.strokeStyle = SALGADO;
  ctx.lineWidth = 7;
  ctx.fillStyle = "rgb(255 253 248 / 0.75)";
  retanguloRedondo(ctx, -130, -42, 260, 84, 6);
  ctx.fill();
  ctx.stroke();
  ctx.letterSpacing = "3px";
  ctx.font = B(800, 44);
  ctx.fillStyle = SALGADO;
  ctx.textAlign = "center";
  ctx.fillText("AMASSAVA!", 0, 16);
  ctx.restore();

  // Tábua com a família
  const familia = [...dados.familia].sort((a, b) => b.receitas - a.receitas).slice(0, 6);
  const ty = 960;
  const tabua = ctx.createLinearGradient(0, ty, 0, ty + 230);
  tabua.addColorStop(0, "#c08a50");
  tabua.addColorStop(1, MADEIRA);
  ctx.fillStyle = tabua;
  ctx.shadowColor = "rgb(60 35 10 / 0.35)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  retanguloRedondo(ctx, 70, ty + 40, L - 140, 210, 50);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = "rgb(90 55 20 / 0.18)";
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(130, ty + 90 + i * 40);
    ctx.bezierCurveTo(400, ty + 70 + i * 40, 700, ty + 110 + i * 40, L - 130, ty + 85 + i * 40);
    ctx.stroke();
  }

  const fotos = await Promise.all(familia.map((p) => (srcDoAvatar(p.avatar_url) ? carregar(srcDoAvatar(p.avatar_url)!) : null)));
  const passo = Math.min(220, (L - 200) / familia.length);
  familia.forEach((p, i) => {
    const cx = L / 2 + (i - (familia.length - 1) / 2) * passo;
    const cy = ty + 40;
    const r = 66;
    ctx.fillStyle = PAPEL;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    const foto = fotos[i];
    if (foto) {
      try {
        ctx.drawImage(foto, cx - r, cy - r, r * 2, r * 2);
      } catch {
        // foto sem permissão de cópia: fica a inicial
      }
    } else {
      ctx.fillStyle = "#d7a852";
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      ctx.font = T(900, 64);
      ctx.fillStyle = CAPA;
      ctx.textAlign = "center";
      ctx.fillText(p.nome.charAt(0).toUpperCase(), cx, cy + 22);
    }
    ctx.restore();
    ctx.font = B(700, 34);
    ctx.fillStyle = PAPEL;
    ctx.textAlign = "center";
    ctx.fillText(p.nome.split(" ")[0], cx, cy + r + 52);
    const etiqueta = `${p.receitas} ${p.receitas === 1 ? "receita" : "receitas"}`.toUpperCase();
    ctx.font = B(700, 22);
    const w = ctx.measureText(etiqueta).width + 30;
    ctx.fillStyle = PAPEL;
    retanguloRedondo(ctx, cx - w / 2, cy + r + 70, w, 38, 19);
    ctx.fill();
    ctx.fillStyle = CAPA;
    ctx.fillText(etiqueta, cx, cy + r + 97);
  });

  // Rodapé: a receita do marco
  if (dados.daVez) {
    const quem = dados.daVez.autor ? `, de ${dados.daVez.autor.nome.split(" ")[0]}` : "";
    let titulo = dados.daVez.titulo;
    ctx.font = T(700, 40);
    while (ctx.measureText(`Receita nº ${dados.marco}: ${titulo}${quem}`).width > L - 120 && titulo.length > 8) {
      titulo = `${titulo.slice(0, -2).trimEnd()}…`;
    }
    centro(ctx, `Receita nº ${dados.marco}: ${titulo}${quem}`, 1262, T(700, 40), CAPA);
  }
  const hoje = new Date().toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
  centro(ctx, `amassava.com.br · ${hoje}`, 1315, B(500, 28), "rgb(59 62 84 / 0.65)");

  return new Promise((ok) => canvas.toBlob(ok, "image/png"));
}

// Abre o menu de compartilhar do celular (WhatsApp, Fotos...); no computador, baixa o arquivo.
export async function salvarOuCompartilhar(imagem: Blob, nome: string) {
  const arquivo = new File([imagem], nome, { type: "image/png" });
  if (navigator.canShare?.({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo] });
      return "compartilhada";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelada";
    }
  }
  const url = URL.createObjectURL(imagem);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "baixada";
}
