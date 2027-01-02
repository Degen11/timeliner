// The installed-app layer: launch actions, install, saving files and updates
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const saveAs = vi.fn()
vi.mock('file-saver', () => ({ saveAs }))
const showToast = vi.fn()
vi.mock('@/store/useTimelineStore', () => ({ default: { getState: () => ({ showToast }) } }))

const setNavigator = (props) => {
  for (const [key, value] of Object.entries(props)) Object.defineProperty(navigator, key, { value, configurable: true })
}
const setMedia = (...on) => {
  window.matchMedia = (query) => ({ matches: on.some((q) => query.includes(q)), addEventListener() {}, removeEventListener() {} })
}
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'
const originalMatchMedia = window.matchMedia

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
})
afterEach(() => {
  window.matchMedia = originalMatchMedia
  for (const key of ['userAgent', 'canShare', 'share', 'serviceWorker', 'standalone']) delete navigator[key]
  window.history.replaceState(null, '', '/')
})

describe('readLaunchAction', () => {
  const read = async (url) => {
    window.history.replaceState({ idx: 3 }, '', url)
    return (await import('@/lib/launch')).LAUNCH_ACTION
  }

  it('reads the action and takes only that out of the address', async () => {
    expect(await read('/?action=add&q=paris')).toBe('add')
    expect(window.location.search).toBe('?q=paris')
    expect(window.history.state).toEqual({ idx: 3 })
  })

  it('ignores unknown actions and other pages', async () => {
    expect(await read('/?action=delete')).toBeNull()
    vi.resetModules()
    expect(await read('/s?action=add')).toBeNull()
    expect(window.location.search).toBe('?action=add')
  })
})

describe('saveFile', () => {
  const blob = new Blob(['{}'], { type: 'application/json' })
  const save = async () => (await import('@/utils/saveFile')).saveFile(blob, 'a.json')

  it('downloads on everything but iOS, even when sharing is possible', async () => {
    const share = vi.fn()
    setNavigator({ canShare: () => true, share })
    expect(await save()).toBe('saved')
    expect(share).not.toHaveBeenCalled()
    expect(saveAs).toHaveBeenCalledWith(blob, 'a.json')
  })

  it('opens the share sheet on an iPhone', async () => {
    const share = vi.fn().mockResolvedValue()
    setNavigator({ userAgent: IPHONE, canShare: () => true, share })
    expect(await save()).toBe('shared')
    expect(share.mock.calls[0][0].files[0].name).toBe('a.json')
    expect(saveAs).not.toHaveBeenCalled()
  })

  it('does nothing more when the sheet is closed, and downloads when it can’t open', async () => {
    const share = vi.fn().mockRejectedValueOnce(new DOMException('', 'AbortError')).mockRejectedValueOnce(new DOMException('', 'NotAllowedError'))
    setNavigator({ userAgent: IPHONE, canShare: () => true, share })
    expect(await save()).toBe('cancelled')
    expect(saveAs).not.toHaveBeenCalled()
    expect(await save()).toBe('saved')
    expect(saveAs).toHaveBeenCalledOnce()
  })
})

describe('install', () => {
  const offer = async () => {
    const install = await import('@/lib/install')
    install.watchInstall()
    const event = new Event('beforeinstallprompt', { cancelable: true })
    event.prompt = vi.fn().mockResolvedValue()
    window.dispatchEvent(event)
    return { install, event }
  }

  it('leaves the desktop browser’s own install button alone', async () => {
    setMedia()
    const { install, event } = await offer()
    expect(event.defaultPrevented).toBe(false)
    expect(install.canOfferInstall()).toBe(false)
  })

  it('opens the dialog once on a phone, then falls back to instructions', async () => {
    setMedia('pointer: coarse')
    const { install, event } = await offer()
    expect(install.canOfferInstall()).toBe(true)
    expect(await install.promptInstall()).toBe(true)
    expect(event.prompt).toHaveBeenCalledOnce()
    expect(await install.promptInstall()).toBe(false)
  })

  it('isn’t offered inside the installed app', async () => {
    setMedia('pointer: coarse', 'display-mode: standalone')
    expect((await import('@/lib/install')).canOfferInstall()).toBe(false)
  })
})

describe('service worker updates', () => {
  const start = async (controller) => {
    const waiting = { postMessage: vi.fn() }
    const registration = { waiting, addEventListener: vi.fn(), update: vi.fn() }
    setNavigator({ serviceWorker: { controller, register: vi.fn().mockResolvedValue(registration), addEventListener: vi.fn() } })
    await (await import('@/lib/serviceWorker')).startServiceWorker()
    return waiting
  }

  it('takes over silently on desktop', async () => {
    setMedia()
    const waiting = await start({})
    expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
    expect(showToast).not.toHaveBeenCalled()
  })

  it('waits for a tap on a phone', async () => {
    setMedia('pointer: coarse')
    const waiting = await start({})
    expect(waiting.postMessage).not.toHaveBeenCalled()
    showToast.mock.calls[0][1].onAction()
    expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
  })

  it('says nothing on the first install', async () => {
    setMedia('pointer: coarse')
    await start(null)
    expect(showToast).not.toHaveBeenCalled()
  })
})

describe('manifest', () => {
  const root = process.cwd()
  const config = readFileSync(path.join(root, 'vite.config.js'), 'utf8')
  const size = (file) => {
    const png = readFileSync(path.join(root, 'public', file))
    return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`
  }

  it('lists images at their real size', () => {
    for (const [, src, sizes] of config.matchAll(/src: '(\/[^']+\.png)', sizes: '(\d+x\d+)'/g)) expect(size(src)).toBe(sizes)
    for (const [, src] of config.matchAll(/src: '(\/screenshots\/[^']+)'/g)) expect(size(src)).toBe('780x1688')
  })

  it('shares one cache name with the service worker', () => {
    const name = (file) => readFileSync(path.join(root, file), 'utf8').match(/SHARED_CACHE = '([^']+)'/)[1]
    expect(name('public/sw-extras.js')).toBe(name('src/lib/launch.js'))
  })
})
