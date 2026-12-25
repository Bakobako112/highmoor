import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// one html file with everything in it, easy to host anywhere
export default defineConfig({ base: "./", plugins: [viteSingleFile()], build: { target: "es2022", assetsInlineLimit: 1e8 } });
