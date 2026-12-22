import { describe, expect, it } from 'vitest'
import { FALLBACK_WORKBUDDY_MODELS, WorkBuddyCatalog, type WorkBuddyModelInfo } from '../src/catalog.ts'

const model = (id: string): WorkBuddyModelInfo => ({
  id, name: id, contextWindow: 1_000_000, maxOutputTokens: 64_000, supportsImages: false,
})

describe('renamed upstream model ids', () => {
  it('offline fallback still lists the current model ids', () => {
    const ids = FALLBACK_WORKBUDDY_MODELS.map(m => m.id)
    expect(ids).toContain('hy4free')
    expect(ids).toContain('hy4flash-free')
    expect(ids).toContain('hy4flash')
    expect(ids).toContain('hy4std')
  })

  it('substitutes the new id when the saved selection still has the old one', () => {
    const catalog = new WorkBuddyCatalog()
    catalog.applySelection({ enabledModelIds: ['hy4free', 'deepseek-v4.1-flash'] })
    catalog.update([model('hy4flash-free'), model('deepseek-v4.1-flash')])
    expect(catalog.visible().map(m => m.id)).toEqual(['hy4flash-free', 'deepseek-v4.1-flash'])
  })

  it('honours the old id when the gateway still offers it', () => {
    const catalog = new WorkBuddyCatalog()
    catalog.applySelection({ enabledModelIds: ['hy4free'] })
    catalog.update([model('hy4free'), model('hy4flash-free')])
    expect(catalog.visible().map(m => m.id)).toEqual(['hy4free'])
  })
})
