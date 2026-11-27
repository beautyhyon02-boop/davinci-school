import { requireEssayPage } from '@/lib/auth/essay-access.server'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { loadAssignmentSnapshot } from '@/lib/classroom/snapshot'
import { OpenLessonsControl } from './OpenLessonsControl'
import { QuizMatrix } from './QuizMatrix'
import { ReviewCard } from './ReviewCard'
import { PaperScoreForm, type PaperRubric } from './PaperScoreForm'
import { canEnterPaperScore, hasUnsentDraft, isManualGrading } from '@/lib/classroom/manual'
import { sortScale } from '@/lib/studio/scale'
import { Badge } from '@/components/ui/Badge'
import { overallFor, gradeFor } from '@/lib/classroom/scoring'
import { itemLabels } from '@/lib/studio/assessment-structure'
import { loadFinalizations } from '@/lib/classroom/quiz-entry'
import { enrolledOnly } from '@/lib/students/withdraw'
import { followsQuizRoles } from '@/lib/classroom/quiz'
import { isOpenChoiceQuiz } from '@/lib/classroom/quiz-judge'
import { app } from '@/content/site'
import type { AssignmentRow, AnswerRow, GradingRow, QuizResponseRow } from '@/lib/classroom/types'

// regradeAi 는 AI 호출을 기다린다 — 기본 서버 액션 시간 제한(기본값이 짧음)보다 여유를 둔다.
export const maxDuration = 300

const copy = app.classroom.assign

// assignments.student_id → students(profile_id) 이지 profiles 로 곧장 이어지지 않으므로
// assignments→students 에는 FK 가 둘(student_id, academy 복합키)이라 !inner 만 쓰면 PostgREST 가 모호하다고 거부한다 — student_id FK 이름을 명시한다.
type Row = AssignmentRow & { students: { profile_id: string; enrolled: boolean; profiles: { name: string } | null } | null }

export default async function AssignmentSetPage({ params }: { params: Promise<{ setId: string }> }) {
  await requireEssayPage()
  const { setId } = await params
  const supabase = await createClient()
  const { data } = await supabase.from('assignments').select('*, students!assignments_student_id_fkey(profile_id, enrolled, profiles(name))').eq('item_set_id', setId).order('created_at')
  // 퇴원(enrolled=false)한 학생의 배정은 화면에서 뺀다(대표 2026-10-15) — 줄·기록은 남아 있다
  const rows = enrolledOnly((data ?? []) as unknown as Row[])
  if (rows.length === 0) notFound()
  const snapshot = await loadAssignmentSnapshot(supabase, setId, rows[0].item_set_version)
  if (!snapshot) notFound()
  const minOpen = Math.min(...rows.map((r) => r.open_lessons))

  // 추가 로드: 퀴즈 응답·답안은 배정 id 로, 채점은 답안 id 로 잇는다(빈 배열이면 두 번째 질의를 건너뛴다).
  const aids = rows.map((r) => r.id)
  // 최종 확인 표(마이그레이션 0014)가 아직 없으면 available=false — 최종 확인 칸만 빠지고 나머지 화면은 그대로다.
  const [{ data: quiz }, { data: answers }, finalizations] = await Promise.all([
    supabase.from('quiz_responses').select('*').in('assignment_id', aids),
    supabase.from('answers').select('*').in('assignment_id', aids).order('attempt'),
    loadFinalizations(supabase, aids),
  ])
  const answerRows = (answers ?? []) as AnswerRow[]
  const answerIds = answerRows.map((a) => a.id)
  const { data: gradings } = answerIds.length
    ? await supabase.from('gradings').select('*').in('answer_id', answerIds)
    : { data: [] as GradingRow[] }
  const quizRows = (quiz ?? []) as QuizResponseRow[]
  const gradingRows = (gradings ?? []) as GradingRow[]
  const items = snapshot.assessment?.items ?? []
  // 문항별 답 보기(대표 2026-11-26): 문제·조건·정답을 함께 넘긴다. 새 규칙(L-10)의 2·3번 가운데 학생이 스스로 골라 쓰는 문항은
  // 적힌 정답이 예시다(학생 제출 때의 AI 판정과 같은 기준 — submitQuiz).
  const lessonsMeta = snapshot.lessons.map((l) => {
    const quiz = l.formative_check.quiz
    const roles = followsQuizRoles(quiz)
    return {
      no: l.no, quizCount: quiz.length, types: quiz.map((q) => q.type),
      quizzes: quiz.map((q, i) => ({ q: q.q, condition: q.condition ?? null, answer: q.answer, answerIsExample: roles && i >= 1 && isOpenChoiceQuiz(q.q) })),
    }
  })
  const students = rows.map((r) => ({ assignmentId: r.id, name: r.students?.profiles?.name ?? '', openLessons: r.open_lessons }))

  return (
    <>
      <Link href="/teacher/assignments" className="text-sm text-mint-700 underline">{copy.detail.backToList}</Link>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-bold">{snapshot.cover.title}</h1>
        <Badge tone="gray">{snapshot.cover.subject}</Badge>
        <Badge tone="gray">{app.teacherItems.card.versionLabel(snapshot.cover.version)}</Badge>
      </div>
      <div className="mt-4"><OpenLessonsControl setId={setId} current={minOpen} maxLessons={snapshot.lessons.length} /></div>
      <div className="mt-6"><QuizMatrix setId={setId} lessons={lessonsMeta} students={students} responses={quizRows} finalizations={finalizations.rows} finalizeAvailable={finalizations.available} /></div>
      <h2 className="mt-8 text-lg font-bold">{app.classroom.review.answersHeading}</h2>
      <p className="mt-1 text-sm text-ink-500">{app.classroom.review.answersNote}</p>
      <div className="mt-3 space-y-6">
        {rows.map((r) => {
          const own = answerRows.filter((a) => a.assignment_id === r.id)
          const gradingOf = (a: AnswerRow | null) => (a ? gradingRows.find((g) => g.answer_id === a.id) ?? null : null)
          const latest = (itemNo: number) => own.filter((a) => a.item_no === itemNo).sort((x, y) => y.attempt - x.attempt)[0] ?? null
          const finals = items.map((_, i) => { const g = gradingOf(own.find((a) => a.item_no === i + 1 && a.attempt === 1) ?? null); return g?.status === 'confirmed' ? g.final_score : null })
          const overall = overallFor(items, finals)
          const grade = overall.complete && snapshot.assessment ? gradeFor(snapshot.assessment.grade_boundaries, overall.total) : null
          return (
            <section key={r.id}>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-bold">{r.students?.profiles?.name}</h3>
                <span className="text-sm text-ink-500">{grade ? app.classroom.review.overall(overall.total, overall.max, grade.grade, grade.band) : app.classroom.review.overallPending}</span>
              </div>
              {/* 학생별 차시 안내장(v2): 열린 차시마다. 서·논술형이 없는 차시도 퀴즈 참여로 안내장을 만든다. 안내장 틀이 없는 v1 판은 링크 없음 */}
              {snapshot.notice_plan && (
                <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-ink-500">{app.classroom.notice.cardHeading}</span>
                  {snapshot.lessons.filter((l) => l.no <= r.open_lessons).map((l) => (
                    <Link key={l.no} href={`/teacher/assignments/${setId}/notices/${r.id}/${l.no}`} className="text-mint-700 underline">{app.classroom.notice.cardLink(l.no)}</Link>
                  ))}
                </div>
              )}
              <div className="mt-2 grid gap-3 lg:grid-cols-2">
                {items.map((it, i) => {
                  const a = latest(i + 1)
                  const first = own.find((x) => x.item_no === i + 1 && x.attempt === 1) ?? null
                  const prev = a?.attempt === 2 ? { score: gradingOf(first)?.final_score ?? null } : undefined
                  const grading = gradingOf(a)
                  // 채점 실행기·확정·다시 고치기는 모두 updated_at 을 새로 찍는다 — key 가 바뀌면 카드를 새로 마운트한다(ReviewCard 의 useEffect 와 이중 안전장치).
                  const cardKey = `${i}-${grading?.id ?? 'none'}-${grading?.updated_at ?? ''}-${grading?.status ?? ''}-${grading?.model ?? ''}`
                  const label = itemLabels(items)[i]
                  // 종이 답안 점수 입력(설계 2026-09-29 §4.2): 제출된 1회차 답안이 없는 문항에만. 클라이언트로는 요소 이름·만점·척도만 넘긴다.
                  const rubric: PaperRubric = it.rubric.criteria.map((c) => ({ name: c.name, max: c.max, scale: sortScale(c.scale).map((s) => ({ points: s.points, descriptor: s.descriptor })) }))
                  if (canEnterPaperScore(first, !!gradingOf(first))) {
                    return <PaperScoreForm key={`paper-${i}`} assignmentId={r.id} itemNo={i + 1} label={label} points={it.points} rubric={rubric} draftWarning={hasUnsentDraft(first)} />
                  }
                  // 다시 고치기로 확정을 푼 종이 답안 점수는 같은 입력 칸으로 고친다(AI 초안이 없어 검수 카드의 AI 단추가 뜻이 없다)
                  if (a && a.attempt === 1 && grading && isManualGrading(grading) && grading.status === 'drafted') {
                    return <PaperScoreForm key={`paper-edit-${cardKey}`} assignmentId={r.id} itemNo={i + 1} label={label} points={it.points} rubric={rubric}
                      edit={{ gradingId: grading.id, points: rubric.map((c, k) => grading.final_criteria?.[k]?.points ?? 0), comment: grading.teacher_comment ?? '' }} />
                  }
                  // 문항 보기(대표 2026-11-26): 문두와 조건 문장·분량·형식·초과 응답 — 동사·배점·분류 같은 나머지 칸은 넘기지 않는다
                  const prompt = { stem: it.stem, conditions: { items: it.conditions.items.map((c) => ({ no: c.no, text: c.text })), length: it.conditions.length, format: it.conditions.format, overflow_rule: it.conditions.overflow_rule ?? null } }
                  return <ReviewCard key={cardKey} item={{ itemNo: i + 1, label, points: it.points, answer: a, grading, prev, prompt }} />
                })}
              </div>
            </section>
          )
        })}
      </div>
    </>
  )
}
