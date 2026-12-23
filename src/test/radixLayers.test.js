// @vitest-environment node
import { readFileSync } from 'node:fs'

// Menus and drawers each block taps on the page behind them, then restore what
// they found. Two copies of this package don't know about each other: opening a
// phone drawer from a menu left the page blocked after both had closed. The
// override in package.json keeps it to one.
it('installs a single copy of the Radix layer package', () => {
  const { packages } = JSON.parse(readFileSync('package-lock.json', 'utf8'))
  const copies = Object.keys(packages).filter((path) => path.endsWith('/@radix-ui/react-dismissable-layer'))
  expect(copies).toHaveLength(1)
})
