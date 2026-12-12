import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '@shared/settings'
import { SettingsTools, type SettingsToolsDeps } from './tools'

function setup() {
  const file = structuredClone(DEFAULT_SETTINGS)
  const snapshot = { file, desktop: true, facts: {} }
  const apply = vi.fn<SettingsToolsDeps['apply']>(async () => snapshot)
  const deps: SettingsToolsDeps = {
    platform: 'win32',
    read: async () => snapshot,
    apply,
    setPluginSetting: vi.fn(),
    local: async () => ({ agents: [], harnesses: [], modes: {}, plugins: [], facts: {} }),
    fullAccess: () => true,
    ask: vi.fn(),
    recorded: () => 'recorded',
    settle: vi.fn(),
    open: () => false,
    words: (key) => key,
    english: (key) => key,
  }
  const tools = new SettingsTools(deps)
  const change = (changes: unknown[]) =>
    tools.call({ sessionId: 's1', project: '/repo' }, 'change_settings', { changes })
  return { file, deps, apply, change }
}

describe('change_settings argument validation', () => {
  it.each([
    ['terminal.ctrl-copy-paste', true, { terminal: { ctrlCopyPaste: true } }],
    ['terminal.ctrl-copy-paste', false, { terminal: { ctrlCopyPaste: false } }],
    ['terminal.font-size', 14, { terminal: { fontSize: 14 } }],
    ['appearance.zoom', 1.25, { appearance: { zoom: 1.25 } }],
    ['terminal.font-family', 'Consolas', { terminal: { fontFamily: 'Consolas' } }],
    ['appearance.tray-icon-style', null, { appearance: { trayIconStyle: null } }],
    ['agents.bots-max-concurrent', 3, { bots: { maxConcurrent: 3 } }],
  ])('accepts %s = %j and preserves its type', async (id, value, patch) => {
    const { file, apply, change } = setup()
    file.terminal.ctrlCopyPaste = value === false
    file.terminal.fontSize = 12
    file.appearance.trayIconStyle = 'brand'
    file.bots.maxConcurrent = null
    const result = await change([{ id, value }])
    expect(result.isError).not.toBe(true)
    expect(apply).toHaveBeenCalledExactlyOnceWith(patch)
  })

  it.each([{}, [], [14], undefined, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects non-scalar or non-JSON value %j before reading settings',
    async (value) => {
      const { deps, apply, change } = setup()
      const read = vi.spyOn(deps, 'read')
      const result = await change([{ id: 'terminal.font-size', value }])
      expect(result.isError).toBe(true)
      expect(read).not.toHaveBeenCalled()
      expect(apply).not.toHaveBeenCalled()
    },
  )

  it.each([
    ['terminal.ctrl-copy-paste', 1],
    ['terminal.font-size', 15],
    ['appearance.zoom', 1.23],
    ['terminal.font-family', true],
    ['appearance.color-mode', null],
    ['agents.bots-max-concurrent', 1.5],
    ['agents.bots-max-concurrent', 0],
    ['agents.bots-max-concurrent', 51],
  ])('rejects an invalid value for %s without applying any row', async (id, value) => {
    const { apply, change } = setup()
    const result = await change([
      { id: 'appearance.tray-icon-color', value: '#000000' },
      { id, value },
    ])
    expect(result.isError).toBe(true)
    expect(apply).not.toHaveBeenCalled()
  })

  it('requires a value even for a row that accepts null', async () => {
    const { apply, change } = setup()
    const result = await change([{ id: 'appearance.tray-icon-style' }])
    expect(result.isError).toBe(true)
    expect(apply).not.toHaveBeenCalled()
  })
})
