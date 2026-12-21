/**
 * A benched ("sign-in rejected") account must be able to come back when the
 * user re-signs-in in the desktop app. Two paths are covered here:
 *   1. a rescan with a CHANGED live token revives the account even when the
 *      plugin's own persisted refresh copy still ranks "newer"; and
 *   2. the status probe periodically re-probes a dead account (after the
 *      interval), instead of skipping it forever.
 */

import { mkdtemp, mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { WorkBuddyAccountPool } from '../src/accounts.ts'
import { WorkBuddyCatalog } from '../src/catalog.ts'
import { poolWebStatus } from '../src/web-status.ts'
import type { WorkBuddyUpstreamClient } from '../src/upstream.ts'

const IDENTITY = {
  uid: 'uid-0-0000000000000000000000',
  uin: '100000000000',
  nickname: 'Account0',
}

function liveAuth(overrides: Record<string, unknown> = {}) {
  return {
    accessToken: 'token-0',
    refreshToken: 'refresh-0',
    expiresAt: Date.now() + 3_600_000,
    refreshExpiresAt: Date.now() + 30 * 24 * 3_600_000,
    domain: '',
    ...overrides,
  }
}

async function fakeAuthDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'wbpool-revive-'))
  const auth = join(dir, 'auth')
  await mkdir(auth, { recursive: true })
  await writeFile(join(auth, 'workbuddy-desktop.info'), JSON.stringify({ auth: liveAuth(), account: IDENTITY }), 'utf8')
  return auth
}

async function pool(): Promise<WorkBuddyAccountPool> {
  const instance = new WorkBuddyAccountPool({
    authDirs: [await fakeAuthDir()],
    logger: { warn() {}, info() {}, error() {} },
  })
  await instance.scan()
  return instance
}

describe('a dead account revives on a fresh sign-in', () => {
  it('takes the changed live token on rescan even with a newer persisted refresh copy', async () => {
    const auth = await fakeAuthDir()
    const refreshed = await mkdtemp(join(tmpdir(), 'wbpool-revive-refreshed-'))
    const instance = new WorkBuddyAccountPool({
      authDirs: [auth],
      refreshedDir: refreshed,
      logger: { warn() {}, info() {}, error() {} },
    })
    const [first] = await instance.scan()
    instance.penalizeCredentialDead(first!.id)

    // A persisted refresh that LOOKS newer (later issue time) would previously
    // keep beating the desktop's re-login and leave the account rejected forever.
    await writeFile(join(refreshed, `${first!.id}.info`), JSON.stringify({
      auth: {
        accessToken: 'token-refreshed',
        refreshToken: 'refresh-refreshed',
        expiresAt: Date.now() + 3_600_000,
        lastRefreshTime: Date.now() + 120_000,
        domain: '',
      },
      account: IDENTITY,
    }), 'utf8')

    // The user re-signs-in: the live file now has a different token.
    await writeFile(join(auth, 'workbuddy-desktop.info'), JSON.stringify({
      auth: liveAuth({ accessToken: 'token-relogin', refreshToken: 'refresh-relogin', lastRefreshTime: Date.now() }),
      account: IDENTITY,
    }), 'utf8')

    const accounts = await instance.scan()
    expect(accounts[0]!.credential.refreshToken).toBe('refresh-relogin')
    expect(accounts[0]!.credentialDeadUntilMs ?? 0).toBe(0)
  })

  it('re-probes a dead account after the interval and revives it on success', async () => {
    const instance = await pool()
    const id = instance.list()[0]!.id
    instance.penalizeCredentialDead(id)

    let probes = 0
    const client = {
      fetchCredits: vi.fn(async () => { probes += 1; return { total: 1, packages: [] } }),
      probeChat: vi.fn(async () => { probes += 1; return true }),
      fetchCheckinStatus: vi.fn(async () => ({
        active: false, todayCheckedIn: false, streakDays: 0,
        dailyCredit: 0, todayCredit: 0, isStreakDay: false, nextStreakDay: 0, streakBonusCredit: 0,
      })),
    } as unknown as WorkBuddyUpstreamClient

    const deps = {
      pool: instance,
      catalogs: { cn: new WorkBuddyCatalog(), global: new WorkBuddyCatalog() },
      client,
    }

    // First sighting just records the time (the account was just probed).
    await poolWebStatus(deps)
    expect(probes).toBe(0)

    // Advance past the 5-minute probe interval.
    const now = Date.now()
    vi.spyOn(Date, 'now').mockReturnValue(now + 6 * 60 * 1000)
    try {
      const status = await poolWebStatus(deps)
      // One revival probe, then the normal branch renders fresh credits.
      expect(probes).toBeGreaterThanOrEqual(1)
      expect(status.accounts[0]!.credentialDead).toBe(false)
    } finally {
      vi.restoreAllMocks()
    }
  })
})
