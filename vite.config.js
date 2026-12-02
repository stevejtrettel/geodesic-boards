//this is all to run the glsl plugin
import glsl from 'vite-plugin-glsl';
import { defineConfig } from 'vite';
import { fileURLToPath, URL } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
    plugins: [glsl()],
    resolve: {
        alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url)),
            // the shared art kit (math-art, cloned beside this repo); see demos/art-*
            'math-art-kit': path.resolve(root, '../math-art/kit'),
            // the kit's studio imports HDRLoader (three >= r180); this repo pins three 0.175,
            // which only ships RGBELoader, so borrow math-art's copy (it imports the deduped three)
            'three/addons/loaders/HDRLoader.js': path.resolve(root, '../math-art/node_modules/three/examples/jsm/loaders/HDRLoader.js'),
        },
        // one three.js for this repo and the kit
        dedupe: ['three'],
    },
    server: { fs: { allow: [root, path.resolve(root, '../math-art')] } },
});
