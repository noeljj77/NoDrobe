import { describe, expect, it } from 'vitest'
import { isIOS, isIOSNonSafari } from './platform'

const SAFARI_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const CHROME_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1'
const IPAD_DESKTOP_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'
const WINDOWS_CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'

describe('platform detection', () => {
  it('detects iPhone and iPadOS', () => {
    expect(isIOS(SAFARI_IPHONE, 5)).toBe(true)
    expect(isIOS(IPAD_DESKTOP_UA, 5)).toBe(true)
    expect(isIOS(IPAD_DESKTOP_UA, 0)).toBe(false)
    expect(isIOS(WINDOWS_CHROME, 0)).toBe(false)
  })
  it('flags third-party iOS browsers', () => {
    expect(isIOSNonSafari(CHROME_IPHONE)).toBe(true)
    expect(isIOSNonSafari(SAFARI_IPHONE)).toBe(false)
  })
})
