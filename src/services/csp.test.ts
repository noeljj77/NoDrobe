import { expect, it } from 'vitest'
import page from '../../index.html?raw'
import vercel from '../../vercel.json?raw'

it('the security policy allows the theme script in index.html (update its hash in vercel.json when it changes)', async () => {
  const scripts = [...page.replace(/\r\n/g, '\n').matchAll(/<script>([\s\S]*?)<\/script>/g)]
  expect(scripts).toHaveLength(1)
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(scripts[0]![1]))
  expect(vercel).toContain(`'sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}'`)
})
