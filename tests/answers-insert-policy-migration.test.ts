import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

// 마이그레이션 0023(2026-11-26): 학생 답안 저장이 실제 DB 에서 한 번도 되지 않았다 — 0009 의 정책 student_insert_answers 가
// with check 안에서 answers 표를 다시 읽어 Postgres 가 "infinite recursion detected in policy for relation answers"(42P17)로
// 모든 학생 insert 를 거부했다(1회차 저장도). 파일 글자만 확인한다(DB 에는 연결하지 않는다 — 동작은 로컬 Postgres 로 따로 확인).
const DIR = join(process.cwd(), 'supabase/migrations')
const FILE = join(DIR, '20261126000023_answers_insert_policy.sql')
const stripComments = (s: string) => s.replace(/--[^\n]*/g, '')
const sql = existsSync(FILE) ? stripComments(readFileSync(FILE, 'utf8')) : ''

/** 마이그레이션 글에서 정책 정의를 찾는다: 이름·표·본문(세미콜론 전까지). */
function policiesIn(text: string): { name: string; table: string; body: string }[] {
  return [...text.matchAll(/create\s+policy\s+(\w+)\s+on\s+(?:public\.)?(\w+)([\s\S]*?);/gi)].map((m) => ({ name: m[1], table: m[2], body: m[3] }))
}
const readsOwnTable = (p: { table: string; body: string }) => new RegExp(`\\b(from|join)\\s+(?:public\\.)?${p.table}\\b`, 'i').test(p.body)

describe('0023 answers_insert_policy', () => {
  it('1회차 확정 여부는 security definer 함수로 본다(정책 밖에서 answers 를 읽는다)', () => {
    const fn = /create\s+or\s+replace\s+function\s+public\.first_attempt_confirmed\s*\(([^)]*)\)\s+returns\s+boolean([\s\S]*?)\$\$([\s\S]*?)\$\$/i.exec(sql)
    expect(fn, 'function first_attempt_confirmed').not.toBeNull()
    expect(fn![1]).toMatch(/uuid[\s\S]*int/)
    expect(fn![2]).toMatch(/security\s+definer/i)
    expect(fn![2]).toMatch(/set\s+search_path\s*=\s*public/i)
    expect(fn![2]).toMatch(/\bstable\b/i)
    // 본인 것·확정된 것·같은 문항의 1회차만
    expect(fn![3]).toMatch(/attempt\s*=\s*1/)
    expect(fn![3]).toMatch(/status\s*=\s*'confirmed'/)
    expect(fn![3]).toMatch(/student_id\s*=\s*auth\.uid\(\)/)
  })

  it('정책을 다시 만들되 막음은 그대로: 본인·열린 배정·제출 시각 없음·1회차 또는 (재도전 허용 + 1회차 확정)', () => {
    expect(sql).toMatch(/drop\s+policy\s+if\s+exists\s+student_insert_answers\s+on\s+answers/i)
    const mine = policiesIn(sql)
    expect(mine.map((p) => `${p.name} on ${p.table}`)).toEqual(['student_insert_answers on answers'])
    const body = mine[0].body
    expect(body).toMatch(/for\s+insert/i)
    expect(body).toContain(`source = 'student'`)
    expect(body).toContain('entered_by = auth.uid()')
    expect(body).toContain('submitted_at is null')
    expect(body).toMatch(/a\.student_id\s*=\s*auth\.uid\(\)\s+and\s+a\.closed\s*=\s*false/)
    expect(body).toMatch(/attempt\s*=\s*1\s+or/)
    expect(body).toMatch(/attempt\s*=\s*2[\s\S]*a\.allow_retry[\s\S]*public\.first_attempt_confirmed\(assignment_id,\s*item_no\)/)
    // 고치는 까닭 그 자체: 정책 본문이 answers 를 다시 읽지 않는다
    expect(readsOwnTable(mine[0])).toBe(false)
  })
})

// 같은 함정을 다시 만들지 않게: 정책이 자기 표를 from/join 으로 읽으면(그 표의 select 정책에 하위 질의가 있을 때) Postgres 가 42P17 로 거부한다.
// 이름이 같은 정책은 나중 마이그레이션의 정의가 이긴다.
describe('RLS policies never read their own table', () => {
  it('마이그레이션 전체에서, 지금 유효한 정책 정의 가운데 자기 표를 읽는 것이 없다', () => {
    const latest = new Map<string, { name: string; table: string; body: string; file: string }>()
    for (const file of readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort()) {
      for (const p of policiesIn(stripComments(readFileSync(join(DIR, file), 'utf8')))) latest.set(`${p.table}.${p.name}`, { ...p, file })
    }
    expect(latest.size).toBeGreaterThan(20)
    expect([...latest.values()].filter(readsOwnTable).map((p) => `${p.file}: ${p.name} on ${p.table}`)).toEqual([])
  })
})
