import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, padding: 0.22, resizeOptions: { background: '#F6F4F0' } },
    apple: { ...minimal2023Preset.apple, padding: 0.22, resizeOptions: { background: '#F6F4F0' } },
  },
  images: ['public/favicon.svg'],
})
