// 가맹원 관리에서 학원 이름 바꾸기(대표 2026-11-27) — 본사만, 빈 이름은 거절, 원 코드는 건드리지 않는다.
import { describe, it, expect, vi, beforeEach } from 'vitest'

type Update = { values: Record<string, unknown>; id: string }
const state: { session: Record<string, unknown>; updates: Update[]; updateError: { message: string } | null } = { session: {}, updates: [], updateError: null }

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))
vi.mock('@/lib/auth/session', () => ({ getSessionProfile: vi.fn(async () => state.session) }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    from: () => ({
      update: (values: Record<string, unknown>) => ({
        eq: async (_col: string, id: string) => { state.updates.push({ values, id }); return { error: state.updateError } },
      }),
    }),
  })),
}))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({}) }))

const { renameAcademy } = await import('@/app/admin/academies/actions')
const { app } = await import('@/content/site')
const copy = app.adminAcademies

const fd = (name?: string) => { const f = new FormData(); if (name !== undefined) f.set('name', name); return f }

beforeEach(() => {
  state.session = { role: 'admin', userId: 'a1', academyId: null, plan: null }
  state.updates = []
  state.updateError = null
})

describe('renameAcademy', () => {
  it('본사가 저장하면 앞뒤 공백을 지운 이름만 바꾼다(코드·상품은 건드리지 않음)', async () => {
    expect(await renameAcademy('ac1', undefined, fd('  다빈치 하늘원  '))).toEqual({ saved: true })
    expect(state.updates).toEqual([{ values: { name: '다빈치 하늘원' }, id: 'ac1' }])
  })
  it('빈 이름·공백뿐인 이름은 거절하고 아무것도 바꾸지 않는다', async () => {
    expect(await renameAcademy('ac1', undefined, fd('   '))).toEqual({ error: copy.errors.nameRequired })
    expect(await renameAcademy('ac1', undefined, fd())).toEqual({ error: copy.errors.nameRequired })
    expect(state.updates).toEqual([])
  })
  it('너무 긴 이름(60자 초과)은 거절', async () => {
    expect(await renameAcademy('ac1', undefined, fd('가'.repeat(61)))).toEqual({ error: copy.rename.tooLong })
    expect(state.updates).toEqual([])
  })
  it('본사가 아니면 거절', async () => {
    state.session = { role: 'teacher', userId: 't1', academyId: 'ac1', plan: 'davinci' }
    await expect(renameAcademy('ac1', undefined, fd('새 이름'))).rejects.toThrow('forbidden')
    expect(state.updates).toEqual([])
  })
  it('저장 실패는 고정 문구로', async () => {
    state.updateError = { message: 'boom' }
    expect(await renameAcademy('ac1', undefined, fd('새 이름'))).toEqual({ error: copy.rename.failed })
  })
})
