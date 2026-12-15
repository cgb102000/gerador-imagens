import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Caminhos relativos: funciona em usuario.github.io/qualquer-nome-de-repositorio/
export default defineConfig({ base: './', plugins: [react()] });
