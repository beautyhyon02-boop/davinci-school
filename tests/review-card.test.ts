// 원장 검수 카드(ReviewCard)를 서버 렌더로 확인한다. 대표 2026-11-26: "문항이 안 보여서 어떤 문제인지 교사가 다 기억하기 어렵다" —
// 카드를 펼치면 학생 답안 위에 문항(문두)과 작성 조건·분량·형식·초과 응답이 한 줄에 하나씩 보인다. 서버 액션 모듈은 DB 를 부르므로 가짜로 바꾼다.
import { describe, it, expect, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('@/app/teacher/assignments/[setId]/actions', () => ({ confirmGrading: vi.fn(), reopenGrading: vi.fn(), requestRegrade: vi.fn(), regradeAi: vi.fn() }))
const { ReviewCard } = await import('@/app/teacher/assignments/[setId]/ReviewCard')
const { app } = await import('@/content/site')
const copy = app.classroom.review

const answer = { id: 'ans1', assignment_id: 'a1', item_no: 2, attempt: 1, body: 'Welcome to our library. You should whisper in the reading area.', source: 'student' as const, photo_path: null, entered_by: 'u1', saved_at: '2026-11-26T09:00:00Z', submitted_at: '2026-11-26T09:05:00Z' }
const grading = { id: 'g1', answer_id: 'ans1', academy_id: 'ac1', status: 'drafted' as const, ai_criteria: [{ name: '규칙 설명의 명료성', points: 3, max: 4, evidence: 'You should whisper', note: '' }], ai_score: 3, ai_strengths: ['규칙을 분명히 씀'], ai_improvements: ['목적을 덧붙이기'], model: 'claude', error: null, final_criteria: null, final_score: null, final_strengths: null, final_improvements: null, teacher_comment: null, adjust_note: null, confirmed_at: null, updated_at: '2026-11-26T09:06:00Z', regrade_requested: false }
const prompt = {
  stem: '자료 1~자료 3을 바탕으로, 처음 도서관을 이용하는 학생을 위한 영어 안내문을 쓰시오. [16점]',
  conditions: {
    items: [{ no: 1, text: '[내용] 응답 수와 사실을 함께 넣어 쓸 것 (4점)' }, { no: 4, text: '[형식] 40~60단어의 영어로 쓸 것 (4점)' }],
    length: '영어 40~60단어 한 문단', format: '도입 + 규칙 + 마무리', overflow_rule: '규칙을 네 가지 넘게 쓴 경우 앞의 네 가지만 채점합니다.',
  },
}
const item = (extra: object = {}) => ({ itemNo: 2, label: '논술형', points: 16, answer, grading, ...extra }) as unknown as Parameters<typeof ReviewCard>[0]['item']
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('ReviewCard — 문항 보기 (대표 2026-11-26)', () => {
  it('검수 대기 카드: 문항(문두)·조건·분량·형식·초과 응답이 학생 답안보다 먼저, 한 줄에 하나씩 보인다', () => {
    const t = text(renderToStaticMarkup(createElement(ReviewCard, { item: item({ prompt }) })))
    expect(t).toContain(copy.itemPrompt.heading)
    expect(t).toContain(prompt.stem)
    expect(t).toContain(`${copy.itemPrompt.conditionItem(1)} ${prompt.conditions.items[0].text}`)
    expect(t).toContain(`${copy.itemPrompt.conditionItem(4)} ${prompt.conditions.items[1].text}`)
    expect(t).toContain(`${copy.itemPrompt.length} ${prompt.conditions.length}`)
    expect(t).toContain(`${copy.itemPrompt.format} ${prompt.conditions.format}`)
    expect(t).toContain(`${copy.itemPrompt.overflow} ${prompt.conditions.overflow_rule}`)
    expect(t.indexOf(prompt.stem)).toBeLessThan(t.indexOf(answer.body))
    expect(t).toContain(copy.studentAnswer)
  })
  it('조건 문장이 없는 문항(서술형)·초과 응답 규칙이 없는 문항: 그 줄만 빠진다', () => {
    const t = text(renderToStaticMarkup(createElement(ReviewCard, { item: item({ prompt: { stem: prompt.stem, conditions: { items: [], length: '영어 두 문장', format: '완전한 문장 두 개', overflow_rule: null } } }) })))
    expect(t).toContain(prompt.stem)
    expect(t).not.toContain(copy.itemPrompt.conditionItem(1))
    expect(t).toContain(`${copy.itemPrompt.length} 영어 두 문장`)
    expect(t).not.toContain(`${copy.itemPrompt.overflow} `)
  })
  it('문항을 받지 못한 호출(옛 호출)은 전과 같이 그린다', () => {
    const t = text(renderToStaticMarkup(createElement(ReviewCard, { item: item() })))
    // "문항"이라는 글자는 "문항 점수"에도 있으므로 문두와 분량 줄이 없는 것으로 본다
    expect(t).not.toContain(prompt.stem)
    expect(t).not.toContain(`${copy.itemPrompt.length} `)
    expect(t).toContain(answer.body)
  })
})
