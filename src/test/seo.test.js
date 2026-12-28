import { describe, it, expect, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { renderHook, cleanup } from '@testing-library/react'
import useDocumentMeta from '@/hooks/useDocumentMeta'
import { SITE_URL } from '@/utils/constants'

const read = (file) => readFileSync(file, 'utf8')
const vercel = JSON.parse(read('vercel.json'))

/** robots.txt as { agent: [rules] }; consecutive User-agent lines share a group. */
function parseRobots(text) {
  const groups = {}
  let agents = []
  let open = false
  for (const line of text.split('\n')) {
    const [, key, value] = /^([\w-]+):\s*(.*)$/.exec(line) || []
    if (key === 'User-agent') {
      agents = open ? [...agents, value] : [value]
      open = true
      groups[value] = []
    } else if (key === 'Allow' || key === 'Disallow') {
      open = false
      for (const agent of agents) groups[agent].push(`${key} ${value}`)
    }
  }
  return groups
}

describe('canonical host', () => {
  // The bare domain redirects to www, so a URL without it points at a redirect
  it.each(['index.html', 'public/robots.txt', 'public/sitemap.xml', 'public/llms.txt', 'scripts/prerender.mjs', 'scripts/crawlCheck.mjs'])(
    '%s only uses SITE_URL',
    (file) => {
      const origins = new Set(read(file).match(/https?:\/\/(?:www\.)?timeliner\.app/g))
      expect([...origins]).toEqual([SITE_URL])
    }
  )
})

describe('robots.txt', () => {
  const groups = parseRobots(read('public/robots.txt'))

  it('lets every crawler read the public pages and none use the API', () => {
    for (const rules of Object.values(groups)) {
      expect(rules).toContain('Allow /')
      expect(rules).toContain('Disallow /api/')
      expect(rules).not.toContain('Disallow /')
    }
  })

  it('keeps shared timelines away from AI training crawlers only', () => {
    for (const agent of ['GPTBot', 'ClaudeBot', 'CCBot', 'Google-Extended']) {
      expect(groups[agent]).toEqual(expect.arrayContaining(['Disallow /share/', 'Disallow /og/', 'Disallow /s?']))
    }
    // Search engines have to fetch a share to see its noindex
    expect(groups['*']).toEqual(['Allow /', 'Disallow /api/'])
  })
})

describe('routing', () => {
  // Vercel applies every matching rule in order, and the last one wins
  it.each([
    ['/assets/index-abc.js', 'public, max-age=31536000, immutable'],
    ['/og-image.png', 'public, max-age=86400'],
    ['/', 'public, max-age=0, must-revalidate'],
    ['/sw.js', 'public, max-age=0, must-revalidate'],
  ])('sends %s with Cache-Control: %s', (path, expected) => {
    const values = vercel.headers
      .filter(({ source }) => new RegExp(`^${source}$`).test(path))
      .flatMap(({ headers }) => headers.filter((h) => h.key === 'Cache-Control').map((h) => h.value))
    expect(values.at(-1)).toBe(expected)
  })

  it('has no catch-all rewrite, so unknown paths get a real 404', () => {
    for (const { source } of vercel.rewrites) expect(new RegExp(`^${source}$`).test('/no-such-page')).toBe(false)
  })

  it("gives the privacy policy's date to the sitemap", () => {
    const updated = /iso: '([\d-]+)'/.exec(read('src/components/shared/PrivacyPolicyPage.jsx'))[1]
    expect(read('public/sitemap.xml')).toContain(`${SITE_URL}/privacy</loc>\n    <lastmod>${updated}<`)
  })
})

describe('useDocumentMeta', () => {
  const canonical = () => document.querySelector('link[rel="canonical"]')?.getAttribute('href')
  afterEach(() => {
    cleanup()
    document.head.innerHTML = ''
  })

  it('drops the canonical on a noindex page with no address of its own, and restores it after', () => {
    document.head.innerHTML = `<link rel="canonical" href="${SITE_URL}/">`
    const { unmount } = renderHook(() => useDocumentMeta({ title: 'Page not found', noindex: true }))
    expect(canonical()).toBeUndefined()
    unmount()
    expect(canonical()).toBe(`${SITE_URL}/`)
  })

  it('adds the canonical when the page arrived without one', () => {
    renderHook(() => useDocumentMeta({ canonical: `${SITE_URL}/privacy` }))
    expect(canonical()).toBe(`${SITE_URL}/privacy`)
  })
})
