// 원장 퀴즈 O/X 표(QuizMatrix)를 서버 렌더로 확인한다(설계 2026-09-29 §4.1). 서버 액션 모듈은 DB 를 부르므로 가짜로 바꾼다.
import { describe, it, expect, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('@/app/teacher/assignments/[setId]/actions', () => ({ setQuizCell: vi.fn(), fillEmptyQuiz: vi.fn(), finalizeQuizLesson: vi.fn(), unfinalizeQuizLesson: vi.fn() }))
const { QuizMatrix } = await import('@/app/teacher/assignments/[setId]/QuizMatrix')
const { app } = await import('@/content/site')
const copy = app.classroom.review

const lessons = [{ no: 1, quizCount: 3, types: ['short', 'short', 'short'] as ('choice' | 'short')[] }, { no: 6, quizCount: 0, types: [] }]
const students = [{ assignmentId: 'a1', name: '김하늘', openLessons: 8 }, { assignmentId: 'a2', name: '이바다', openLessons: 8 }]
const row = (assignment_id: string, quiz_no: number, correct: boolean, source: 'student' | 'teacher') => ({ assignment_id, lesson_no: 1, quiz_no, response: source === 'teacher' ? '' : '답', correct, source })
const full = [row('a1', 1, true, 'student'), row('a1', 2, false, 'student'), row('a1', 3, true, 'teacher')]
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ')
const render = (p: Partial<Parameters<typeof QuizMatrix>[0]> = {}) => renderToStaticMarkup(createElement(QuizMatrix, { setId: 's1', lessons, students, responses: full, finalizations: [], finalizeAvailable: true, ...p }))

describe('QuizMatrix', () => {
  it('shows the cycle hint, the fill button, the finalise button and the students who still have empty cells', () => {
    const t = text(render())
    for (const h of copy.quizCell.hints) expect(t).toContain(h)
    expect(t).toContain(copy.fillEmpty)
    expect(t).toContain(copy.finalize.button)
    expect(t).toContain(copy.finalize.missingHeading)
    expect(t).toContain(copy.finalize.missingNote)
    expect(t.split(copy.finalize.missingHeading)[1]).toContain('이바다')
    expect(t.split(copy.finalize.missingHeading)[1]).not.toContain('김하늘')
    expect(t).toContain(copy.quizCell.paperMark)          // 원장이 넣은 칸 표시
    expect(t).not.toContain(copy.finalize.undo)
  })
  it('every cell is a button, empty ones included, and the finalise button is never disabled by empty cells', () => {
    const html = render()
    expect(html.split('aria-label="').length - 1).toBe(6)
    const finalizeButton = html.split('<button').find((b) => b.includes(`>${copy.finalize.button}<`))!
    expect(finalizeButton).not.toContain('disabled=""')
  })
  it('all students finalised → mint badge with the date and the undo link', () => {
    const fin = [{ assignment_id: 'a1', lesson_no: 1, finalized_at: '2026-09-29T03:00:00Z' }, { assignment_id: 'a2', lesson_no: 1, finalized_at: '2026-09-29T04:00:00Z' }]
    const t = text(render({ finalizations: fin }))
    expect(t).toContain(copy.finalize.done('2026-09-29'))
    expect(t).toContain(copy.finalize.undo)
  })
  it('one student un-finalised by an O/X change → the button comes back and that student is named', () => {
    const t = text(render({ finalizations: [{ assignment_id: 'a1', lesson_no: 1, finalized_at: '2026-09-29T03:00:00Z' }] }))
    expect(t).toContain(copy.finalize.pendingHeading)
    expect(t.split(copy.finalize.pendingHeading)[1]).toContain('이바다')
    expect(t).not.toContain(copy.finalize.undo)
  })
  it('migration 0014 not applied (finalizeAvailable false): the table still renders, the finalise block does not', () => {
    const t = text(render({ finalizeAvailable: false }))
    expect(t).toContain(copy.fillEmpty)
    expect(t).toContain('김하늘')
    expect(t).not.toContain(copy.finalize.button)
    expect(t).not.toContain(copy.finalize.missingHeading)
  })
})

// 대표 2026-10-12: AI 뜻 판정 — 맞음은 O 에 작은 AI 표시, 부분은 노란 칸 + "확인 필요"(이유는 칸 제목에), 차시 탭 옆에 확인 필요 개수
describe('QuizMatrix — AI 판정 표시 (대표 2026-10-12)', () => {
  const ai = (quiz_no: number, correct: boolean, verdict: '맞음' | '부분' | '틀림', reason: string) => ({ ...row('a1', quiz_no, correct, 'student'), ai_verdict: verdict, ai_reason: reason })
  // 대표 2026-11-05: 부분은 O 로 저장된다(correct true) — 그래도 노란 칸 + "확인 필요"는 ai_verdict 로만 정하므로 그대로 보인다
  const rows = [ai(1, true, '맞음', '같은 뜻의 다른 표현'), ai(2, true, '부분', '근거는 맞지만 목적이 빠짐'), row('a1', 3, false, 'student'), ...full.filter((r) => r.assignment_id !== 'a1')]
  it('맞음 칸에는 AI 표시, 부분 칸에는 확인 필요 표시와 노란색, 이유는 title 에', () => {
    const html = render({ responses: rows }); const t = text(html)
    expect(t).toContain(copy.quizCell.aiMark)
    expect(t).toContain(copy.quizCell.needsCheck)
    expect(html).toContain('bg-lemon-100')
    expect(html).toContain(copy.quizCell.aiTitle('답', '부분', '근거는 맞지만 목적이 빠짐').replace(/&/g, '&amp;'))
  })
  it('확인 필요 개수가 보이고, 부분이 없으면 개수 문구가 없다', () => {
    expect(text(render({ responses: rows }))).toContain(copy.quizCell.needsCheckCount(1))
    expect(text(render())).not.toContain(copy.quizCell.needsCheck)
  })
})

// 독립 검토 2026-10-12: 핵심어로 맞은 칸도 원장이 알아볼 수 있게 표시한다(핵심어 오탐을 눈으로 잡을 수 있게)
describe('QuizMatrix — 핵심어 일치 표시', () => {
  it('match_kind keyword 인 O 칸에는 핵심어 표시와 title 이 붙고, aria-label 에도 들어간다', () => {
    const rows = [{ ...row('a1', 1, true, 'student'), match_kind: 'keyword' as const }, ...full.filter((r) => !(r.assignment_id === 'a1' && r.quiz_no === 1))]
    const html = render({ responses: rows }); const t = text(html)
    expect(t).toContain(copy.quizCell.keywordMark)
    expect(html).toContain(copy.quizCell.keywordTitle('답'))
    expect(html).toContain(copy.quizCell.aria('김하늘', 1, `${copy.quizCell.labels.O} · ${copy.quizCell.keywordMark}`))
  })
})

// 대표 2026-11-26: "최종 확인하는 과정에서 문항이 안 보여서 어떤 문제인지 기억하기 어렵다", "태블릿으로 수업하는 교사도 많을 텐데 학생이 쓴 답을
// 보여 주는 방식이 좋지 않을까" — 쓴 답·AI 판정 이유는 칸의 title(마우스를 올려야 보임)에만 있었다. 표 아래에 문항별로 문제·조건·정답과
// 학생마다 쓴 답(글자)·O/X 단추·판정 이유를 한 줄에 하나씩 보여 준다. 단추는 표의 칸과 같은 것(누르면 같은 액션).
describe('QuizMatrix — 문항별 답 보기 (대표 2026-11-26)', () => {
  const by = copy.byQuestion
  const quizzes = [
    { q: '금지를 나타낼 때 동사원형 앞에 쓰는 영어 표현을 쓰시오.', answer: 'must not / do not' },
    { q: '자료 E에서 항목을 하나 골라 하면 안 되는 행동을 영어 한 문장으로 쓰시오.', condition: '주어로 시작하는 영어 한 문장으로 쓴다.', answer: 'You must not talk loudly.', answerIsExample: true },
    { q: '사실 한 문장과 규칙 한 문장을 이어서 쓰시오.', answer: 'Hajun did not know the rules.' },
  ]
  const withText = [{ ...lessons[0], quizzes }, lessons[1]]
  const r = (assignment_id: string, quiz_no: number, correct: boolean, response: string, extra: object = {}) => ({ assignment_id, lesson_no: 1, quiz_no, response, correct, source: 'student' as const, ...extra })
  const rows = [
    r('a1', 1, true, 'must not'),
    r('a1', 2, true, 'You must not run here.', { ai_verdict: '부분' as const, ai_reason: '금지 문장이지만 고른 항목과 이어지지 않음' }),
    r('a1', 3, true, 'Hajun is new. He should read the rules.', { match_kind: 'keyword' as const }),
    r('a2', 1, false, 'dont'),
    { assignment_id: 'a2', lesson_no: 1, quiz_no: 2, response: '', correct: true, source: 'teacher' as const },
  ]
  const html = () => render({ lessons: withText, responses: rows })
  const section = (h: string) => h.split(`>${by.heading}<`)[1] ?? ''

  it('문항마다 문제·조건(있을 때)·정답이 글자로 보인다 — 골라 쓰는 문항의 정답은 "예시"', () => {
    const t = text(section(html()))
    for (const [i, qz] of quizzes.entries()) { expect(t).toContain(`${by.quizNo(i + 1)} ${qz.q}`); expect(t).toContain(qz.answer) }
    expect(t).toContain(`${by.condition} ${quizzes[1].condition}`)
    expect(t.split(`${by.condition} `).length - 1).toBe(1)          // 조건이 없는 문항에는 조건 줄이 없다
    expect(t).toContain(`${by.answerExample} ${quizzes[1].answer}`)
    expect(t.split(by.answerExample).length - 1).toBe(1)
    expect(t).toContain(`${by.answer} ${quizzes[0].answer}`)
    expect(t).toContain(by.note)
  })

  it('학생이 쓴 답이 title 이 아니라 화면 글자로 보인다', () => {
    const t = text(section(html()))
    for (const x of ['must not', 'You must not run here.', 'Hajun is new. He should read the rules.', 'dont']) expect(t).toContain(`${by.response} ${x}`)
  })

  it('AI 판정 이유·핵심어 일치·종이로 푼 문제·답이 없는 칸도 글자로 알린다', () => {
    const t = text(section(html()))
    expect(t).toContain(by.aiReason('부분', '금지 문장이지만 고른 항목과 이어지지 않음'))
    expect(t).toContain(copy.quizCell.needsCheck)
    expect(t).toContain(by.keywordReason)
    expect(t).toContain(copy.quizCell.teacherEntered)   // a2 의 2번: 원장이 넣은 칸
    expect(t).toContain(by.noAnswer)                    // a2 의 3번: 줄이 없다
  })

  it('문항별 목록의 O/X 도 단추다 — 학생 × 문항마다 하나, 표의 칸과 같은 이름표', () => {
    const s = section(html())
    expect(s.split('aria-label="').length - 1).toBe(6)
    expect(s).toContain(copy.quizCell.aria('김하늘', 2, `${copy.quizCell.labels.O} · ${copy.quizCell.needsCheck}`))
    expect(s).toContain(copy.quizCell.aria('이바다', 1, copy.quizCell.labels.X))
  })

  it('아직 열지 않은 차시의 빈칸은 누를 수 없고 그 까닭을 적는다', () => {
    const s = section(render({ lessons: withText, responses: rows, students: [students[0], { ...students[1], openLessons: 0 }] }))
    expect(text(s)).toContain(copy.quizCell.notOpen)
    const closed = s.split('<button').find((b) => b.includes(copy.quizCell.aria('이바다', 3, copy.quizCell.labels.empty)))!
    expect(closed).toContain('disabled=""')
  })

  it('문항 글을 받지 못한 호출(옛 호출)에는 목록을 그리지 않는다', () => {
    expect(render()).not.toContain(by.heading)
  })
})
