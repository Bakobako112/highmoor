// node tools/shrink.mjs in.glb out.glb   smaller geometry and textures, same look
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, prune, quantize, textureCompress, weld } from "@gltf-transform/functions";
import sharp from "sharp";
import { statSync } from "node:fs";

const [input, output] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);
await doc.transform(dedup(), weld(), prune(), textureCompress({ encoder: sharp, targetFormat: "webp", quality: 84 }), quantize());
await io.write(output, doc);
console.log(output, (statSync(input).size / 1e6).toFixed(1), "->", (statSync(output).size / 1e6).toFixed(1), "MB");
