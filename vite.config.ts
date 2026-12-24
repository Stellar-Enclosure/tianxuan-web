import react from '@vitejs/plugin-react'
import { defineStellarViteConfig } from '@stellar-enclosure/stellar-enclosure-web-shared/vite-plugin'
import { defineConfig, mergeConfig } from 'vitest/config'

const baseConfig = defineStellarViteConfig({
  appCode: 'tianxuan',
  port: 18148,
  defaultBasePath: '/',
  reactPlugin: react(),
  setupFiles: './src/test/setup.ts',
})

export default defineConfig((env) =>
  mergeConfig(baseConfig(env), {
    test: {
      testTimeout: 60000,
      hookTimeout: 30000,
      server: {
        deps: {
          inline: ['@stellar-enclosure/stellar-enclosure-web-shared'],
        },
      },
    },
  }),
)
