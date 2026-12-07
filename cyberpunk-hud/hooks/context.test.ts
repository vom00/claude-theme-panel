import { expect, test } from 'claude-code/testing'

import { CONTEXT_CAP, contextOf, EMPTY } from './core'

test('context is measured out of 400K, not the full 1M window', () => {
  const c = contextOf({ tokens: 124_000, window: 1_000_000, percent: 12.4 }, EMPTY)
  expect(c.ctxWindow).toBe(CONTEXT_CAP)
  expect(Math.round(c.ctxPct ?? 0)).toBe(31)
  expect(c.ctxTokens).toBe(124_000)
})

test('a window smaller than 400K is kept as it is, and the bar stops at 100%', () => {
  expect(contextOf({ tokens: 100_000, window: 200_000 }, EMPTY).ctxPct).toBe(50)
  expect(contextOf({ tokens: 500_000, window: 1_000_000 }, EMPTY).ctxPct).toBe(100)
})
