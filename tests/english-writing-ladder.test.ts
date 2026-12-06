// tests/english-writing-ladder.test.ts
// 대표 2026-12-06(다락원 Writing Avenue 의 단계식 쓰기를 보고): "영어는 writing 을 서논술형으로 발전시키고 싶다 — 영어도 쓰기의 단계가 있다",
// 전·후 문항 예시를 본 뒤 "이 방향으로 가자. 퀴즈 3번도 세 문장으로 해줘".
// 도서관 영어 v3 는 1~5차시 퀴즈가 모두 한 문장이고 문장을 이어 쓰는 일이 5차시 초안에서 처음 나왔다 → 가운데 차시에 '이어진 세 문장'을 넣는다.
// 교재의 글·문장은 어디에도 옮기지 않는다(방식만 참고). 모범 글의 빈칸 바꿔 끼우기·고르기 문항은 들이지 않는다(L-24·L-09).
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { rulesFor, SUBJECT_RULES } from '@/lib/studio/prompts/rules/index'
import { buildPrompt, buildReviewPrompt } from '@/lib/studio/prompts/stages'
import stage2Fixture from '@/data/studio-fixtures/stage2-generate.json'

vi.mock('@/app/student/assignments/[id]/actions', () => ({ submitQuiz: vi.fn() }))
const { QuizForm } = await import('@/app/student/assignments/[id]/QuizForm')

const spec = readFileSync('docs/superpowers/specs/2026-09-25-item-studio-v2-design.md', 'utf8')
const row = (id: string) => spec.split('\n').find((line) => line.startsWith(`| ${id} |`))!
const en = (id: string) => SUBJECT_RULES['영어'].find((r) => r.id === id)!
const CANDS = [
  { name: '조동사 should와 must', form: 'should/must + 동사원형', example: 'You should whisper.', use: '규칙을 말한다' },
  { name: '조건의 if 절', form: 'If + 주어 + 동사, 주절', example: 'If you read alone, sit here.', use: '상황별 방법을 안내한다' },
]
const pctx = (subject: string, withForms = true) => ({
  theme: { title: '우리 학교 도서관', level: '중', grade: 2, subjects: [subject] }, subject,
  standards: [{ code: '[9영02-03]', text: '친숙한 주제에 관해 사실적 정보를 설명한다.' }],
  prior: { stage2: withForms ? { ...stage2Fixture, language_form_candidates: CANDS } : stage2Fixture },
}) as never

describe('규칙 문장', () => {
  it('S-영-10: 3번은 앞의 두 교수 차시는 바꿔 쓰기·두 문장 잇기, 셋째 교수 차시부터 이어진 세 문장 — 조건에 차례와 잇는 말', () => {
    const t = en('S-영-10').text
    for (const s of ['앞의 두 교수 차시에서는 같은 뜻을 다른 꼴로 바꿔 쓰거나 두 문장을 이어 쓰고', '셋째 교수 차시부터는 이어진 세 문장을 쓴다',
      '자료에서 스스로 고른 사실 → 그 사실에서 나오는 규칙·제안·의견 → 그 까닭이나 기대되는 결과', '답 조건에 문장의 차례와 문장을 잇는 말', 'L-09·L-10의 "한 문장"을 넘는다',
      '문장 하나가 빠진 답은 부분']) expect(t, s).toContain(s)
    expect(row('S-영-10')).toBe(`| S-영-10 | ${t} | [대표] |`)
  })
  it('S-영-15(쓰기 단계): 모범 글은 뼈대만 빌리게 다른 장소로, 뼈대 읽기·틀린 글 고치기·잇는 말·개요→완성본, 서술형은 이어진 세 문장', () => {
    const r = en('S-영-15')
    expect(r.nature).toBe('PS'); expect(r.tags).toEqual(['대표'])
    for (const s of ['한 문장 → 이어진 두세 문장 → 한 편의 글', '마지막 교수 차시에 처음 나오면 안 된다', '같은 뼈대(도입 → 가운데 → 마무리)', '대주제와 다른 장소·대상의 글',
      '뼈대의 부분으로 나누고', '서너 문장짜리 영어 글을 통째로 고쳐 다시 쓰게', 'flaw_check', '문장을 잇는 말', '개요', '초안 → 고쳐 쓰기 → 완성본',
      '서술형은 3번 퀴즈와 같은 꼴의 이어진 세 문장', '문장 사이의 이음', '잇는 말을 문두·조건에 적지 않는다']) expect(r.text, s).toContain(s)
    expect(row('S-영-15')).toBe(`| S-영-15 | ${r.text} | [대표] |`)
    expect(rulesFor('영어')).toMatch(/^S-영-15 영어 세트의 교수 차시는/m)
    for (const subject of ['국어', '수학', '과학', '사회']) expect(rulesFor(subject)).not.toMatch(/^S-영-15 /m)
  })
})

describe('프롬프트', () => {
  it('3단계(영어): 3번 퀴즈의 세 문장과 쓰기 단계(뼈대 읽기·틀린 글 고치기·개요)를 과제 문장이 말한다', () => {
    const p = buildPrompt(3, pctx('영어')).user
    for (const s of ['셋째 교수 차시부터는 이어진 세 문장', 'condition에 문장의 차례와 문장을 잇는 말 하나를 밝힌다', '쓰기 단계(S-영-15)', '모범 글을 뼈대의 부분으로 나누는 과제', '서너 문장짜리 영어 글을 통째로 고쳐 다시 쓰는 과제(flaw_check)', '개요를 짜는 과제']) expect(p, s).toContain(s)
    const r = buildReviewPrompt(3, pctx('영어'), {}).user
    for (const s of ['셋째 교수 차시부터의 3번이 이어진 세 문장을 쓰게 하지 않거나', 'quiz(S-영-10)', '문장을 이어 쓰는 일이 마지막 교수 차시에 처음 나오면 level(S-영-15)']) expect(r, s).toContain(s)
  })
  it('4단계(영어): 모범 글 자료는 평가의 글과 같은 뼈대의 한 문단, 대주제와 다른 장소·대상', () => {
    const p = buildPrompt(4, pctx('영어')).user
    for (const s of ['쓰기 단계(S-영-15)', '모범 글 자료 하나', '같은 뼈대(도입 → 가운데 → 마무리)를 갖춘 영어 한 문단', '대주제와 다른 장소·대상']) expect(p, s).toContain(s)
    expect(buildReviewPrompt(4, pctx('영어'), {}).user).toContain('옮겨 쓰면 퀴즈·평가의 답이 되면 other(S-영-15)')
  })
  it('5단계(영어): 서술형은 이어진 세 문장, 구성 요소가 이음을 본다 — 잇는 말은 문두·조건에 적지 않는다', () => {
    const p = buildPrompt(5, pctx('영어')).user
    for (const s of ['쓰기 단계(S-영-15)', '서술형은 3번 퀴즈와 같은 꼴의 이어진 세 문장', '문장 사이의 이음', '잇는 말은 문두·조건에 적지 않는다']) expect(p, s).toContain(s)
    expect(buildReviewPrompt(5, pctx('영어'), { items: [] }).user).toContain('rubric(S-영-15)')
  })
  it('목표 형식을 정하지 않은 옛 영어 세트에도 쓰기 단계 문장은 붙고, 다른 과목에는 없다', () => {
    for (const st of [3, 4, 5] as const) {
      expect(buildPrompt(st, pctx('영어', false)).user, `영어 ${st}`).toContain('쓰기 단계(S-영-15)')
      for (const subject of ['국어', '수학', '과학', '사회']) {
        expect(buildPrompt(st, pctx(subject)).user, `${subject} ${st}`).not.toContain('S-영-15')
        expect(buildReviewPrompt(st, pctx(subject), st === 5 ? { items: [] } : {}).user, `${subject} ${st} 검토`).not.toContain('S-영-15')
      }
    }
  })
})

describe('학생 퀴즈 답 칸', () => {
  type Quiz = { q: string; type: 'choice' | 'short'; choices: string[] | null; condition?: string | null }
  const render = (quiz: Quiz[]) => renderToStaticMarkup(createElement(QuizForm, { assignmentId: 'a1', lessonNo: 3, quiz, done: null }))
  const count = (html: string, s: string) => html.split(s).length - 1
  it('답 조건이 있는 문항(구·문장으로 답한다)은 여러 줄 칸, 낱말·수 문항은 한 줄 칸', () => {
    const html = render([
      { q: '금지를 나타낼 때 동사원형 앞에 쓰는 영어 표현을 쓰시오.', type: 'short', choices: null },
      { q: '자료 E에서 항목을 하나 골라 영어 한 문장으로 쓰시오.', type: 'short', choices: null, condition: 'should를 쓴 영어 한 문장으로 쓴다.' },
      { q: '자료 E에서 항목을 하나 골라 사실 → 규칙 → 까닭의 차례로 영어 세 문장을 이어 쓰시오.', type: 'short', choices: null, condition: '둘째 문장은 So로 시작한다(한 항목만).' },
    ])
    expect(count(html, '<input')).toBe(1)
    expect(count(html, '<textarea')).toBe(2)
    expect(html).toContain('rows="3"')
  })
  it('빈 조건(공백)은 한 줄 칸 그대로', () => {
    const html = render([{ q: '문항', type: 'short', choices: null, condition: '  ' }, { q: '문항', type: 'short', choices: null, condition: null }])
    expect(count(html, '<input')).toBe(2)
    expect(html).not.toContain('<textarea')
  })
})
