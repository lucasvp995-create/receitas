import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Receitas da Família",
    short_name: "Receitas",
    description: "O livro de receitas da nossa família.",
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    // Mostarda da panela de massinha: é a cor da tela de abertura no Android
    background_color: "#cf9c4c",
    theme_color: "#d7a852",
    icons: [
      { src: "/icone-panela-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icone-panela-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icone-panela-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icone-panela-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
