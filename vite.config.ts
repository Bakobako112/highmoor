import { defineConfig, type Plugin } from "vite";

// the picture people see when somebody shares the link. it needs the full address, and Vercel knows that while it builds
const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const sharePicture: Plugin = {
  name: "share-picture",
  transformIndexHtml: () => (site ? [
    { tag: "meta", attrs: { property: "og:url", content: `https://${site}/` }, injectTo: "head" },
    { tag: "meta", attrs: { property: "og:image", content: `https://${site}/share.jpg` }, injectTo: "head" },
  ] : []),
};

export default defineConfig({ base: "./", plugins: [sharePicture], build: { target: "es2022", chunkSizeWarningLimit: 1200 } });
