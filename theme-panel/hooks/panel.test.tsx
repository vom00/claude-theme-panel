import { expect, mock, test } from 'claude-code/testing'
import type { Plugin, TestBody } from 'claude-code/testing'
import type { ThemeSetArgs } from 'claude-code'

import { CATALOG } from './catalog'
import { PAGE_BUDGET, PAGES, pictureSize } from './register'

const PANE = {
  plugin: 'theme-panel',
  component: 'Pane',
  requestId: 'theme-panel',
  props: {
    title: 'Themes',
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

/** Answers what the panel asks of the engine and records each theme it sets. */
function engine(on: Parameters<TestBody>[1], stored: Record<string, unknown> = {}, panes = true) {
  const sets: ThemeSetArgs[] = []
  mock.store(on, stored)
  mock.clock(on, { now: Date.UTC(2026, 10, 19, 12) })
  on('command.register', () => ({ value: { command: 'theme-panel' } }))
  if (panes) on('ui.open', () => ({ value: { isPlaced: true } }))
  if (panes) on('ui.panes', () => ({ value: [] }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('theme.set', (_, e) => {
    sets.push(e)
    return { value: { isDrawn: true, requestId: 'x' } }
  })
  return sets
}

test('a new session starts on Rainy Window', async ($, on) => {
  const sets = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(sets.at(-1)?.backdrop?.scene).toBe('rainy-window')
})

test('a kept theme comes back in a new session', async ($, on) => {
  const sets = engine(on, { current: 'moon-keep' })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(sets.at(-1)?.backdrop?.scene).toBe('moon-keep')
})

test('pressing a card puts that theme on, on every surface', async ($, on) => {
  const sets = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  for (const [surface, slug] of [['desktop', 'cloud-sea'], ['terminal', 'gas-station']] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    await ui.press({ key: `pick-${slug}` })
    expect(sets.at(-1)?.backdrop?.scene).toBe(slug)
    await ui.unmount()
  }
})

test('the desktop panel counts sixteen themes and pages through them', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /16 themes/ }))?.text).toBe('16 themes')
  expect((await ui.find({ type: 'Text', text: /Deep Reef/ }))?.text).toBe('Deep Reef')
  // Four cards to a page, so the ninth is two pages down.
  expect(await ui.find({ type: 'Text', text: /Side Street/ })).toBeUndefined()
  await ui.press({ key: 'down' })
  // Page two holds the next four.
  expect((await ui.find({ type: 'Text', text: /Moon Keep/ }))?.text).toBe('Moon Keep')
  await ui.press({ key: 'down' })
  expect((await ui.find({ type: 'Text', text: /Side Street/ }))?.text).toBe('Side Street')
  await ui.press({ key: 'up' })
  expect(await ui.find({ type: 'Text', text: /Side Street/ })).toBeUndefined()
  await ui.unmount()
})

test('/theme-panel <name> switches by name', async ($, on) => {
  const sets = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  // The engine stamps origin and presentation on a typed command; the test leaves them out.
  const r = await $.command.run({ command: 'theme-panel', args: 'lavender slope' } as Parameters<typeof $.command.run>[0])
  expect(sets.at(-1)?.backdrop?.scene).toBe('lavender-slope')
  expect(JSON.stringify(r)).toContain('Lavender Slope is on')
})

const blurOf = (look: ThemeSetArgs | undefined) => {
  const glass = look?.backdrop?.glass
  return glass === false || glass === undefined ? undefined : glass.blur
}

test('the blur switch in the panel takes the blur off and puts it back', async ($, on) => {
  const sets = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(blurOf(sets.at(-1))).toBeGreaterThan(0)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'toggle-blur' })
  expect(blurOf(sets.at(-1))).toBe(0)
  expect((await ui.find({ key: 'toggle-blur' }))?.props.label).toBe('○ Blur off')
  // A theme picked while it is off stays unblurred.
  await ui.press({ key: 'pick-deep-reef' })
  expect(sets.at(-1)?.backdrop?.scene).toBe('deep-reef')
  expect(blurOf(sets.at(-1))).toBe(0)
  await ui.press({ key: 'toggle-blur' })
  expect(blurOf(sets.at(-1))).toBeGreaterThan(0)
  await ui.unmount()
})

test('blur kept off comes back off in a new session, and /theme-panel blur on turns it on', async ($, on) => {
  const sets = engine(on, { blurOff: true })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(blurOf(sets.at(-1))).toBe(0)
  const r = await $.command.run({ command: 'theme-panel', args: 'blur on' } as Parameters<typeof $.command.run>[0])
  expect(JSON.stringify(r)).toContain('Blur behind messages on')
  expect(blurOf(sets.at(-1))).toBeGreaterThan(0)
})

test("a card's day, sunset and night buttons put that theme on at that time", async ($, on) => {
  const sets = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // Night is marked to start with.
  expect((await ui.find({ key: 'time-cloud-sea-night' }))?.props.variant).toBe('primary')
  await ui.press({ key: 'time-cloud-sea-day' })
  expect(sets.at(-1)?.backdrop?.scene).toBe('cloud-sea')
  expect(sets.at(-1)?.overrideColorScheme).toBe('light')
  expect((await ui.find({ key: 'time-cloud-sea-day' }))?.props.variant).toBe('primary')
  await ui.press({ key: 'time-cloud-sea-sunset' })
  const tint = (l: ThemeSetArgs | undefined) => (l?.backdrop?.glass === false ? undefined : l?.backdrop?.glass?.tint)
  const sunset = tint(sets.at(-1))
  await ui.press({ key: 'time-cloud-sea-night' })
  expect(tint(sets.at(-1))).not.toBe(sunset)
  // Rainy Window: day is the light scheme; sunset its own palette under a dusk glass.
  await ui.press({ key: 'time-rainy-window-day' })
  expect(sets.at(-1)?.overrideColorScheme).toBe('light')
  await ui.press({ key: 'time-rainy-window-sunset' })
  expect(sets.at(-1)?.overrideColorScheme).toBe('dark')
  expect(tint(sets.at(-1))).toBe('#2A1A33')
  // Deep Reef, one look, has no buttons.
  expect(await ui.find({ key: 'times-deep-reef' })).toBeUndefined()
  await ui.unmount()
})

test("Rainy Window's sunset draws its own scene", async ($, on) => {
  const sets = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const backdrop = async () => {
    const ui = await $.ui.mount({ plugin: 'theme-panel', component: 'Backdrop', surface: 'desktop', props: { plugin: 'theme-panel', scene: 'rainy-window', glass: false } } as never)
    const source = String((await ui.find({ type: 'Svg' }))?.props.source)
    await ui.unmount()
    return source
  }
  const night = await backdrop()
  await $.command.run({ command: 'theme-panel', args: 'rainy window sunset' } as Parameters<typeof $.command.run>[0])
  expect(sets.at(-1)?.backdrop?.scene).toBe('rainy-window')
  const sunset = await backdrop()
  expect(sunset).not.toBe(night)
  expect(sunset).toContain('--winBot:#F6A266')
})

test('each theme offers the times its scene has', () => {
  const offered = Object.fromEntries(CATALOG.map(c => [c.slug, (c.slots ?? []).join(' ')]))
  for (const c of CATALOG) {
    if (['deep-reef', 'moon-keep', 'low-orbit'].includes(c.slug)) expect(offered[c.slug]).toBe('')
    else expect(`${c.slug}: ${offered[c.slug]}`).toBe(`${c.slug}: day sunset night`)
  }
})

test('a picked time comes back in a new session, and /theme-panel <name> <time> picks one', async ($, on) => {
  const sets = engine(on, { current: 'harbor', times: { harbor: 'day' } })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(sets.at(-1)?.backdrop?.scene).toBe('harbor')
  expect(sets.at(-1)?.overrideColorScheme).toBe('light')
  const r = await $.command.run({ command: 'theme-panel', args: 'sunfield day' } as Parameters<typeof $.command.run>[0])
  expect(JSON.stringify(r)).toContain('Sunfield is on, at day')
  expect(sets.at(-1)?.overrideColorScheme).toBe('light')
  const r2 = await $.command.run({ command: 'theme-panel', args: 'moon keep day' } as Parameters<typeof $.command.run>[0])
  expect(JSON.stringify(r2)).toContain('one look only')
})

test('on desktop the whole card takes the press, over the picture', async ($, on) => {
  const sets = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const hit = await ui.find({ type: 'Box', key: 'hit-deep-reef' })
  expect(hit?.props.position).toBe('absolute')
  await ui.press({ key: 'pick-deep-reef' })
  expect(sets.at(-1)?.backdrop?.scene).toBe('deep-reef')
  await ui.unmount()
})

test('every page of four stays small enough for the app to draw', () => {
  expect(PAGES.map(p => p.length)).toEqual([4, 4, 4, 4])
  for (const p of PAGES) expect(p.reduce((n, c) => n + pictureSize(c), 0)).toBeLessThanOrEqual(PAGE_BUDGET)
})

test('Sunfield follows the clock: its look and its scene are worked out for the time', async ($, on) => {
  const sets = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const r = await $.command.run({ command: 'theme-panel', args: 'sunfield' } as Parameters<typeof $.command.run>[0])
  expect(JSON.stringify(r)).toContain('Sunfield is on')
  const look = sets.at(-1)
  expect(look?.backdrop?.scene).toBe('sunfield')
  // The mocked clock reads noon UTC: the glass is tinted for that moment of the day.
  const glass = look?.backdrop?.glass
  expect(typeof (glass === false ? undefined : glass?.tint)).toBe('string')
  const ui = await $.ui.mount({ plugin: 'theme-panel', component: 'Backdrop', surface: 'desktop', props: { plugin: 'theme-panel', scene: 'sunfield', glass: look!.backdrop!.glass! } } as never)
  const svg = await ui.find({ type: 'Svg' })
  expect(String(svg?.props.source).length).toBeLessThanOrEqual(131072)
  await ui.unmount()
})

test('the new themes switch by name', async ($, on) => {
  const sets = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  for (const [name, slug] of [['harbor', 'harbor'], ['tide line', 'tide-line'], ['sunbeam wood', 'sunbeam-wood']]) {
    await $.command.run({ command: 'theme-panel', args: name } as Parameters<typeof $.command.run>[0])
    expect(sets.at(-1)?.backdrop?.scene).toBe(slug)
  }
})

test('the footer button opens and closes the panel without a command', async ($, on) => {
  engine(on, {}, false)
  let open = false
  const opened: string[] = []
  on('ui.open', (_, e) => {
    open = true
    opened.push(e.id)
    return { value: { isPlaced: true } }
  })
  on('ui.close', () => {
    open = false
    return { value: undefined }
  })
  on('ui.panes', () => ({ value: open ? [{ id: 'theme-panel', title: 'Themes', isShown: true, isFocused: false, isPlaced: true }] : [] }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(open).toBe(true)

  const ui = await $.ui.mount({ plugin: 'theme-panel', component: 'SessionMode', surface: 'desktop', props: { modes: [] } })
  await ui.press({ key: 'toggle-theme-panel' })
  expect(open).toBe(false)
  await ui.press({ key: 'toggle-theme-panel' })
  expect(open).toBe(true)
  expect(opened.length).toBe(2)
  await ui.unmount()
})

test('the footer button shows its sun-over-hills icon', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ plugin: 'theme-panel', component: 'SessionMode', surface: 'desktop', props: { modes: [] } })
  expect(JSON.stringify(await ui.drawn())).toContain('\u{1F304}')
  await ui.unmount()
})

test('every theme is on its night look, even at noon', async ($, on) => {
  const sets = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  for (const slug of ['rainy-window', 'cloud-sea', 'deep-reef', 'gas-station', 'hill-village', 'lavender-slope', 'mirror-lake', 'moon-keep', 'side-street', 'sunfield', 'harbor', 'tide-line', 'sunbeam-wood', 'snowfall-ridge', 'rainy-studio', 'low-orbit']) {
    await $.command.run({ command: 'theme-panel', args: slug } as Parameters<typeof $.command.run>[0])
    expect(sets.at(-1)?.backdrop?.scene).toBe(slug)
    expect(sets.at(-1)?.overrideColorScheme).toBe('dark')
  }
})

// Stands for theme-examples' fireworks: a mod that sets its own backdrop, then clears it.
const FIREWORKS = {
  name: 'fireworks-like',
  register(on) {
    on('command.run', { command: 'boom' }, async ($, e) => {
      if (e.args === 'set') await $.theme.set({ backdrop: { scene: 'fireworks-night', glass: { blur: 10, opacity: 0.45 } } })
      else await $.theme.clear()
      return { text: 'ok' }
    })
  },
} satisfies Plugin

test("another mod's theme or clear does not keep the window", { plugins: [FIREWORKS] }, async ($, on) => {
  const sets = engine(on, { current: 'deep-reef' })
  let clears = 0
  on('theme.clear', () => {
    clears += 1
    return { value: undefined as never }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const run = (args: string) => $.command.run({ command: 'boom', args } as Parameters<typeof $.command.run>[0])
  await run('set')
  expect(sets.at(-2)?.backdrop?.scene).toBe('fireworks-night')
  expect(sets.at(-1)?.backdrop?.scene).toBe('deep-reef')
  await run('clear')
  expect(clears).toBe(1)
  expect(sets.at(-1)?.backdrop?.scene).toBe('deep-reef')
})
