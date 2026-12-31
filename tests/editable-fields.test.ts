// 문장 고치기(대표 2026-09-26): 단계별 편집 경로가 수학·과학 fixture 에서 모두 칸으로 펼쳐지고, 고친 출력이 그 단계 zod 를 통과한다.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { EDITABLE_FIELDS, expandFields, groupFields, setAtPath, applyFieldEdits, validateEdited } from '@/lib/studio/editable-fields'
import { STAGE_SCHEMAS } from '@/lib/studio/schemas'
import { WIZARD_STAGES } from '@/lib/studio/wizard-stages'
import { app } from '@/content/site'
import { englishGuide } from './fixtures/english-guide'

const copy = app.studio.wizard.fieldEditor
const fx = (name: string) => JSON.parse(readFileSync(`data/studio-fixtures/${name}.json`, 'utf8'))
const SETS = [{ subject: '수학', suffix: '' }, { subject: '과학', suffix: '-과학' }] as const
const issues = (stage: (typeof WIZARD_STAGES)[number], o: unknown) => STAGE_SCHEMAS[stage].safeParse(o).error?.issues.map((i) => `${i.path.join('.')}: ${i.message}`) ?? []
/** 길이를 바꾸지 않고 내용만 바꾼 문장(7단계 글자 수 상한·5단계 문두 끝 [N점]을 지킨다). */
const tweak = (v: string) => (v.length >= 4 ? `고침${v.slice(2)}` : v === '고침' ? '수정' : '고침')
/** 영어 세트에만 있는 칸(S-영-08 번역) — 한국어 시연 fixture 에는 없으므로 아래 영어 합성 예로 따로 시험한다. */
const ENGLISH_ONLY = (pattern: string) => pattern.startsWith('translations.')
/** 영어 세트의 목표 문법 칸(S-영-10·13, 2026-11-14) — 한국어 시연 fixture 에는 없다(tests/language-forms.test.ts 가 따로 본다). */
const LANGUAGE_FORM_ONLY = (pattern: string) => pattern.startsWith('language_forms[]') || pattern.endsWith('.language_form')
/** 없을 수 있는(null) 칸 — 초과 응답 규칙(C-08)은 과학 시연 fixture 의 두 문항 모두 null 이고, 채점 기준표의 예시 문장은 두 시연 fixture 모두 null 이다(아래 helpers 가 따로 본다). */
const NULLABLE_ONLY = (pattern: string) => pattern === 'items[].conditions.overflow_rule' || pattern === 'items[].rubric.criteria[].scale[].example'
/** 고르기 칸(역량 꼬리표)은 글을 고치지 않고 다른 값을 고른다. */
const tweakField = (f: { value: string; options?: readonly string[] }) => (f.options ? f.options.find((o) => o !== f.value)! : tweak(f.value))

for (const set of SETS) describe(`editable fields on the ${set.subject} fixtures`, () => {
  for (const stage of WIZARD_STAGES) {
    const output = fx(`stage${stage}-generate${set.suffix}`)

    it(`stage ${stage}: every pattern resolves to at least one field and each field reads its own value`, () => {
      const fields = expandFields(stage, output)
      const patterns = new Set(fields.map((f) => f.pattern))
      expect(EDITABLE_FIELDS[stage].map((s) => s.pattern).filter((p) => !patterns.has(p) && !ENGLISH_ONLY(p) && !LANGUAGE_FORM_ONLY(p) && !NULLABLE_ONLY(p))).toEqual([])
      for (const f of fields) {
        const v = f.path.reduce<unknown>((o, k) => (o as Record<string | number, unknown>)[k], output)
        // 고르기 칸·선택 칸(답 조건)은 키가 없어도 빈 칸('')으로 나온다
        expect(f.options || f.optional ? v ?? '' : v, f.id).toBe(f.value)
        expect(f.id).toBe(f.path.join('.'))
      }
      expect(new Set(fields.map((f) => f.id)).size).toBe(fields.length)
    })

    it(`stage ${stage}: changing any one field — or all of them — still validates with STAGE_SCHEMAS[${stage}]`, () => {
      const fields = expandFields(stage, output)
      for (const f of fields) {
        const next = setAtPath(output, f.path, tweakField(f), !!f.options || !!f.optional)
        expect(issues(stage, next), f.id).toEqual([])
      }
      const all = applyFieldEdits(output, fields, Object.fromEntries(fields.map((f) => [f.id, tweakField(f)])))
      expect(issues(stage, all)).toEqual([])
      expect(expandFields(stage, all).every((f) => f.value === tweakField(fields.find((x) => x.id === f.id)!))).toBe(true)
    })
  }
})

describe('labels and groups (content/site.ts)', () => {
  it('every editable pattern has a label and every group top has a heading', () => {
    for (const stage of WIZARD_STAGES) for (const { pattern } of EDITABLE_FIELDS[stage]) expect(typeof copy.labels[pattern], pattern).toBe('function')
    for (const set of SETS) for (const stage of WIZARD_STAGES) {
      for (const g of groupFields(expandFields(stage, fx(`stage${stage}-generate${set.suffix}`)))) {
        expect(typeof copy.groups[g.top], g.top).toBe('function')
        expect(copy.groups[g.top](g.tag)).not.toMatch(/undefined|NaN/)
        for (const f of g.fields) expect(copy.labels[f.pattern](f.indices, f.parent), f.id).not.toMatch(/undefined|NaN|\[object/)
      }
    }
  })

  it('groups by element for lessons/items/materials/per_lesson with readable tags', () => {
    const g3 = groupFields(expandFields(3, fx('stage3-generate')))
    expect(g3.map((g) => copy.groups[g.top](g.tag))).toEqual(fx('stage3-generate').lessons.map((l: { no: number }) => `${l.no}차시`))
    const g4 = groupFields(expandFields(4, fx('stage4-generate-과학')))
    expect(g4.map((g) => g.tag)).toEqual(['B', 'D', 'E'])
    const g5 = groupFields(expandFields(5, fx('stage5-generate')))
    expect(g5.map((g) => g.key)).toEqual(['items.0', 'items.1', 'feedback_templates'])
  })
})

describe('helpers', () => {
  const output = fx('stage3-generate')
  it('setAtPath does not touch the original and refuses unknown paths', () => {
    const before = JSON.stringify(output)
    const next = setAtPath(output, ['lessons', 0, 'topic'], '새 주제')
    expect(next.lessons[0].topic).toBe('새 주제')
    expect(JSON.stringify(output)).toBe(before)
    expect(() => setAtPath(output, ['lessons', 99, 'topic'], 'x')).toThrow(/no such path/)
    expect(() => setAtPath(output, ['lessons', 0, 'nope'], 'x')).toThrow(/no such path/)
  })

  it('skips null leaves (table materials have no body)', () => {
    const fields = expandFields(4, fx('stage4-generate'))
    for (const m of fx('stage4-generate').materials as { id: string; body: string | null }[]) {
      expect(fields.some((f) => f.group.tag === m.id && f.pattern === 'materials[].body')).toBe(m.body !== null)
    }
  })

  // C-40(단원 리포트 6축): 역량 꼬리표는 고르기 칸 — 꼬리표가 없는 옛 출력에도 빈 칸을 내어 새로 붙일 수 있다
  it('competency is a pick field (six options); old outputs without the key get an empty field that can be filled, never cleared', () => {
    const s5 = fx('stage5-generate')
    const picks = expandFields(5, s5).filter((f) => f.options)
    expect(picks.map((f) => f.pattern)).toEqual(picks.map(() => 'items[].rubric.criteria[].competency'))
    expect(picks).toHaveLength(s5.items.reduce((n: number, it: { rubric: { criteria: unknown[] } }) => n + it.rubric.criteria.length, 0))
    expect(picks[0].options).toEqual(['지식·이해', '자료 읽기', '근거 들어 설명하기', '글로 표현하기', '과정·기능', '가치·태도'])
    expect(picks[0].value).toBe(s5.items[0].rubric.criteria[0].competency)
    expect(expandFields(3, output).filter((f) => f.options)).toHaveLength(15)

    const old = structuredClone(s5)
    for (const it of old.items) for (const c of it.rubric.criteria) delete c.competency
    const fields = expandFields(5, old)
    const empty = fields.filter((f) => f.options)
    expect(empty).toHaveLength(picks.length)
    expect(empty.every((f) => f.value === '')).toBe(true)
    // 아무것도 고르지 않으면 출력은 그대로(키가 생기지 않는다)
    expect(applyFieldEdits(old, fields, Object.fromEntries(fields.map((f) => [f.id, f.value])))).toEqual(old)
    const next = applyFieldEdits(old, fields, { [empty[1].id]: '자료 읽기' })
    expect(next.items[0].rubric.criteria[1].competency).toBe('자료 읽기')
    expect(next.items[0].rubric.criteria[0]).not.toHaveProperty('competency')
    expect(validateEdited(5, next, fields)).toBeNull()
    // 빈 값으로는 되돌리지 않는다, 목록 밖의 값은 형식 검사가 그 칸을 짚는다
    expect(applyFieldEdits(s5, expandFields(5, s5), { [picks[0].id]: '' })).toEqual(s5)
    const bad = applyFieldEdits(s5, expandFields(5, s5), { [picks[0].id]: '창의성' })
    expect(validateEdited(5, bad, expandFields(5, s5))?.fieldId).toBe(picks[0].id)
    // 글 칸은 여전히 없는 키를 만들지 않는다
    expect(() => setAtPath(s5, ['items', 0, 'nope'], 'x')).toThrow(/no such path/)
  })

  // 교육청 지침 칸(2026-10-02): 2단계 재구조화 해설·선수 학습·평가 요소 초안도 문장 고치기 칸 — 없는 옛 출력에서는 칸이 되지 않는다
  it('stage 2: reason_note (per standard), prerequisites[] and criteria_draft[] are fields with labels; old outputs without them get no field', () => {
    const s2 = fx('stage2-generate')
    const fields = expandFields(2, s2)
    const notes = fields.filter((f) => f.pattern === 'standards[].reason_note')
    expect(notes).toHaveLength(s2.standards.length)
    expect(notes.map((f) => f.group.tag)).toEqual(s2.standards.map((s: { code: string }) => s.code))
    expect(notes.every((f) => f.multiline)).toBe(true)
    expect(copy.labels['standards[].reason_note']([0], notes[0].parent)).toBe('재구조화 해설')
    const pre = fields.filter((f) => f.pattern === 'prerequisites[]')
    expect(pre.map((f) => f.value)).toEqual(s2.prerequisites)
    expect(pre.map((f) => copy.labels[f.pattern](f.indices, f.parent))).toEqual(s2.prerequisites.map((_: string, i: number) => `선수 학습 ${i + 1}`))
    const draft = fields.filter((f) => f.pattern === 'criteria_draft[]')
    expect(draft.map((f) => f.value)).toEqual(s2.criteria_draft)
    expect(draft.every((f) => !f.multiline && f.group.key === 'criteria_draft')).toBe(true)
    expect(copy.groups.criteria_draft('')).toBe('평가 요소 초안'); expect(copy.groups.prerequisites('')).toBe('선수 학습')
    // 고친 값이 그 자리에 들어가고 2단계 zod 를 통과한다
    const next = applyFieldEdits(s2, fields, { [draft[0].id]: '자료 읽기의 정확성', [pre[0].id]: '초등 표 읽기', [notes[0].id]: '통계 영역 안에서 위계가 뚜렷해 유지한다 — 다음 성취기준의 도구가 된다.' })
    expect(next.criteria_draft[0]).toBe('자료 읽기의 정확성'); expect(next.prerequisites[0]).toBe('초등 표 읽기'); expect(next.standards[0].reason_note).toMatch(/^통계 영역/)
    expect(validateEdited(2, next, fields)).toBeNull()
    // 옛 출력(칸이 없음): 그 패턴의 칸이 나오지 않고 다른 칸은 그대로
    const old = structuredClone(s2)
    delete old.prerequisites; delete old.criteria_draft
    for (const s of old.standards) delete s.reason_note
    const oldFields = expandFields(2, old)
    expect(oldFields.some((f) => ['standards[].reason_note', 'prerequisites[]', 'criteria_draft[]'].includes(f.pattern))).toBe(false)
    expect(oldFields.some((f) => f.pattern === 'scope_note')).toBe(true)
  })

  // 초과 응답 규칙(C-08 overflow_rule — 2026-11-25): 문제지·원장 화면·AI 채점에 그대로 쓰이는 문장인데 칸이 아니어서, 조건 글만 고치면
  // 두 곳이 어긋났다(도서관 영어 v2 논술형 "앞의 네 가지만" ↔ "앞의 세 가지만"). 없는(null) 문항에서는 칸이 되지 않는다
  it('stage 5: overflow_rule is a field where it is a sentence (with a label); a null rule gets no field', () => {
    const PATTERN = 'items[].conditions.overflow_rule'
    const s5 = fx('stage5-generate')
    const fields = expandFields(5, s5)
    const rules = fields.filter((f) => f.pattern === PATTERN)
    expect(rules.map((f) => f.id)).toEqual(['items.1.conditions.overflow_rule'])
    expect(rules[0].value).toBe(s5.items[1].conditions.overflow_rule)
    expect(rules[0].group.key).toBe('items.1')
    expect(copy.labels[PATTERN]([1], rules[0].parent)).toBe('초과 응답')
    // 분량·형식 바로 뒤에 놓인다(같은 조건 상자의 줄들)
    const ids = fields.map((f) => f.id)
    expect(ids.indexOf('items.1.conditions.overflow_rule')).toBe(ids.indexOf('items.1.conditions.format') + 1)
    const next = applyFieldEdits(s5, fields, { [rules[0].id]: '줄일 일회용품을 두 가지 넘게 쓰면 앞의 두 가지만 채점한다.' })
    expect(next.items[1].conditions.overflow_rule).toBe('줄일 일회용품을 두 가지 넘게 쓰면 앞의 두 가지만 채점한다.')
    expect(next.items[0].conditions.overflow_rule).toBeNull()
    expect(validateEdited(5, next, fields)).toBeNull()
    expect(expandFields(5, fx('stage5-generate-과학')).some((f) => f.pattern === PATTERN)).toBe(false)
  })

  // 채점 기준표의 예시 문장(scale[].example — 2026-12-31): 교사용 지도서에 그대로 인쇄되는데 칸이 아니어서, 기준 문장만 고치면 예시가
  // 어긋난 채 남았다(도서관 수학 v2 논술형 '가장 적은 까닭'). 예시가 없는(null) 단계에서는 칸이 되지 않는다
  it('stage 5: a rubric step example is a field where it is a sentence (with a label), right after its descriptor; a null example gets no field', () => {
    const PATTERN = 'items[].rubric.criteria[].scale[].example'
    const plain = fx('stage5-generate')
    expect(expandFields(5, plain).some((f) => f.pattern === PATTERN)).toBe(false)
    const s5 = fx('stage5-generate')
    const step = s5.items[1].rubric.criteria[2].scale[4]
    step.example = "'컵이 더 비싸므로 컵을 가장 적게 살 때 값이 가장 적다.'"
    const fields = expandFields(5, s5)
    const examples = fields.filter((f) => f.pattern === PATTERN)
    expect(examples.map((f) => f.id)).toEqual(['items.1.rubric.criteria.2.scale.4.example'])
    expect(examples[0].value).toBe(step.example)
    expect(examples[0].group.key).toBe('items.1')
    expect(copy.labels[PATTERN]([1, 2, 4], examples[0].parent)).toBe(`채점 요소 3 · ${step.points}점 예시`)
    const ids = fields.map((f) => f.id)
    expect(ids.indexOf('items.1.rubric.criteria.2.scale.4.example')).toBe(ids.indexOf('items.1.rubric.criteria.2.scale.4.descriptor') + 1)
    const next = applyFieldEdits(s5, fields, { [examples[0].id]: "'컵이 한 개 늘 때마다 값이 늘므로 컵이 가장 적을 때 값이 가장 적다.'" })
    expect(next.items[1].rubric.criteria[2].scale[4].example).toBe("'컵이 한 개 늘 때마다 값이 늘므로 컵이 가장 적을 때 값이 가장 적다.'")
    expect(next.items[1].rubric.criteria[2].scale[3].example).toBeNull()
    expect(next.items[1].rubric.criteria[2].scale[4].descriptor).toBe(step.descriptor)
    expect(validateEdited(5, next, fields)).toBeNull()
  })

  it('validateEdited points at the field whose sentence broke the schema', () => {
    const fields = expandFields(3, output)
    const next = applyFieldEdits(output, fields, { 'lessons.0.goal': '짧음' })
    expect(validateEdited(3, next, fields)?.fieldId).toBe('lessons.0.goal')
    expect(validateEdited(3, output, fields)).toBeNull()
  })
})

// S-영-08(대표 2026-09-29): 관리자가 번역 문장(자료 제목·본문, 예시답안)을 「문장 고치기」로 고친다(HITL)
describe('stage 6 translations on an English guide (S-영-08)', () => {
  const output = englishGuide()
  const fields = expandFields(6, output)
  it('title_ko·body_ko·text_ko become fields (null body_ko is skipped), grouped under translations with readable labels', () => {
    const tr = fields.filter((f) => ENGLISH_ONLY(f.pattern))
    expect(tr.map((f) => f.id)).toEqual([
      'translations.materials.0.title_ko', 'translations.materials.0.body_ko', 'translations.materials.1.title_ko',
      'translations.exemplar_answers.0.text_ko', 'translations.exemplar_answers.1.text_ko', 'translations.exemplar_answers.2.text_ko',
    ])
    expect(tr.map((f) => copy.labels[f.pattern](f.indices, f.parent))).toEqual([
      '자료 E 제목 번역', '자료 E 본문 번역', '자료 F 제목 번역', '1번 문항 예시답안 6점 번역', '2번 문항 예시답안 상 번역', '2번 문항 예시답안 중 번역',
    ])
    const group = groupFields(fields).find((g) => g.top === 'translations')!
    expect(copy.groups[group.top](group.tag)).toBe('영문 자료·예시답안 번역 (교사용)')
  })
  it('editing every translation field still validates with STAGE_SCHEMAS[6]', () => {
    const tr = fields.filter((f) => ENGLISH_ONLY(f.pattern))
    const next = applyFieldEdits(output, tr, Object.fromEntries(tr.map((f) => [f.id, tweak(f.value)])))
    expect(issues(6, next)).toEqual([])
    expect(next.translations.materials[0].title_ko).toBe(tweak(output.translations.materials[0].title_ko))
    expect(output.translations.materials[0].title_ko).toBe('친환경 부스 안내')
  })
})
