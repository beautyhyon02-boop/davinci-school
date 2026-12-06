import { rulesFor } from './rules/index'
import { levelsBlock } from '@/lib/reference/levels'
import { exemplarsBlock, exemplarsBlockFull } from '@/lib/reference/exemplars'
import { NOTICE_DISCLAIMER, type Stage } from '@/lib/studio/schemas'
import { SET_ITEM_COUNT, SET_TOTAL, SHORT_POINTS, ESSAY_POINTS, SHORT_TOTAL, SHORT_CRITERIA, ESSAY_CRITERIA, CRITERION_MAX, TEACHING_LESSONS, ASSESSMENT_SESSION } from '@/lib/studio/assessment-structure'
import { SHORT_EXEMPLAR_STEPS, POINTS_SUM, ASSUMED_SHORT_RANGE, ITEM_NO_RANGE, SESSION_STEPS, SET_KINDS } from '@/lib/studio/structure-text'
import { gradeLabel, standardCodePrefixes } from '@/lib/studio/level-map'
import { nextSetMaterialLetter } from '@/lib/studio/shared-selection'
import { COMPETENCY_GLOSS } from '@/lib/studio/competency'
import { referenceUnitBlock, referenceUnitShort } from './reference-units'
import { gradeUnitBlock } from '@/lib/studio/grade-units'
import { selectedLanguageForms, languageFormsBlock, taughtFormNames, type LanguageForm, type TaughtForms } from '@/lib/studio/language-forms'

export type Ctx = {
  /** grade null = 학년 지정 안 함 → 학교급 학년군 전체(대표 결정 2026-09-26, lib/studio/level-map.ts gradeLabel) */
  theme: { title: string; level: string; grade: number | null; subjects: string[] }
  subject: string
  standards: { code: string; text: string }[]
  prior: Record<string, unknown>
  /** 단원명(선택) — 예시 은행에서 같은 단원 예시를 고를 때만 쓴다. */
  unit?: string | null
  /**
   * 대주제 공동 자료 **전체**의 ID(선택하지 않은 것 포함, 대표 결정 2026-09-28). 세트 자료 ID를 이 전체의 마지막 글자 다음부터
   * 잇게 하는 데만 쓴다(4단계 sharedMaterialLettering, 3단계 lessonLettering) — 자료 내용은 prior.shared_materials(이 세트가 고른 것만)로만 들어간다.
   * 자동 검사(stages.ts staticCheck → checks.ts CheckCtx.themeMaterialIds)도 같은 값으로 체크하지 않은 공동 자료의 글자를 짚는다.
   */
  themeMaterialIds?: string[]
  /**
   * 같은 학교급의 다른 영어 세트에서 본사가 이미 정한 목표 언어 형식(영어 세트만, 2026-11-17 — repo.ts loadContext 가 taught-forms.ts 로 읽는다).
   * 2단계 생성·검토에만 쓴다: 이 형식과 겹치지 않는 후보를 내게 한다(S-영-11). 없거나 비었으면 프롬프트는 글자 그대로다.
   */
  taughtLanguageForms?: TaughtForms[]
}

/**
 * 학교급·학년 줄. 학년이 있으면 지금까지와 같은 "중학교 1학년 (모든 내용은 이 학년 수준)",
 * 없으면 "중학교(1~3학년군)" — 2022 개정 성취기준은 학년군 단위라 학년 하나에 묶지 않는다(대표 2026-09-26).
 */
function levelLine(ctx: Ctx): string {
  const label = gradeLabel(ctx.theme.level, ctx.theme.grade)
  return ctx.theme.grade == null
    ? `학교급·학년: ${label} — 학년을 하나로 정하지 않았다(성취기준은 학년군 단위). 모든 내용은 이 학교급 학년군 수준`
    : `학교급·학년: ${label} (모든 내용은 이 학년 수준)`
}

/** 1단계(성취기준 적합성)에 붙이는 학교급 코드 안내 — 적합성은 학교급(코드 접두)과 대주제로만 본다. */
function schoolCodeNote(ctx: Ctx): string {
  const prefixes = standardCodePrefixes(ctx.theme.level, ctx.theme.grade)
  if (prefixes.length === 0) return ''
  return `\n\n이 대주제의 학교급 성취기준 코드: ${prefixes.map((p) => `${p}…]`).join(' · ')} (${gradeLabel(ctx.theme.level, null)}) — 코드가 이 접두로 시작하면 학교급이 맞다.`
}

function header(ctx: Ctx) {
  return [
    `대주제: ${ctx.theme.title}`,
    levelLine(ctx),
    ...(ctx.theme.subjects.length > 0 ? [`참여 과목: ${ctx.theme.subjects.join(', ')}`] : []),
    ...(ctx.subject ? [`과목: ${ctx.subject}`] : []),
    // 0단계(대주제 소개)는 성취기준을 고르기 전이다 — 빈 '성취기준(원문)' 머리말을 두면 검토 AI가 원문이 없다고 반려한다
    ...(ctx.standards.length > 0 ? ['성취기준(원문, 절대 변형 금지):', ...ctx.standards.map((s) => `${s.code} ${s.text}`)] : []),
  ].join('\n')
}

// 세트 구조(대표 2026-09-26) — 숫자는 assessment-structure.ts 한 곳에서 온다
const SESSION_T = ASSESSMENT_SESSION.time_budget
const [SHORT_STEP, ESSAY_STEP] = ASSESSMENT_SESSION.steps
const SESSION_TEXT = `단원 평가 차시(kind "assessment", 마지막 번호, topic "${ASSESSMENT_SESSION.topic}"): 마지막 교수 차시 뒤에 ${SET_KINDS}을 함께 본다 — standards는 두 문항이 평가하는 성취기준 1~2개, time_budget 도입 ${SESSION_T.intro_min}·전개 ${SESSION_T.main_min}·정리 ${SESSION_T.wrapup_min}(평가 안내·답안 점검), flow.main은 [${SHORT_STEP.step_label} ${SHORT_STEP.minutes}분, ${ESSAY_STEP.step_label} ${ESSAY_STEP.minutes}분], formative_check.quiz는 빈 배열, teacher_script.questions·worksheet.tasks·worksheet.self_check는 빈 배열로 둘 수 있다, caution_notes(시간 안내·답안 방식 안내), materials_used(두 문항이 쓰는 자료 ID), assessment ["서술형", "논술형"], mergeable_with null`

const TASKS: Record<Stage, string> = {
  0: '대주제 소개문(3~4문장)과 참여 과목별로 이 대주제와 연결할 수 있는 수업 아이디어를 한 줄씩 제안하라. 아이디어는 한 줄 스케치이며 위 학교급·학년 수준(학년을 정하지 않았으면 그 학교급 학년군 전체)의 교육과정 범위 안에서만 제안한다; 자료·출처·채점은 여기서 다루지 않는다. 소개문은 결론이나 정답을 미리 말하지 않는다.',
  1: '주어진 성취기준이 이 대주제와 학교급에 적합한지 판단하고, 부적합한 것이 있으면 이유와 함께 표시하라. 학교급 적합성은 성취기준 코드로만 본다 — 코드가 이 학교급 접두(중학교 [9…], 초등학교 [4…]·[6…])로 시작하면 적합하다. 2022 개정 성취기준은 학년군 단위이므로 학년군 안에서 몇 학년에 배우는 내용인지는 따지지 않는다. 대주제 적합성은 이 대주제 상황으로 그 성취기준을 수업할 수 있는지를 본다.',
  2: '재구조화 표(standards: 성취기준마다 통합/재조정/유지, original_text는 원문 그대로, reconstructed_text는 원문의 서술어를 살린 자연스러운 한 문장으로 쓴다 — 유지는 original_text와 같아도 되고, 통합·재조정은 묶거나 다듬은 문장을 "~을 ~하고, ~하여 ~할 수 있다" 꼴로 쓰며, "가지고"·"~하는 것을 해서"·"~을 할 수 있다(명사 + 을 하다)"처럼 틀에 끼워 맞춘 말투는 쓰지 않는다(L-02; 소리 내어 읽어 한 번에 뜻이 들어오는 문장), reason 태그, merged_with(재구조화 유형이 통합이면 함께 묶은 다른 성취기준 코드 배열, 그 외는 빈 배열), learning_elements; reconstructed_text는 original_text와 merged_with 성취기준 원문에 있는 어휘만 쓴다)와 세트 통합 문장 1개(reconstruction, 같은 방식의 자연스러운 한 문장 — 세트 성취기준 원문에 있는 어휘만 쓰고, 길면 쉼표로 두세 마디로 끊는다), 학습 목표 3~5개(각각 axis=지식·이해/과정·기능/가치·태도, 세 축 모두 1개 이상), 세트 핵심질문 후보 2~3개를 만들어라. 재구성 문장 두 가지(성취기준마다의 reconstructed_text와 통합 문장 reconstruction)는 모두 성취기준 원문의 낱말과 문법 기능어(조사·어미, 할 수 있다·위해·통해 같은 말)만 쓴다 — 위 대주제의 상황(학교 축제·일회용품처럼 대주제 제목에 나오는 낱말, 안내문·도표의 구체적인 주제)은 재구성 문장에 쓰지 않고, 학습 목표(learning_goals)·세트 핵심질문 후보와 3단계 차시에서만 쓴다. 위에 준 C 문장(도달점)보다 좁아지거나 다른 활동을 가리키지 않게 한다. level_anchor는 빈 배열로 둔다(서버가 채운다). 세트 핵심질문 후보는 핵심질문 6단계로 뽑는다(대표 연수 2기, L-04): ① 재구성 문장에서 핵심 기능어(설명·비교·추론·주장·감상·파악·적용 — 학생이 실제로 무엇을 판단·해석·추론·비교·설명·주장해야 하는지)를 찾고 ② 재구성 문장으로 학생이 무엇을 읽고 무엇을 근거로 무엇을 해야 하는지 선명하게 하고 ③ 수업이 끝난 뒤 학생에게 남아야 할 핵심 이해를 한 문장으로 잡고 ④ 그 핵심 이해를 질문형으로 바꾼다 — 핵심질문은 두 축을 한 질문에 묶는다: "무엇인가?"(이 현상은 무엇인가·두 대상은 무엇이 같고 다른가·화자나 필자의 의도는 무엇인가·이 자료의 핵심 내용은 무엇인가)와 "어떻게 알 수 있는가?"(어떤 원리로 설명할 수 있는가·어떤 기준으로 비교할 수 있는가·그렇게 판단할 수 있는 단서는 무엇인가·어떤 정보가 이를 가장 잘 보여 주는가); 기능어가 주장이면 입장 + 근거("나는 어떤 입장을 취할 것이며, 그 입장을 뒷받침하는 근거는 무엇인가"), 감상이면 인상 + 근거("어떤 점이 인상적이며, 어떤 표현이 그런 느낌을 만들었는가")로 묶는다 ⑤ 수업 전체를 끌고 갈 수 있는지 점검한다 — 자료를 바꿔도(대화문·안내문·표·그래프 등) 반복해서 쓸 수 있고, 차시 활동으로도 쓰이고, 마지막 단원 평가 문항으로 이어져야 한다(한 문제에서만 쓰고 버릴 질문이면 약하다; 대주제 상황은 질문의 맥락으로 쓰되 질문의 뼈대가 특정 자료 하나에 묶이지 않게) ⑥ 문항과 구분한다 — 핵심질문은 문항 문장이 아니다: 자료 지시("다음 자료를 읽고"·"자료 B의")와 응답 방식("쓰시오"·"서술하시오"·분량·조건)을 붙이지 않는다(그것은 5단계 문항에 붙는다). 공개 예시 단원 수준의 재구성 해설을 함께 적는다(교육청 재구성 예시 자료집, L-14~L-17): 성취기준마다 reason_note 1~2문장(통합이면 중심 코드와 매개 요소, 유지면 유지 이유 — L-14); learning_elements는 문장 앞에 [지식]/[기능]을 붙여 나누고 선수 학습이 분명하면 prerequisites 1~3개(L-15); scope_note 1~3줄에 이 세트가 다루는 범위·다루지 않는 범위·범위를 가르는 용어의 뜻을 적되 성취기준 문장 자체는 좁히지 않는다(L-16); criteria_draft에 단원 평가의 핵심 평가 요소 초안 3~4개를 5단계 채점 요소 이름과 같은 꼴의 짧은 명사구("자료 정리의 정확성"처럼 — "~하기" 문장이 아니다)로 과정 순서대로 적는다(L-17 — 3단계 criteria_focus와 5단계 채점 요소 이름에 이 이름이 글자 그대로 들어가고, 세트 구조에 필요한 요소 이름은 거기서 더 둔다).',
  3: `unit_plan(set_title, set_key_question, lesson_map(모든 차시, 단원 평가 차시 포함; 교수 차시마다 criteria_focus = 그 차시가 길러 주는 단원 평가 채점 요소 이름 — 2단계 criteria_draft의 이름은 글자 그대로 넣고 세트 구조(서술형·논술형의 요소 수)에 필요한 이름은 더 둘 수 있다, L-17),assessment_plan: formative·summative_placement ${SET_ITEM_COUNT}건(서술형 → 논술형, 두 건 모두 단원 평가 차시 번호)·rubric_note 상/중/하)과 lessons를 설계하라: 교수 차시 ${TEACHING_LESSONS.min}~${TEACHING_LESSONS.max}개(보통 ${TEACHING_LESSONS.max}개) + 마지막 교수 차시 뒤 단원 평가 차시 1개. 교수 차시(kind "teaching"): 담당 성취기준 1~2개, topic, 차시 핵심질문, goal, time_budget(도입 10·전개 40·정리 10, 합 60), flow(intro 불릿, main 소단계 2~4개에 minutes 합 = 전개 시간 — 전개 활동은 C(도달점)를 목표로 하고 A~B 학생용 확장 활동 1개(발문 또는 활동지 도전 과제)를 포함한다, wrapup 불릿), teacher_script.questions 발문 2~4개(prompt·expected_answer·if_stuck — 발문은 자료 관찰 → 추론 → 종합·판단의 사다리로 잇고 "빈칸에 들어갈 낱말은?" 꼴 확인은 퀴즈 1번(핵심 지식)으로 보내며, if_stuck은 발문마다 다르게 그 발문에 필요한 자료의 어느 부분·어떤 비교를 보라고 적는다, L-18), materials_used(자료 ID 대문자 한 글자만), materials_needed(준비물), caution_notes(오개념 1개 이상), worksheet(tasks 2~5개: 기본·표준·도전 각 1개 이상, tier·level_ref·answer_space·expected; self_check 1~3 — 과제는 발문 문장을 복사하지 않고 같은 자료 위에서 용어 확인 → 자료에서 사실 적기 → 판단·비교 + 이유로 인지 수준을 올리며, 과제 끝에 답·수치·결론 없는 질문형 활동 도움말과 하 지원·상 확장을 한 줄씩 붙일 수 있다; 결함 찾기 과제(일부러 틀린 풀이·문단을 넣고 찾아 고치게)는 교수 차시 활동지에서만 flaw_check: true로 두고 결함이 무엇인지 expected에 적는다 — 평가 문항·세트 자료에는 넣지 않는다, L-19), feedback_plan(교수 차시마다: who 개별/모둠/전체, how = 이 차시 퀴즈·활동지에서 확인할 것(다음 차시의 전제 1개)과 틀린 학생에게 다음 차시 전 줄 피드백 한두 줄, sentence_frame = 이전 수행 대비 자기참조 문장 틀, L-20), 마지막 교수 차시는 전개 소단계 하나(짧게)를 "단원 평가에서 보는 것"에 써 채점 요소 이름·조건의 종류·산출물의 요소와 가짓수를 보여 주고(배점·만점은 5단계가 정하므로 말하지 않는다) lessons[].self_check(차시 수준 — 활동지의 worksheet.self_check와 다른 칸)에 요소마다 "나는 ~했다" 자기 점검 문장 3~5개를 요소 이름만으로 적는다(척도 서술·답·결론은 보여 주지 않는다, L-21),formative_check.quiz(마지막 교수 차시 포함 모든 교수 차시에 정확히 3문항, 모두 단답형: type "short"·choices null — 학생이 낱말·수치·짧은 구·한 문장을 직접 쓰는 문항이고 선택지·"다음 중 알맞은 것은" 꼴 객관식은 쓰지 않는다; answer는 그 낱말·수치·짧은 구·한 문장(분수는 "/"로 쓰지 않는다) — answer는 받아들일 표기를 " / "로 2~4개 적고(영어는 관사·대소문자 말고 다른 표현·동의 구, 한국어는 어순·조사·축약이 다른 꼴), keywords에는 정답에 꼭 들어가야 할 핵심어 1~3개를 적는다(L-22; 정답이 숫자·범위뿐이면 keywords는 비워 두고, 문장으로 답하는 2·3번은 비워도 된다 — 조건과 partial_note를 기준으로 AI 뜻 판정이 본다), 정답이 구·문장인 문항에는 condition(답 조건 한 줄: 답의 꼴·반드시 담을 것·가짓수 — 답·수치·결론·글자 수는 쓰지 않는다; 낱말·숫자 정답은 생략)을 붙인다(L-23), explanation은 학생이 제출 뒤에 읽는 글이라 정답의 근거를 그 차시에 배운 말로 한두 줄 적고("~하는지 본다" 같은 평가자의 말은 쓰지 않는다) 2·3번에는 partial_note(교사용 — 부분 답이 되는 경우 한 줄: 핵심 수행은 했으나 근거·조건 하나가 빠진 답의 모습; 값·결론이 틀린 답은 부분이 아니라 틀림이다)를 붙인다(L-25); 퀴즈는 그 차시 성취기준의 기능어를 학생이 실제로 해 보는 작은 수행이라 문항의 지시어를 그 기능어와 맞추고, 세 문항은 자리마다 역할이 다르며 level_ref를 자리 순서대로 붙인다 — 1번 "D~E" 핵심 지식(그 차시에 배워 학생이 활동지·단원 평가에서 실제로 쓰게 되는 개념·표현·값을 낱말·수로; 학생의 글·풀이에 쓰이지 않는 이름을 외워 대게 하지 않는다), 2번 "C" 과목답게 해 보기(배운 기능을 과목의 말로 직접 — 과목 규칙의 퀴즈 줄을 따른다), 3번 "B" 단원 평가 디딤돌(그 차시의 채점 요소 하나를 한 문장·한 구로 작게 해 본다) — 2번과 3번은 그 차시 lesson_map.criteria_focus의 채점 요소 이름 하나를 criteria_ref에 글자 그대로 적는다(요소가 둘이면 나누어 맡고, 하나면 둘 다 그 요소)(L-10); 2·3번은 자료(글·표·그래프·문구)를 읽어야 답할 수 있게 내되 답이 자료에 그대로 적혀 있거나 단서가 없어 짐작해야 하는 문항은 쓰지 않고, 자료의 한 칸·한 문장을 옮기면 답이 되는 문항도 쓰지 않으며 고르기·견주기·바꾸기·잇기처럼 학생이 스스로 정하거나 만들어 내는 일을 넣는다(식을 세워 값을 구하기·규칙을 찾아 예측하기도 같다). 학생이 자료에서 스스로 고르게 하는 문항은 문항에 "골라"라고 분명히 쓴다 — 채점이 그런 문항의 정답 표기를 예시로 본다. 까닭·판단은 배운 개념이나 자료의 수치·사례가 단서가 될 때만 물으며, 수업에서 다루지 않은 새 상황은 쓰지 않는다(L-24); 문항마다 competency(역량)를 정확히 하나 붙인다 — ${COMPETENCY_GLOSS} 가운데 그 문항이 실제로 보는 것 하나(C-40; 세트의 퀴즈 전체가 내용이 허락하는 만큼 여러 역량에 걸치게 하되 억지로 맞추지 않는다); 발문·활동지에서 이미 물은 문항을 그대로 되풀이하거나 자료·대본에 적힌 문장을 옮겨 적으면 답이 되는 문항은 쓰지 않는다(1번도 낱말을 묻되 문장 베끼기는 안 된다); 퀴즈 정답(구·문장)은 그 차시의 전개·발문(예상 답 포함)·활동지 문장에 그대로 적혀 있지 않아야 하고(1번 핵심 지식이 가르친 낱말·표현을 묻는 것은 예외), 2·3번은 활동지가 이미 쓰게 한 문장·풀이를 그대로 다시 묻지 않고 같은 기능을 다른 문장·다른 수치로 해 보게 한다 — 활동지와 퀴즈는 서로 다른 것을 확인한다(L-13); 퀴즈·활동지 과제에 글자 수·낱말 수로 답을 좁히는 단서("두 글자로 쓰시오")를 두지 않는다(C-42)), assessment는 빈 배열, mergeable_with·merge_note. ${SESSION_TEXT}. 단원 평가에서 채점할 표현·기능은 교수 차시의 활동·발문·활동지에 반드시 포함한다(C-39 — 5단계 채점 요소는 교수 차시에서 가르친 것만 평가한다). 차시의 materials_used에는 이 과목 수업에 꼭 필요한 자료만 적는다. 대주제 공유 자료는 이 과목 활동에 필요한 것만(보통 0~2개) 고르고, 그 밖의 자료는 4단계에서 이 과목 전용으로 만들 자료 ID(대주제 공유 자료 전체 다음 글자부터)를 미리 정해 적는다. 단원 평가 차시의 materials_used는 5단계 문항이 쓸 자료와 같아야 한다(비워 두면 5단계 뒤 자동으로 채운다).`,
  4: '차시와 문항에 필요한 가상 자료를 만들어라. 표는 열·행으로, 설명글은 본문으로. 읽기용으로 완성된 그래프를 주는 자료만 kind를 "chart"로 하고 table에 그 값을 담는다(화면·인쇄가 그 값으로 그래프를 그린다) — 학생이 직접 그릴 히스토그램·상대도수의 원자료는 kind "table"로 둔다(표 자료에는 그래프가 그려지지 않는다). 수치는 합계와 비율이 맞아야 한다. 공유 자료가 주어지면 그 수치를 그대로 쓴다. 자료는 원자료만 담는다(role="raw") — 학생이 문항에서 만들어야 할 결과(정리된 도수분포표·계산된 상대도수·평균·결론 문장)를 body나 표에 미리 적지 않는다. 배경 설명글은 role="context". 지어내는 자료(가상 집계·설문·사례·인터뷰·안내문)는 source.kind "자작", attribution null, ai_assisted false — 학교·도시·단체·사람 이름은 지어내고 실제 지명·단체·실존 인물은 쓰지 않는다; 실제 세상의 통계·수치를 담는 자료만 공개 자료에서 가져와 source.kind "공개"와 attribution(기관·자료명·연도)을 적고, 확신이 없는 수치는 적지 않는다(수치 없이 구조·흐름만 보여 주는 도식으로)(C-41). 표는 5~25행·열 6개 이하. 자료 제목에는 자작·가상·본사·공개 자료 같은 출처 표기를 쓰지 않는다(출처는 source 필드에만). 세트 자료는 문항·차시가 실제로 쓰는 2~4개만 만든다(실제 서논술 문항은 자료 2~4개를 쓴다 — 어느 문항·차시도 쓰지 않는 자료는 게시 판에서 빠진다); 공유 자료는 이 과목 문항이 인용할 것만 materials_used에 넣고 나머지는 쓰지 않는다. 자료 안의 지시·사실은 서로 모순되지 않아야 한다(예: "자기 컵을 가져오라"고 한 뒤 "그 컵을 반납하라"고 하면 안 됨 — 빌린 컵을 반납하는지, 가져온 컵은 가져가는지 분명히). 영어 자료는 지시 대상(your cup/the borrowed cup)이 분명한 어휘를 골라 쓴다. 자료를 만들기 전에 형식보다 사고를 먼저 정한다(대표 연수 2기, C-33): "어떤 형식이 좋을까?"보다 "학생이 이 자료로 무슨 사고를 해야 하지?"를 먼저 묻고, 재구성 문장·핵심질문·그 자료를 쓰는 차시의 기능어 → 학생이 붙잡을 핵심 단서 → 최종 답안의 방향을 정한 뒤 기능어에 맞는 유형을 고른다 — 추론형: 짧은 대화문·메시지·안내문·광고문·이메일·짧은 글; 주장형: 서로 다른 입장이 드러나는 짧은 자료 2개·통계 사례·찬반 상황 자료; 비교형: 두 대상 소개문·표·그래프·설명글 2개; 파악형: 연표·사료·기사·요약문·개념도·설명문; 이해·적용형: 실험 결과·생활 사례·그림·도식·조건 제시문. 주제는 학생에게 친숙하게, 글은 너무 노골적이지도(답이 그대로 드러남) 너무 모호하지도(단서가 없음) 않게 쓰고, 학생이 근거로 삼을 단서(의도·목적을 드러내는 표현·어조·반복·상황 맥락, 비교 기준, 수치)를 자료 안에 둔다.',
  5: `문항 카드 ${SET_ITEM_COUNT}장을 만들어라: 서술형 1개(${SHORT_POINTS}점, 문두 끝 "[${SHORT_POINTS}점]") → 논술형 1개(${ESSAY_POINTS}점, "[${ESSAY_POINTS}점]") 순서. 위 참고 예시의 문장·수치는 옮기지 않는다. 형식 틀(두 문항 모두 자료집 문항 한 건과 같은 모양·순서로 채운다): 성취기준 → 평가 요소(evaluation_elements, "~하기") → 문항(stem: <자료 n>을 소개하는 전제문 → 문두 바로 아래 <자료 1>·<자료 2> 상자 → 발문 → [N점]) → 조건(conditions: 서술형은 items 없이 분량·형식·답안 방식만, 논술형은 지침 2~4개) → 채점 기준표(rubric: 요소 × 척도 0점~만점, 단계마다 수행 특성 descriptor + 총체적 상/중/하) → 예시답안(exemplar_answers: 점수 단계별) → 채점 시 유의점(rubric.notes). 위 "예시 문항 전체" 2건(서술형 1·논술형 1)이 기대하는 밀도다 — 문두 길이(전제문 + 발문), 조건 문장의 말투, 척도 descriptor를 단계마다 학생이 무엇을 했고 무엇이 빠졌는지로 적는 방식, 예시답안 길이를 보고 적어도 그만큼 채운다. 형식과 밀도를 따르되 문장·수치는 옮기지 않는다; 예시의 요소 수·배점·조건 개수·조건 내용(풀이 힌트가 든 조건 등)이 이 과제의 규칙과 다르면 이 과제의 규칙을 따른다. 각 카드: lesson_no(두 문항 모두 3단계 unit_plan.assessment_plan.summative_placement의 단원 평가 차시 번호를 그대로 옮긴다), evaluation_elements("~하기" 1~3개), situation(논술형은 role·audience·purpose·product 필수, 서술형은 null; role·audience는 대주제·자료에 나오는 사람만 쓴다 — 학생회·부스를 찾는 학생·교사·학부모처럼 대주제 소개나 자료에 등장하는 사람, 대주제·자료에 없는 인물을 새로 만들지 않는다), materials_used(자료 ID를 문두가 쓰는 순서대로, 원자료 1개 이상; 공유 자료는 이 문항이 실제로 인용하는 것만 넣는다 — 세트 자료와 합쳐 2~4개), stem(<자료 n>을 소개하는 전제문 + 발문 + [N점]; 자료에서 골라 쓰게 하는 발문은 무엇을 고르는지 구체적으로 적는다 — 어느 자료에서 어떤 항목(사실·품목·수치 등)을 몇 개 고르는지, 예: "<자료 1>에서 사실 한 가지, <자료 2>에서 품목 한 가지와 그 수치"; "각각 한 가지씩 골라"처럼 무엇을 고르는지 막연한 표현 금지; 문두의 "<조건>에 맞게"는 조건(items)이 있는 논술형에만 쓴다), conditions(조건은 지침만 — 풀이 힌트 금지(C-32): 서술형은 conditions.items를 빈 배열로 두고 length·format·answer_mode만 채운다, 논술형은 items 2~4개로 답안이 지켜야 할 제약만 쓴다(입장 정하기·근거 개수·인용할 자료·형식·분량·초과 응답 규칙) — 계산식·공식, 계산에 딸린 반올림 지시, "먼저 ~하고 다음에 ~한다" 같은 풀이 순서, 답이 되는 자료 수치, 결론은 조건에 쓰지 않는다(수업을 이해하지 못한 학생이 조건만 따라 답을 만들 수 있으면 안 된다); 문두·조건에 글자 수·낱말 수로 답을 좁히는 단서("두 글자로 쓰시오")를 두지 않는다 — 분량 지침(자 내외·문장 수)은 그대로 쓴다(C-42); items마다 no·text(필요한 조건만 끝에 부분배점 소괄호 병기)·verb(동사 원형)·points·category 내용/형식; length는 셀 수 있는 분량("제한 없음" 금지, 영어는 단어 수); format은 표/문장/문단·종결어미·단위; answer_mode: 표·그래프·수식 작성은 "paper"(세트당 최대 1개), 글은 "screen"; overflow_rule), rubric(criteria: 서술형은 ${SHORT_CRITERIA.min}~${SHORT_CRITERIA.max}요소로 max 합 ${SHORT_POINTS}(요소마다 max ${CRITERION_MAX} 이하), 논술형은 정확히 ${ESSAY_CRITERIA.count}요소 × max ${ESSAY_CRITERIA.max}, 요소마다 axis와 condition_nos(모든 조건이 어느 요소엔가 대응; 서술형 요소와 조건을 가리키지 않는 요소는 빈 배열)와 taught_in(그 요소가 평가하는 내용·표현·기능을 가르친 교수 차시 번호 배열 — 3단계 lessons 가운데 그 내용·표현·기능이 전개 활동·발문·활동지에 실제로 나오는 교수 차시만 적고 단원 평가 차시 번호는 적지 않는다; 어느 교수 차시에서도 다루지 않은 표현·기능(예: 차시에서 가르치지 않은 비교급·최상급 표현의 사용)은 채점 요소로 넣지 않는다, C-39)과 competency(역량 정확히 하나 — ${COMPETENCY_GLOSS} 가운데 그 요소가 실제로 보는 것; axis와 따로 고른다; 두 문항의 요소와 3단계 퀴즈를 합쳐 내용이 허락하는 만큼 여러 역량에 걸치게 하되 억지로 맞추지 않는다, C-40), scale은 0점부터 오름차순(0, 1, …, max)으로 정수마다 descriptor(관찰 가능한 표현, 0점은 무응답/시도 구분, 인접 단계가 부사만 다르면 안 됨)·example; holistic은 두 문항 모두 상/중/하(답안 전체의 모습, 요소별 점수와 어긋나지 않게 — 하는 0점 답안까지 포함, C-15); notes 1~4줄), exemplar_answers(서술형: 0점을 뺀 총점 단계마다 1개(1~${SHORT_POINTS}점 각 1개: ${SHORT_EXEMPLAR_STEPS}), 논술형: 상/중/하 각 1개; points·scores·text·rationale; 논술형 예시답안마다 assumed_short_points(이 예시가 전제하는 서술형 문항 점수 0~${SHORT_TOTAL}; 상/중/하 밴드가 등급표와 맞도록 고른다), 서술형 예시답안은 assumed_short_points=null), level_map(A~E 예상 점수 구간 + trait), min_competency는 null(서버가 E 문장을 채움), references(참고한 예시 id·출처). 그리고 grade_boundaries 7행(총 ${SET_TOTAL}점 = 서술형 ${SHORT_POINTS} + 논술형 ${ESSAY_POINTS}, level_ref 병기)과 feedback_templates 상/중/하(1~2문장, 존댓말). 학생에게는 자료·stem·conditions와 채점 요소 이름·만점(평가 요소, "요소 이름 (N점)")이 보인다(척도 descriptor·예시답안·A~E는 보이지 않는다) — 그래서 요소 이름(name)은 학생이 읽고 무엇이 채점되는지 알 수 있는 말로 쓰되 답(수치·결론)을 담지 않는다. 요소 이름은 3단계 lesson_map의 criteria_focus에 적힌 이름을 글자 그대로 쓰고, 세트 구조에 필요하면 요소를 더 둘 수 있다 — 마지막 교수 차시의 자기 점검표(self_check)가 그 이름으로 학생에게 보였으므로 criteria_focus의 이름이 채점 요소에서 빠지면 안 된다; 이름을 바꿔야 하면 references에 그 까닭을 적는다(L-17). 문항은 자료와 한 덩어리다(대표 연수 2기 — 실제 문항은 전제문 바로 아래 <자료1>·<자료2> 상자, 그 뒤 발문; 학생 화면·문제지도 materials_used의 자료를 문항 안에 <자료 1>, <자료 2> 상자로 문두 바로 아래 놓는다): materials_used는 문두가 자료를 쓰는 순서대로 적고(이 순서가 문항 안 번호가 된다), stem·conditions에서는 자료를 문항 안 번호 <자료 1>, <자료 2>로만 가리킨다 — 세트 자료 ID("자료 A"·"자료 F")로 가리키지 않는다; 전제문은 <자료 n>마다 무엇인지 한 마디씩 소개한다(예: "<자료 1>은 ○○을 품목별로 센 표이고, <자료 2>는 ○○에 대한 안내문이다."). 차시·활동지·지침서는 지금처럼 세트 자료 ID를 쓴다.`,
  6: `비전공 원장님이 그대로 진행할 수 있는 교사용 지침서를 만들어라: general(세트 준비물·일정(2시간 등원 = 2차시)·목적), glossary 3개 이상, merge_guide(3단계에서 mergeable_with로 표시된 쌍마다 lessons·skip_activities·time_budget_120 합 120), grading_guide(common_errors 문항별 흔한 오답 3개 이상과 검수 시 볼 곳(item_no는 5단계 문항 번호 ${ITEM_NO_RANGE}), review_tips 2~5개, retry_guidance), per_lesson(차시마다 지도안에 없는 메모만 0~3개), translations(교사용 번역, S-영-08 — 학생에게는 보이지 않는다). 지침서의 글(문장) 안에는 칸 이름(merge_guide·per_lesson·example 같은 영문 필드 이름)을 쓰지 않는다 — 원장이 화면에서 보는 한국어 이름(병합 안내·차시별 유의점·예시)으로 쓴다(C-43). 자료나 예시답안에 영어(외국어) 문장이 있으면 translations에 한국어 번역을 단다: 자료마다 제목·본문(표는 열 이름과 칸)을 빠짐없이, 자연스러운 한국어로, 수치·고유명사는 그대로; 예시답안은 문항 번호와 단계(상/중/하 또는 점수)별로. 한국어 자료만 있으면 translations는 비운다(null/빈 배열). translations.materials[]: material_id(4단계 자료 ID)·title_ko·body_ko(본문이 없으면 null)·table_ko(표가 없으면 null, 있으면 columns·rows를 원문 표와 같은 모양으로); translations.exemplar_answers[]: item_no(5단계 문항 번호 ${ITEM_NO_RANGE})·label(예시답안 단계: 논술형은 "상"·"중"·"하", 서술형은 "6점"처럼 점수)·text_ko.`,
  7: `차시별 피드백 안내장 틀(NoticePlan)을 만들어라. per_lesson: 차시마다 topic_summary(60자, "~활동에서 ~을 배웠습니다"), preview(50자, 다음 차시 예고; 마지막 차시는 세트 마무리), home_study_suggestion(60자, 혼자 실행 가능한 구체 행동 1개, "~해 봅시다" 청유형), quiz_notes(퀴즈 문항마다 틀렸을 때 줄 40자 코멘트: 부분 긍정 + 역접 + 완곡, 부정 서술어 금지, '~봅시다'로 끝맺음; 퀴즈 없는 차시는 빈 배열), criteria_phrases(단원 평가 차시만: 두 문항의 채점표 요소 전부 — 5단계 채점표 요소명 그대로, good 2개 이상(정도부사+완성동사), improve 2개 이상(부분 긍정 + 역접 + 다음 행동); 교수 차시는 null). footer_disclaimer는 정확히 "${NOTICE_DISCLAIMER}". 다른 학생 비교·등수·"못한다/실패" 금지. 모든 문장은 서술이면 '~습니다', 제안이면 '~봅시다'로 끝맺어 말투를 하나로 맞춘다 — '~어요/~봐요/~세요' 같은 '~요' 말투를 섞지 않는다(N-13).`,
}

// ── S-영-09(대표 2026-09-29 "영어 세트의 표는 영어로") ─────────────────────────────────────────────
// 영어 세트가 공동 자료를 체크했으면 3·4·5단계 과제의 공유 자료 문장을 바꿔 끼우고(다른 과목·공동 자료 없는 영어 세트는 글자 그대로),
// 공유 자료는 "원본(한국어, 학생에게 주지 않음)"으로 보여 준다 — 필요한 것은 같은 수치의 영어판을 세트 자료로 만든다.
const SHARED_SENTENCE: Partial<Record<Stage, string>> = {
  3: '대주제 공유 자료는 이 과목 활동에 필요한 것만(보통 0~2개) 고르고, 그 밖의 자료는 4단계에서 이 과목 전용으로 만들 자료 ID(대주제 공유 자료 전체 다음 글자부터)를 미리 정해 적는다.',
  4: '공유 자료는 이 과목 문항이 인용할 것만 materials_used에 넣고 나머지는 쓰지 않는다.',
  5: '공유 자료는 이 문항이 실제로 인용하는 것만 넣는다 — 세트 자료와 합쳐 2~4개',
}
const ENGLISH_SHARED_SENTENCE: Partial<Record<Stage, (shared: string, next: string) => string>> = {
  3: (shared, next) => `영어 세트는 학생에게 한국어 자료를 주지 않는다(S-영-09): 아래 대주제 공유 자료 ${shared}는 원본(한국어, 학생에게 주지 않음)이므로 그 ID를 차시 materials_used에 적지 않고 활동지·발문·퀴즈 문장에서도 가리키지 않는다. 이 과목 활동에 필요한 공유 자료(보통 0~2개)는 4단계에서 같은 수치의 영어판을 세트 자료로 만든다 — 그 영어판의 ID와 그 밖에 이 과목 전용으로 만들 자료의 ID를 ${next}부터 차례로 미리 정해 materials_used에 적고, 영어판을 처음 쓰는 차시의 materials_needed에 어느 공유 자료의 영어판인지 한 줄로 적는다(예: "자료 ${next}(공동 자료 ${shared.split(', ')[0]}의 영어판)"). 필요하지 않은 공유 자료는 영어판을 만들지 않는다.`,
  4: (shared, next) => `영어 세트는 학생에게 한국어 공유 자료를 주지 않는다(S-영-09) — 아래 대주제 공유 자료 ${shared}는 원본(한국어, 학생에게 주지 않음)이다. 3단계 차시가 영어판으로 쓰기로 한 공유 자료마다 영어판을 세트 자료로 만든다: ID는 3단계가 정한 것(${next}부터)을 쓰고 english_version_of에 원본 공유 자료 ID를 적는다; 수치·행과 열의 순서·합계는 원본과 똑같이 두고 제목·열 이름·항목 이름·본문만 영어로 옮긴다(예: 종이컵 420 → "Paper cups 420"); kind·role은 원본과 같게; 영어는 이 학교급 수준으로 쓰고 어려운 낱말은 본문 끝에 "* word 뜻" 각주로 단다(S-영-07). 차시·문항에 필요하지 않은 공유 자료는 영어판을 만들지 않는다. 영어판이 아닌 자료의 english_version_of는 null. 영어판도 세트 자료 2~4개에 넣어 센다.`,
  5: () => '영어 세트는 세트 자료만 넣는다(S-영-09) — 대주제 공유 자료(한국어 원본, 학생에게 주지 않음)의 ID는 넣지 않고 그 영어판인 세트 자료(4단계 english_version_of)를 쓴다, 2~4개',
}
const ENGLISH_REVIEW_FOCUS: Partial<Record<Stage, string>> = {
  3: ' 영어 세트(S-영-09): 차시 materials_used·활동지·발문·퀴즈가 대주제 공유 자료(한국어 원본, 학생에게 주지 않음)의 ID를 직접 가리키면 other — 필요한 공유 자료는 4단계에서 영어판(세트 자료)으로 만들 ID를 가리켜야 한다.',
  4: ' 영어 세트(S-영-09): 공유 자료의 영어판(english_version_of)이 원본과 수치·행과 열의 순서·합계가 같은지(다르면 other — 어느 칸인지 detail에 적는다), 제목·열 이름·항목 이름·본문이 영어로 옮겨졌는지(한국어가 남았으면 other), 영어가 학교급 수준이고 어려운 낱말에 각주가 있는지, 3단계 차시가 가리키는 영어판이 빠짐없이 있는지(coverage). 한국어 원본을 그대로 세트 자료로 옮겨 적었으면 other.',
  5: ' 영어 세트(S-영-09): 문항 materials_used가 대주제 공유 자료(한국어 원본)의 ID를 가리키면 other — 문항은 세트 자료(영어판)만 쓴다.',
}
/** 영어 세트에서 공유 자료를 보여 줄 때의 이름표(prior 블록의 키). */
const ENGLISH_SHARED_LABEL = 'shared_materials — 원본(한국어, 학생에게 주지 않음) — 필요한 것은 영어판을 세트 자료로 만든다'

/** S-영-09 가 걸리는 호출인가: 영어 세트이고 체크한 공동 자료가 있다. */
function englishVersionMode(ctx: Ctx): boolean {
  return ctx.subject === '영어' && sharedMaterialIds(ctx.prior).length > 0
}
/** 세트 자료 ID 를 이어 붙일 첫 글자(대주제 공동 자료 전체 뒤). */
function nextLetter(ctx: Ctx): string {
  return nextSetMaterialLetter(allThemeLetters(ctx)) ?? 'Z'
}
/** 단계 과제 문장. 영어 세트(공동 자료 체크)만 3·4·5단계의 공유 자료 문장을 S-영-09 문장으로 바꾼다 — 그 밖에는 TASKS 그대로. */
// ── C-44(대표 2026-10-07): 수학·과학은 학년 교과서 단원 안에서만, 모든 과목은 성취기준 원문 안에서만 ──
const GRADE_UNIT_STAGES = new Set<Stage>([1, 2, 3])
/** 1·2·3단계에 붙는 그 학년 단원 목록(수학·과학 + 학년일 때만, 나머지는 빈 문자열). */
function gradeUnitsBlock(stage: Stage, ctx: Ctx): string {
  if (!GRADE_UNIT_STAGES.has(stage)) return ''
  const b = gradeUnitBlock(ctx.theme.level, ctx.subject, ctx.theme.grade)
  return b ? `\n\n${b}` : ''
}
const gradeStrict = (ctx: Ctx) => gradeUnitBlock(ctx.theme.level, ctx.subject, ctx.theme.grade) !== ''
const TASK1_BAND_SENTENCE = '2022 개정 성취기준은 학년군 단위이므로 학년군 안에서 몇 학년에 배우는 내용인지는 따지지 않는다.'
const REVIEW1_BAND_SENTENCE = '2022 개정 성취기준은 학년군 단위이므로 학년군 안에서 몇 학년에 배우는 내용인지는 따지지 않고, 그것으로 반려하지 않는다.'
const C44_TASK: Partial<Record<Stage, string>> = {
  3: ' 성취기준 원문에 없는 개념·활동을 차시 목표·발문·퀴즈 정답으로 삼지 않는다(C-44).',
  5: ' 성취기준 원문에 없는 개념·활동을 평가 요소·채점 요소·예시답안의 핵심으로 삼지 않는다(C-44).',
}
const C44_REVIEW: Partial<Record<Stage, string>> = {
  3: ' 성취기준 원문에 없는 개념이 차시 목표·퀴즈 정답이면 fidelity(C-44).',
  5: ' 성취기준 원문에 없는 개념이 채점 요소·예시답안의 핵심이면 fidelity(C-44).',
}
function c44Task(stage: Stage, ctx: Ctx): string {
  const strict = stage === 3 && gradeStrict(ctx) ? ' 다른 학년 단원의 개념을 가르치거나 묻지 않는다(C-44).' : ''
  return `${C44_TASK[stage] ?? ''}${strict}`
}

// ── S-영-10~14(대표 2026-11-14): 영어 세트의 목표 언어 형식 — 2단계가 후보를 내고 본사가 고른 것만 3·5·6단계에 블록으로 보여 준다 ──
// 다른 과목과 후보가 없는 옛 영어 세트의 프롬프트는 글자 그대로다(tests/language-forms.test.ts).
const ENGLISH_FORMS_TASK2 = ' 영어 세트는 목표 언어 형식 후보(language_form_candidates) 3~4개도 낸다(S-영-11): 이 대주제에서 학생이 쓸 글(안내문·설명문 등)에 실제로 쓰이는 문법을 고르고, 후보마다 name(한국어 이름, 예: "비교급")·form(꼴)·example(대주제 맥락의 영어 예문 한 문장)·use(이 대주제의 글에서 하는 일)·basis(고른 근거 — 성취수준의 어느 말, 학년군 수준)를 적어 권하는 순서대로 놓는다. 이 학교급 학년군에서 배우는 형식만 낸다. language_forms(본사가 고르는 칸)는 두지 않는다.'
const ENGLISH_FORMS_REVIEW2 = ' 영어 세트의 목표 언어 형식 후보(S-영-11): language_form_candidates가 3~4개이고 이 대주제에서 학생이 쓸 글에 실제로 쓰이는 형식인지, example이 대주제 맥락의 바른 영어 문장이고 그 형식을 쓰는지, 이 학교급 학년군 수준을 넘지 않는지 — 어긋나면 other. 후보는 성취수준의 "어휘와 언어 형식을 활용하여"가 근거이므로 성취기준 원문 밖의 개념으로 보지 않는다.'
// 다른 영어 세트에서 이미 가르치는 형식(2026-11-17): 도서관 영어의 후보 넷 가운데 셋이 일회용품 영어에서 고른 문법이었다 — 이름을 알려 주고 겹치지 않게 내게 한다.
const englishTaughtTask2 = (names: string[]) => ` 같은 학교급의 다른 영어 세트에서 이미 가르치는 형식(${names.join(', ')})은 후보로 내지 않는다 — 이름이 달라도 같은 문법이면 겹친 것으로 본다(S-영-11).`
const englishTaughtReview2 = (names: string[]) => ` 후보가 같은 학교급의 다른 영어 세트에서 이미 가르치는 형식(${names.join(', ')})과 겹치면 other(S-영-11) — 이름이 달라도 같은 문법이면 겹친 것으로 본다.`
const ENGLISH_FORMS_TASK: Partial<Record<Stage, string>> = {
  4: ' 영어 세트(S-영-12): 자료의 영어 글(안내문·설명글 등)에 위 목표 언어 형식을 쓴 문장을 형식마다 하나 이상 넣는다 — 차시가 그 문장으로 꼴·뜻·쓰임을 보여 준다(문법 설명을 자료에 적지는 않는다).',
  3: ' 영어 세트는 위 목표 언어 형식을 가르친다(S-영-12): 형식마다 처음 가르치는 교수 차시를 정해 lessons[].language_focus에 그 이름을 글자 그대로 적고(한 차시에 새 형식은 하나; 뒤 차시에서 다시 쓰는 형식도 함께 적을 수 있다), 그 차시의 전개에서 꼴·뜻·쓰임을 자료의 문장으로 보여 주며 활동지에 그 형식으로 문장을 쓰는 과제를 넣는다. 퀴즈(S-영-10): 1번은 그 차시에 배우거나 다시 쓴 형식의 꼴이나 표현을 낱말·짧은 구로(문법 용어의 이름은 묻지 않는다), 2번은 배운 형식을 써서 자료에서 스스로 고른 내용을 영어 한 문장으로, 3번은 앞의 두 교수 차시에서는 같은 뜻을 다른 꼴로 바꿔 쓰거나 두 문장을 이어 쓰게 하고 셋째 교수 차시부터는 이어진 세 문장(자료에서 스스로 고른 사실 → 그 사실에서 나오는 규칙·제안·의견 → 그 까닭이나 기대되는 결과)을 쓰게 하며 condition에 문장의 차례와 문장을 잇는 말 하나를 밝힌다 — 2·3번은 language_form에 써야 할 형식의 이름을 글자 그대로 적고 condition에도 그 이름을 밝히되 정답 문장에 들어갈 내용(품목 이름·수치)은 적지 않으며(형식의 이름에 든 기능어는 된다), partial_note에는 형식을 썼으나 꼴에 잘못이 있는 답의 모습을 적는다(형식을 쓰지 않은 답은 틀림). 표의 한 칸을 문장으로 옮기기만 하는 문항은 쓰지 않는다. 목표 언어 형식은 성취수준의 "어휘와 언어 형식을 활용하여"가 근거이므로 C-44의 성취기준 원문 밖의 개념으로 보지 않는다.',
  5: ' 영어 세트(S-영-14): 두 문항의 언어 사용 채점 요소가 위 목표 언어 형식을 바르게 썼는지를 함께 보게 한다 — 그 요소의 척도 서술에 목표 형식의 이름을 넣고 높은 단계의 예시답안에 목표 형식을 쓴 문장을 넣는다. 문두·조건에는 형식의 이름을 적지 않되, 채점이 보는 형식마다 그 형식이 필요한 내용(견주기·까닭 밝히기·부탁하기 등)을 문두나 조건이 요구하게 한다 — 과제가 요구하지 않은 형식을 쓰지 않았다고 점수를 깎는 척도는 쓰지 않는다. 그 요소의 taught_in에는 그 형식을 가르친 차시(language_focus)를 적는다. 목표 언어 형식은 성취수준이 근거이므로 성취기준 원문 밖의 개념으로 보지 않는다(C-44).',
  6: ' 영어 세트(S-영-13): language_forms에 위 목표 언어 형식마다 name(위 이름 그대로)·form(꼴)·meaning(뜻과 쓰임, 한국어)·common_errors(학생이 자주 틀리는 모습 1~3개 — 틀린 예와 고친 예)를 적는다(비전공 원장이 읽고 학생 답을 볼 수 있게).',
}
const ENGLISH_FORMS_REVIEW: Partial<Record<Stage, string>> = {
  4: ' 영어 세트(S-영-12): 자료의 영어 글에 위 목표 언어 형식을 쓴 문장이 형식마다 하나 이상 있는지 — 없으면 coverage(S-영-12).',
  3: ' 영어 세트의 목표 언어 형식(S-영-11): 위 형식마다 처음 가르치는 차시가 language_focus에 있고 그 차시의 전개·활동지가 실제로 그 형식을 가르치는지 — 없거나 이름만 있고 가르치지 않으면 level(S-영-12). 2·3번 퀴즈가 language_form의 형식을 실제로 쓰게 하는지, 표의 한 칸을 문장으로 옮기기만 하거나 문법 용어의 이름을 묻거나 조건이 정답 문장에 들어갈 내용(품목 이름·수치)을 적었으면 quiz(S-영-10). 셋째 교수 차시부터의 3번이 이어진 세 문장을 쓰게 하지 않거나 condition에 문장의 차례와 문장을 잇는 말이 없으면 quiz(S-영-10). 목표 언어 형식은 성취수준이 근거이므로 성취기준 원문 밖의 개념으로 보지 않는다(fidelity로 짚지 않는다).',
  5: ' 영어 세트(S-영-14): 언어 사용 채점 요소의 척도 서술이 위 목표 언어 형식을 말하지 않거나 높은 단계의 예시답안에 목표 형식을 쓴 문장이 없으면 rubric(S-영-14). 문두·조건이 형식의 이름을 적었으면 other, 채점이 보는 형식이 필요한 내용을 문두·조건이 요구하지 않으면 rubric(S-영-14). 목표 언어 형식을 채점 요소로 삼은 것은 성취수준이 근거이므로 fidelity로 짚지 않는다.',
  6: ' 영어 세트(S-영-13): language_forms에 위 목표 언어 형식이 빠졌거나 꼴·뜻이 틀렸거나 자주 틀리는 모습이 그 형식과 무관하면 other(S-영-13).',
}
// 2단계에 후보가 없는 옛 영어 세트(독립 검토 2026-11-14): 규칙 블록에는 S-영-10~14 가 실리므로, 그대로 두면 모델이 형식을 지어내 language_form 을 채우고
// AI 뜻 판정이 그 형식으로 채점한다 — 3·5·6단계에서 새 칸을 두지 말라고 못 박는다(생성 뒤 scrubLanguageForms 도 같은 칸을 뺀다).
const NO_FORMS_STAGES = new Set<Stage>([3, 5, 6])
export const ENGLISH_NO_FORMS_TASK = ' 이 영어 세트는 목표 언어 형식을 정하지 않았다(2단계에 후보가 없는 옛 세트) — language_focus·language_form·language_forms를 두지 않는다. 규칙 S-영-10~14의 목표 언어 형식 요구는 이 세트에 적용하지 않고, 퀴즈는 영어로 답하게만 한다.'
export const ENGLISH_NO_FORMS_REVIEW = ' 이 영어 세트는 목표 언어 형식을 정하지 않았다(2단계에 후보가 없는 옛 세트) — language_focus·language_form·language_forms가 없다는 이유로 짚지 않는다.'
/** 이 세트가 쓰는 목표 언어 형식(영어 세트이고 2단계 확정본에 후보가 있을 때만 — 본사가 고른 것, 고르지 않았으면 앞의 두 개). */
function englishForms(ctx: Ctx): LanguageForm[] {
  return ctx.subject === '영어' ? selectedLanguageForms(ctx.prior.stage2) : []
}
/** 3·4·5·6단계 생성·검토에 붙이는 "목표 언어 형식" 블록(없으면 ''). */
function englishFormsBlock(stage: Stage, ctx: Ctx): string {
  if (!(stage in ENGLISH_FORMS_TASK)) return ''
  const block = languageFormsBlock(englishForms(ctx))
  return block ? `\n\n${block}` : ''
}
/** 영어 세트에만 붙는 목표 언어 형식 문장: 2단계는 영어면 언제나(후보를 내라), 3·5·6단계는 고른 형식이 있을 때만. */
function englishFormsSentence(stage: Stage, ctx: Ctx, kind: 'task' | 'review'): string {
  if (ctx.subject !== '영어') return ''
  if (stage === 2) {
    const taught = taughtFormNames(ctx.taughtLanguageForms)
    const overlap = taught.length === 0 ? '' : kind === 'task' ? englishTaughtTask2(taught) : englishTaughtReview2(taught)
    return `${kind === 'task' ? ENGLISH_FORMS_TASK2 : ENGLISH_FORMS_REVIEW2}${overlap}`
  }
  if (englishForms(ctx).length === 0) return NO_FORMS_STAGES.has(stage) ? (kind === 'task' ? ENGLISH_NO_FORMS_TASK : ENGLISH_NO_FORMS_REVIEW) : ''
  return (kind === 'task' ? ENGLISH_FORMS_TASK[stage] : ENGLISH_FORMS_REVIEW[stage]) ?? ''
}

// ── S-영-15(대표 2026-12-06 "영어는 writing 을 서논술형으로 — 이 방향으로 가자"): 영어 세트의 쓰기 단계 — 문장 → 이어진 문장 → 한 편의 글 ──
// 목표 언어 형식을 정했든 아니든 영어 세트면 3·4·5단계에 붙인다. 다른 과목의 프롬프트는 글자 그대로다(tests/english-writing-ladder.test.ts).
export const ENGLISH_WRITING_TASK: Partial<Record<Stage, string>> = {
  3: ' 영어 세트의 쓰기 단계(S-영-15): 교수 차시가 한 문장 → 이어진 두세 문장 → 한 편의 글의 차례로 가게 짠다 — 앞쪽 교수 차시의 활동지에 모범 글을 뼈대의 부분으로 나누는 과제(도입 → 가운데 → 마무리, 부분마다 하는 일을 우리말 한 줄로) 하나, 가운데 교수 차시의 활동지에 목표 언어 형식의 잘못이 두세 군데 든 서너 문장짜리 영어 글을 통째로 고쳐 다시 쓰는 과제(flaw_check) 하나(대주제와 다른 장소의 글로, 무엇이 잘못인지는 expected에), 마지막 교수 차시의 앞 차시 활동지에 단원 평가의 글의 개요를 짜는 과제 하나를 두고, 마지막 교수 차시는 초안 → 고쳐 쓰기 → 완성본으로 간다. 세트에서 쓸 문장을 잇는 말(So·Because·Also·For example 등)을 한두 개 정해 전개에서 자료의 문장으로 보여 준다. 모범 글 자료는 4단계에서 만들 세트 자료로 materials_used에 적는다. 모범 글의 빈칸에 낱말만 바꿔 끼우는 과제와 고르기·짝짓기 꼴의 활동은 두지 않는다.',
  4: ' 영어 세트의 쓰기 단계(S-영-15): 3단계 차시가 모범 글로 쓰기로 한 모범 글 자료 하나는 단원 평가의 글과 같은 뼈대(도입 → 가운데 → 마무리)를 갖춘 영어 한 문단으로 만든다 — 대주제와 다른 장소·대상의 글로 하고(뼈대와 표현만 빌리고 내용은 옮겨 쓸 수 없게), 3단계가 정한 문장을 잇는 말을 쓴 문장을 넣는다.',
  5: ' 영어 세트의 쓰기 단계(S-영-15): 서술형은 3번 퀴즈와 같은 꼴의 이어진 세 문장으로 답하게 한다 — 문두가 문장의 차례(자료에서 읽어 낸 사실 → 규칙·제안·의견 → 그 까닭이나 기대되는 결과)를 밝히고, 구성 채점 요소가 문장 사이의 이음을 보며 그 요소의 taught_in에는 세 문장 퀴즈를 낸 차시를 적는다. 논술형은 뼈대(도입 → 가운데 → 마무리)를 갖춘 한 편의 글이다. 잇는 말은 문두·조건에 적지 않는다(S-영-14).',
}
export const ENGLISH_WRITING_REVIEW: Partial<Record<Stage, string>> = {
  3: ' 영어 세트의 쓰기 단계(S-영-15): 문장을 이어 쓰는 일이 마지막 교수 차시에 처음 나오면 level(S-영-15). 활동지에 모범 글의 뼈대를 나누는 과제·서너 문장짜리 글을 고쳐 다시 쓰는 과제·개요를 짜는 과제가 없으면 coverage(S-영-15). 모범 글의 빈칸에 낱말만 바꿔 끼우는 과제나 고르기·짝짓기 꼴의 활동이 있으면 other(S-영-15).',
  4: ' 영어 세트의 쓰기 단계(S-영-15): 모범 글 자료가 단원 평가의 글과 같은 뼈대(도입 → 가운데 → 마무리)의 한 문단이 아니면 coverage(S-영-15). 모범 글이 대주제와 같은 장소·대상을 다루어 그 문장을 옮겨 쓰면 퀴즈·평가의 답이 되면 other(S-영-15).',
  5: ' 영어 세트의 쓰기 단계(S-영-15): 서술형이 이어진 세 문장을 요구하지 않거나 문두가 문장의 차례를 밝히지 않거나 문장 사이의 이음을 보는 채점 요소가 없으면 rubric(S-영-15). 문두·조건이 잇는 말을 적었으면 other.',
}
function englishWritingSentence(stage: Stage, ctx: Ctx, kind: 'task' | 'review'): string {
  if (ctx.subject !== '영어') return ''
  return (kind === 'task' ? ENGLISH_WRITING_TASK[stage] : ENGLISH_WRITING_REVIEW[stage]) ?? ''
}

function taskFor(stage: Stage, ctx: Ctx): string {
  let text = TASKS[stage]
  // 단원 블록은 과제 문장보다 앞(header 다음)에 붙으므로 "위 … 목록"(검토 2026-10-07). 1단계 출력에는 부적합 칸이 없어 "추천하지 않는다"로 말한다.
  if (stage === 1 && gradeStrict(ctx)) text = text.replace('학교급 적합성은 성취기준 코드로만 본다', '학교급 적합성은 성취기준 코드로 본다').replace(TASK1_BAND_SENTENCE, `수학·과학은 교과서 단원이 학년마다 정해져 있다 — 위 ${ctx.theme.grade}학년 단원 목록에 없는 성취기준은 추천하지 않는다(recommended에서 뺀다, C-44).`)
  text += c44Task(stage, ctx)
  text += englishFormsSentence(stage, ctx, 'task')
  text += englishWritingSentence(stage, ctx, 'task')
  const from = SHARED_SENTENCE[stage]
  const to = ENGLISH_SHARED_SENTENCE[stage]
  if (!from || !to || !englishVersionMode(ctx)) return text
  return text.replace(from, to(sharedMaterialIds(ctx.prior).join(', '), nextLetter(ctx)))
}
function reviewFocusFor(stage: Stage, ctx: Ctx): string {
  let text = REVIEW_FOCUS[stage]
  if (stage === 1 && gradeStrict(ctx)) text = text.replace('이 학교급의 성취기준인지만 본다', '이 학교급의 성취기준인지 본다').replace(REVIEW1_BAND_SENTENCE, `수학·과학은 학년 교과서 단원이 정해져 있다 — 위 ${ctx.theme.grade}학년 단원 목록에 없으면 grade_level(C-44).`)
  return `${text}${C44_REVIEW[stage] ?? ''}${englishVersionMode(ctx) ? (ENGLISH_REVIEW_FOCUS[stage] ?? '') : ''}${englishFormsSentence(stage, ctx, 'review')}${englishWritingSentence(stage, ctx, 'review')}`
}

/** 성취수준(A~E) 블록을 넣는 단계: 적합성 판단·재구성·차시(활동지 층)·문항(척도)·안내장(요소 문구). */
const LEVEL_STAGES = new Set<Stage>([1, 2, 3, 5, 7])
/** 예시 은행 카드를 넣는 단계와 문항 종류(3단계 활동 아이디어 2장). 5단계는 통째 예시 + 카드(EXEMPLARS_5). */
const EXEMPLAR_STAGES: Partial<Record<Stage, 'any' | '서술형' | '논술형'>> = { 3: 'any', 5: 'any' }
/**
 * 5단계 참고 예시(대표 2026-09-26 "학습했다는데 공개 예시 문항 수준에 못 미친다"): 서술형 1 + 논술형 1건을 통째로
 * (채점 기준표 전 요소 × 전 척도·유의점·예시답안 전부·출처, 건당 ≤3,500자) + 짧은 카드 2장. 카드만으로는 채점표·예시답안이
 * 잘려 모양과 밀도가 모델에 닿지 않았다. 생성 입력 상한 45k자(tests/prompts.test.ts 크기 가드). 프롬프트에 기관명은 쓰지 않는다.
 */
const EXEMPLARS_5 = { full: 1, cards: 2 } as const

function schoolOf(level: string): '초' | '중' | '고' {
  return level === '초' || level === '고' ? level : '중'
}

function knowledgeBlocks(stage: Stage, ctx: Ctx): string {
  const blocks: string[] = []
  if (LEVEL_STAGES.has(stage) && ctx.standards.length) {
    const lv = levelsBlock(ctx.standards.map((s) => s.code))
    if (lv) blocks.push(`성취수준(평가원 원문 — 재구성·목표·활동지 층·척도 어휘의 근거):\n${lv}`)
  }
  const kind = EXEMPLAR_STAGES[stage]
  if (kind && ctx.subject) {
    const q = { subject: ctx.subject, school_level: schoolOf(ctx.theme.level), grade: ctx.theme.grade, codes: ctx.standards.map((s) => s.code), unit: ctx.unit ?? null, kind, answerMode: 'screen' as const }
    const ex = stage === 5 ? exemplarsBlockFull(q, EXEMPLARS_5) : exemplarsBlock(q, 2)
    if (ex) blocks.push(ex)
  }
  return blocks.length ? `\n\n${blocks.join('\n\n')}` : ''
}

/** prior.shared_materials(대주제 공유 자료)의 A~Z ID를 오름차순으로 뽑는다. */
function sharedMaterialIds(prior: Record<string, unknown>): string[] {
  const shared = prior.shared_materials
  if (!Array.isArray(shared)) return []
  return shared
    .map((m) => (m as { id?: unknown }).id)
    .filter((id): id is string => typeof id === 'string' && /^[A-Z]$/.test(id))
    .sort()
}

/**
 * 4단계(자료)에서 세트 자료가 공유 자료와 같은 글자를 쓰면 게시 스냅샷이 세트 쪽을 버린다(publish.ts의 병합 규칙) —
 * 그래서 프롬프트에서 미리 공유 자료 ID를 알려 주고 그다음 글자부터 이어 붙이게 한다.
 * 대표 결정 2026-09-28(세트별 공동 자료 선택): 이 세트가 고른 공동 자료(prior.shared_materials)만 "다시 만들지 말라"고 알리고,
 * 새 세트 자료 ID는 고른 것 뒤가 아니라 대주제 공동 자료 **전체**(ctx.themeMaterialIds)의 마지막 글자 다음부터 잇는다 —
 * [B, D]만 골라도 나중에 A·C를 체크할 수 있으므로 그 글자를 비워 둬야 ID가 겹치지 않는다(shared-selection.ts nextSetMaterialLetter).
 * 고른 것이 없어도 대주제에 공동 자료가 있으면 그 글자들을 비워 두라고 알린다.
 * 2026-10-02(수학 세트: A~D 가운데 A·B·C만 체크했더니 새 세트 자료를 D로 적음): 어느 갈래에서나 "A~D는 대주제 공동 자료의 번호다 — 체크하지 않은 것도
 * 세트 자료 번호로 쓰지 않는다; 세트 자료는 E부터"를 글자 그대로 덧붙인다(reservedLetters).
 */
function sharedMaterialLettering(ctx: Ctx): string {
  const selected = sharedMaterialIds(ctx.prior)
  const all = allThemeLetters(ctx)
  if (all.length === 0) return ''
  const next = nextSetMaterialLetter(all) ?? 'Z'
  const explicit = reservedLetters(all, next)
  if (selected.length === 0) {
    return `\n\n이 세트는 대주제 공유 자료를 쓰지 않는다. 새로 만드는 세트 자료의 ID는 ${next}부터 붙여라(${all.join(', ')}는 대주제 공유 자료 글자라 비워 둔다). ${explicit} 새 자료의 source.kind는 "자작"이다.`
  }
  const reserved = all.filter((id) => !selected.includes(id))
  if (englishVersionMode(ctx)) {
    // S-영-09: 고른 공동 자료는 한국어 원본이라 학생에게 주지 않는다 — 그 글자는 비워 두고 영어판·새 자료를 다음 글자부터
    const reservedEn = reserved.length > 0 ? ` 대주제 공유 자료 ${reserved.join(', ')}는 이 세트에서 쓰지 않으므로 영어판도 만들지 않고, 그 글자도 새 자료 ID로 쓰지 않는다.` : ''
    return `\n\n대주제 공유 자료 ID: ${selected.join(', ')} — 원본(한국어, 학생에게 주지 않음)이다. 이 글자로는 자료를 만들지 말고, 영어판과 새로 만드는 세트 자료의 ID는 ${next}부터 이어서 붙여라(같은 ID를 다시 쓰면 그 자료는 버려진다).${reservedEn} ${explicit} 새 자료(영어판 포함)의 source.kind는 "자작"이다.`
  }
  const reservedNote = reserved.length > 0 ? ` 대주제 공유 자료 ${reserved.join(', ')}는 이 세트에서 쓰지 않으므로 인용하지 말고, 그 글자도 새 자료 ID로 쓰지 않는다.` : ''
  return `\n\n대주제 공유 자료 ID: ${selected.join(', ')} — 이 자료들은 다시 만들지 말고, 새로 만드는 세트 자료의 ID는 ${next}부터 이어서 붙여라(같은 ID를 다시 쓰면 그 자료는 버려진다).${reservedNote} ${explicit} 새 자료의 source.kind는 "자작"이다.`
}

/** 대주제 공동 자료 전체의 글자(이 세트가 고른 것 + ctx.themeMaterialIds, 오름차순). */
function allThemeLetters(ctx: Ctx): string[] {
  return [...new Set([...sharedMaterialIds(ctx.prior), ...(ctx.themeMaterialIds ?? []).filter((id) => /^[A-Z]$/.test(id))])].sort()
}
/** 글자 묶음을 사람 말로: 셋 이상이 빠짐없이 이어지면 "A~D", 아니면 "A, C". */
function letterSpan(ids: string[]): string {
  const contiguous = ids.every((id, i) => i === 0 || id.charCodeAt(0) === ids[i - 1].charCodeAt(0) + 1)
  return ids.length >= 3 && contiguous ? `${ids[0]}~${ids[ids.length - 1]}` : ids.join(', ')
}
/** 3·4단계 공용 한 문장 — 체크하지 않은 공동 자료의 글자도 비워 둔다(checks.ts 의 "체크하지 않은 공동 자료 X를 가리킴" 메모와 같은 규칙). */
function reservedLetters(all: string[], next: string): string {
  return `${letterSpan(all)}는 대주제 공동(공유) 자료의 번호다 — 체크하지 않은 것도 세트 자료 번호로 쓰지 않는다; 세트 자료는 ${next}부터.`
}
/**
 * 3단계(차시 설계)의 자료 번호 줄(2026-10-02). 3단계는 4단계에서 만들 세트 자료의 ID를 미리 정해 materials_used 에 적는데, 그동안은 체크한 공동 자료만
 * 보여 주고 "공유 자료 다음 글자부터"라고만 해서 — A·B·C만 체크하면 D를, 아무것도 체크하지 않으면(공동 자료 블록도 번호 안내도 없어) A를 새 세트 자료
 * 번호로 적었다. 대주제에 공동 자료가 있으면 체크 여부와 상관없이 이 줄을 붙인다(대주제에 공동 자료가 없으면 붙이지 않는다).
 */
function lessonLettering(ctx: Ctx): string {
  const selected = sharedMaterialIds(ctx.prior)
  const all = allThemeLetters(ctx)
  if (all.length === 0) return ''
  const next = nextSetMaterialLetter(all) ?? 'Z'
  const reserved = all.filter((id) => !selected.includes(id))
  const head = `\n\n자료 번호: ${reservedLetters(all, next)}`
  const tail = ` 4단계에서 이 과목 전용으로 만들 자료${englishVersionMode(ctx) ? '(영어판 포함)' : ''}는 ${next}부터 차례로 번호를 정해 materials_used에 적는다.`
  if (selected.length === 0) return `${head} 이 세트는 공동 자료를 체크하지 않았다 — ${letterSpan(all)}를 materials_used에 적지 않고 활동지·발문·퀴즈 문장에서도 가리키지 않는다.${tail}`
  const unticked = reserved.length > 0 ? ` — 체크하지 않은 ${reserved.join(', ')}는 materials_used에 적지 않고 활동지·발문·퀴즈 문장에서도 가리키지 않는다` : ''
  return `${head} 이 세트가 체크한 공동 자료는 ${selected.join(', ')}뿐이다${unticked}.${tail}`
}

/**
 * 가짜 응답(fixture) 키. 과목이 있으면 `stage2-generate-과학`처럼 과목을 붙여 과목별 fixture를 쓰게 하고,
 * 그 파일이 없으면 `lib/ai/mock.ts`가 과목을 뗀 기본 키로 떨어진다. 0단계(대주제 소개)는 과목이 없으므로 그대로다.
 * 1단계도 과목이 붙지만 과목별 파일을 두지 않으므로 항상 기본 파일로 떨어진다(의도한 범위: 과목별 파일은 2~7단계만).
 */
export function fixtureKeyFor(stage: Stage, role: 'generate' | 'review', ctx: Ctx) {
  return `stage${stage}-${role}${ctx.subject ? `-${ctx.subject}` : ''}`
}

/**
 * 생성에 붙이는 이전 단계(확정본). 과제 문장이 실제로 기대는 단계만 넣는다 — 전부 넣으면 5~7단계 생성 입력이 4만~5만 자가 된다.
 * 2←1(추천 성취기준), 3←2(재구조화·목표·level_anchor), 4←2·3(목표·자료가 쓰일 차시), 5←2·3·4(level_anchor 척도 근거·평가 배치·자료),
 * 6←3·4·5(병합 표시·자료(영문 자료 번역, S-영-08)·채점표·예시답안), 7←3·5(차시·퀴즈, 채점표 요소명). 0단계(확정된 대주제 소개, 몇 문장)는 1~7단계 모두에 넣는다 —
 * 대주제 맥락이 모든 단계의 근거라서다(repo.ts buildStatuses 주석·tests/theme-intro.test.ts).
 */
const GENERATE_PRIOR: Record<Stage, number[]> = { 0: [], 1: [0], 2: [0, 1], 3: [0, 2], 4: [0, 2, 3], 5: [0, 2, 3, 4], 6: [0, 3, 4, 5], 7: [0, 3, 5] }
/** 대주제 공유 자료(prior.shared_materials)를 같이 보여 줄 생성 단계: 4(공유 수치를 그대로 쓰고 ID를 이어 붙임)·5(문항이 공유 자료 ID를 참조). */
// 3단계도 받는다(2026-09-28): 차시가 공동 자료 중 무엇을 쓸지 고르려면 체크된 공동 자료를 봐야 한다(검토 지적).
const GENERATE_SHARED_MATERIALS = new Set<Stage>([3, 4, 5])

/**
 * 공개 예시 단원의 구조 요약(reference-units.ts, 대표 2026-10-01 — 교육청 재구성 예시 수준을 참고해 오류 없는 설계). 3단계 생성에는 10줄 요약,
 * 2단계 생성에는 한 줄 꼴. 캐시 밖(user 블록)이고 검토 프롬프트에는 넣지 않는다(검토는 규칙 L-14~L-21 로 본다). 모르는 과목이면 ''.
 */
function referenceBlock(stage: Stage, ctx: Ctx): string {
  if (!ctx.subject) return ''
  const block = stage === 3 ? referenceUnitBlock(ctx.subject) : stage === 2 ? referenceUnitShort(ctx.subject) : ''
  return block ? `\n\n${block}` : ''
}

export function buildPrompt(stage: Stage, ctx: Ctx) {
  const lettering = stage === 4 ? sharedMaterialLettering(ctx) : stage === 3 ? lessonLettering(ctx) : ''
  const prior = priorBlockFor(ctx, GENERATE_PRIOR[stage], GENERATE_SHARED_MATERIALS.has(stage) ? ['shared_materials'] : [], '이 단계에 필요한 것만', sharedLabels(ctx), stage)
  return {
    system: rulesFor(ctx.subject),
    user: `${header(ctx)}${knowledgeBlocks(stage, ctx)}${gradeUnitsBlock(stage, ctx)}${referenceBlock(stage, ctx)}${englishFormsBlock(stage, ctx)}\n\n과제: ${taskFor(stage, ctx)}${stage === 1 ? schoolCodeNote(ctx) : ''}${lettering}${prior}`,
    fixtureKey: fixtureKeyFor(stage, 'generate', ctx),
  }
}

/**
 * 검토 AI 초점(스펙 §2 각 단계의 [AI] 항목). [TS] 순수 검사(lib/studio/checks.ts)가 먼저 돌고, 통과했을 때만 이 검토가 불린다 —
 * 그래서 여기에는 기계로 판정하기 어려운 것(의미·수준·구체성)과 기계 검사의 판단 근거를 사람 말로 다시 적은 것만 둔다.
 */
const REVIEW_FOCUS: Record<Stage, string> = {
  // 0단계는 성취기준을 고르기 전의 한 줄 스케치다 — 뒤 단계(1: 성취기준, 4: 자료·출처, 5: 채점)의 요구로 반려하지 않게 범위를 못 박는다(2026-09-24)
  0: '이 단계는 성취기준을 고르기 전의 대주제 소개와 과목별 한 줄 아이디어 스케치다. 다음 세 가지만 본다. (a) 소개문 어휘가 위 학교급 학생이 읽을 수준이고 길이가 3~4문장인지(어휘가 학교급을 벗어나면 grade_level, 길이는 other). (b) 과목별 아이디어가 그 과목의 이 학교급 교육과정 범위 안에 있는지(grade_level) — 다른 학교급 내용(예: 중학교 대주제에 고등학교 내용)이면 그 과목 아이디어를 이 학교급 수준으로 좁힌 예를 detail에 함께 적는다. 같은 학년군 안에서 몇 학년 내용인지는 반려 사유가 아니다. (c) 소개문·아이디어가 결론이나 정답을 미리 말하지 않는지(other). 성취기준 원문, 출처 표기 계획, 자료 계획, 채점 계획은 요구하지 않는다 — 모두 뒤 단계에서 다루므로 이것이 없다는 이유로 반려하지 않는다. 위 세 가지에 문제가 없으면 pass=true, issues=[].',
  1: '추천한 성취기준이 이 학교급의 성취기준인지만 본다 — 코드가 아래 학교급 접두로 시작하지 않으면 grade_level. 그리고 이 대주제 상황으로 그 성취기준을 수업할 수 있는지(other). 2022 개정 성취기준은 학년군 단위이므로 학년군 안에서 몇 학년에 배우는 내용인지는 따지지 않고, 그것으로 반려하지 않는다.',
  2: '재구조화 문장마다 원문에 없는 동사·대상·개념이 있는지(fidelity). 재구조화 문장이 위의 C 문장(도달점)보다 좁거나 다른 활동인지(level). 통합이면 merged_with에 함께 묶은 성취기준 코드가 빠짐없이 있고 그 원 성취기준의 학습요소가 남았는지, 통합이 아니면 merged_with가 빈 배열인지. 핵심질문 후보가 사실 확인형인지. 학습 목표에 세 축이 다 있고 서술어가 통일됐는지. 재구성 문장 두 가지(성취기준마다의 reconstructed_text와 통합 문장 reconstruction)가 모두 성취기준 원문의 낱말과 문법 기능어만 쓰는지, 그리고 소리 내어 읽어 한 번에 뜻이 들어오는 자연스러운 문장인지("가지고"·"~하는 것을 해서"·"~을 할 수 있다(명사 + 을 하다)"처럼 틀에 끼워 맞춰 꼬인 문장이면 other로 짚는다, L-02) — 대주제 상황(위 대주제 제목의 낱말, 축제·일회용품 등)이 재구성 문장에 섞였으면 fidelity. 대주제 상황은 학습 목표(learning_goals)·핵심질문 후보에 있어야 정상이므로 그것은 반려하지 않는다. 핵심질문 후보가 6단계(기능어 → 재구성 문장 → 핵심 이해 → 질문형 → 수업 전체 점검 → 문항과 구분)로 뽑혔는지(L-04): 두 축("무엇인가?" + "어떻게 알 수 있는가?"; 기능어가 주장이면 입장 + 근거, 감상이면 인상 + 근거)이 한 질문에 다 있는지, 자료를 바꿔도 반복해 쓸 수 있고 차시 활동과 단원 평가 문항으로 이어지는지(한 자료·한 문제에서만 쓰고 버릴 질문이면 other), 문항 문장처럼 자료 지시("다음 자료를 읽고"·"자료 B의")나 응답 방식("쓰시오"·분량·조건)을 담았으면 other. 재구성 해설(L-14~L-17): reason_note가 통합의 중심 코드·매개 요소나 유지 이유를 말하는지(태그만 되풀이하면 other), learning_elements에 [지식]/[기능]이 나뉘어 있는지, scope_note가 성취기준 문장을 좁히는 대신 범위·용어의 뜻을 적었는지(scope_note 내용이 reconstructed_text에 들어가 문장을 좁혔으면 level), criteria_draft가 짧은 명사구 3~4개(5단계 채점 요소 이름 꼴 — "~하기" 문장이면 other)로 과정 순서인지 — 빠진 칸은 짚되 그것만으로 반려하지 않는다.',
  3: `모든 성취기준이 어느 차시엔가 배정됐는지(coverage). 교수 차시마다 퀴즈 3문항(마지막 교수 차시 포함)이 차시 핵심질문을 점검하고 정답이 맞으며, 정답이 낱말·수치·짧은 구·한 문장이라 표기가 조금 달라도 맞힐 수 있는지(quiz). 단답형 정답 표기가 하나뿐이거나 keywords가 없으면 quiz(L-22; 정답이 숫자·범위뿐인 문항과 문장으로 답하는 2·3번은 keywords 없음이 정상). 정답이 구·문장인 퀴즈에 condition(답 조건)이 없거나 조건이 답·수치·결론을 담으면 quiz(L-23). 퀴즈가 모두 단답형(type "short", choices null)인지 — 선택지가 있거나 "다음 중"처럼 보기를 고르는 객관식 문항이 있으면 other(서논술 과정이라 객관식은 없다). 교수 차시 퀴즈 3문항이 자리 순서대로 1번 핵심 지식(D~E)·2번 과목답게 해 보기(C)·3번 단원 평가 디딤돌(B)이고 문항이 실제로 그 역할인지 — 세 문항이 모두 용어·사실 확인이거나, 1번이 학생의 글·풀이에 쓰이지 않는 이름을 외워 대게 하거나, 2번이 과목 규칙의 퀴즈 줄(과목의 말로 직접 해 보기)과 어긋나거나, 3번이 그 차시 채점 요소와 무관하거나, 2번이나 3번에 criteria_ref가 없거나 그 차시 criteria_focus에 없는 이름이면 level(L-10). 문항의 지시어가 그 차시 성취기준의 기능어와 어긋나면 fidelity(L-10). 답이 자료에 단서가 없어 짐작해야 하거나 수업에서 다루지 않은 새 상황을 묻는 퀴즈는 quiz(L-24). 2·3번이 자료의 한 칸·한 문장을 옮기면 답이 되는 문항이면 quiz(L-24) — 학생이 스스로 정하거나 만들어 내는 일(고르기·견주기·바꾸기·잇기, 식 세우기·규칙으로 예측하기)이 있어야 한다. 2·3번에 partial_note가 없거나, partial_note가 값·결론이 틀린 답을 부분으로 적었거나, 해설이 학생이 읽을 글이 아니라 평가자의 말("~하는지 본다")이면 quiz(L-25). 퀴즈 문항마다 competency(역량)가 하나 있고 문항이 실제로 보는 것과 맞는지 — 빠졌거나 눈에 띄게 어긋나면(예: 표에서 수치를 찾는 문항에 가치·태도) other(C-40; 역량이 고르게 퍼지지 않았다는 것만으로는 짚지 않는다). 정답이 자료 본문·발문 대본·전개 문장에 그대로 적혀 있어 옮겨 적으면 되는 문항, 발문·활동지 문항을 그대로 되풀이한 퀴즈는 quiz(L-13 — 발문 예상 답·활동지 기대 답·다른 퀴즈 해설에 정답 구가 그대로 있어도 같다; 어느 자리인지 detail에 적는다). 2·3번 퀴즈가 활동지 과제가 이미 쓰게 한 문장·풀이를 그대로 다시 물으면 level(L-13: 같은 기능을 다른 문장·다른 수치로). 퀴즈·활동지 과제가 글자 수·낱말 수로 답을 좁히면("두 글자로 쓰시오") quiz(C-42). 전개 활동이 C(도달점)를 목표로 하고 A~B 학생용 확장 활동(발문 또는 활동지 도전 과제)을 1개 이상 두었는지 — 없으면 level. ${SET_KINDS}이 마지막 교수 차시 뒤 단원 평가 차시(kind "assessment", ${SESSION_STEPS})에 함께 있고 교수 차시에는 서·논술형이 없는지(coverage). 발문이 원장이 읽고 그대로 진행할 만큼 구체적이고 if_stuck이 정답을 그대로 말하지 않는지. 교수 차시 활동지 기본·표준·도전이 실제로 난이도 차이가 나는지(level). caution_notes에 오개념이 있는지. 시간 배분이 활동량과 맞는지. 교수 차시의 수업·퀴즈가 단원 평가 문항의 답을 미리 말하지 않는지(C-03). 차시 materials_used가 이 과목 수업과 무관한 대주제 공유 자료를 가리키는지(other) — 이 과목 활동지·발문·퀴즈 어디에도 쓰이지 않는 공유 자료를 단지 대주제가 공유한다는 이유로 적어 넣었으면 짚는다. 공개 예시 단원 수준(L-18~L-21): 발문 2~4개가 모두 회상이거나 if_stuck이 두 발문 이상 같은 일반 문장이면 level(L-18: 관찰 → 추론 → 종합 사다리, 힌트는 발문마다 다르게); 활동지 과제가 발문 문장과 같거나 기본·표준·도전이 같은 수준의 다른 질문일 뿐 인지 수준이 올라가지 않으면 level, 활동 도움말이 답·수치·결론을 담으면 other(L-19); 결함 찾기(flaw_check)가 평가 문항·세트 자료에 쓰였거나 expected에 결함이 적혀 있지 않으면 other; 교수 차시에 feedback_plan이 없거나 확인할 것(다음 차시의 전제)이 없으면 other(L-20); 마지막 교수 차시에 채점 요소 공개 소단계와 lessons[].self_check(요소 이름만, 3~5개 — 활동지 worksheet.self_check와 다른 칸)가 없거나 self_check가 척도 서술·만점·답을 담았으면 other(L-21); 2단계 criteria_draft의 이름이 lesson_map의 criteria_focus 어디에도 글자 그대로 없으면 coverage(L-17 — criteria_focus에 이름을 더 두는 것은 괜찮다).`,
  4: '실제 세상의 통계·수치(처리량·수출입량·가격 등)가 출처 없이 자작으로 적혀 있거나 실제 지명·단체·실존 인물이 지어낸 사례에 쓰였으면 other(C-41). 수치 자료의 합계·비율이 맞는지. 자료가 답을 대신하지 않는지(문항이 요구할 정리·계산 결과나 결론 문장이 있으면 other). 찬반·비교 자료의 균형. 학교급(학년군) 어휘 수준. 표가 한 화면(25행·6열)인지. source가 자작인지. 세트 자료가 문항·차시가 실제로 쓰는 2~4개뿐인지 — 3단계 차시의 materials_used가 가리키지 않는 자료를 늘어놓았거나 공유 자료와 합쳐 5개를 넘으면 other(세트 자료는 문항·차시가 실제로 쓰는 2~4개만 만든다; 공유 자료는 이 과목 문항이 인용할 것만 materials_used에 넣고 나머지는 쓰지 않는다). 자료 안의 지시·사실이 서로 모순되거나 지시 대상이 모호한 문장(예: 가져온 컵을 반납하라)이 있으면 other. 자료 유형이 그 자료가 이끌 사고(재구성 문장·핵심질문·차시의 기능어)에 맞는지(C-33: 추론형은 짧은 대화문·메시지·안내문·광고문·이메일·짧은 글, 주장형은 서로 다른 입장의 짧은 자료 2개·통계 사례·찬반 상황, 비교형은 두 대상 소개문·표·그래프·설명글 2개, 파악형은 연표·사료·기사·요약문·개념도·설명문, 이해·적용형은 실험 결과·생활 사례·그림·도식·조건 제시문) — 예를 들어 비교를 시키는데 비교할 두 대상이나 기준이 자료에 없으면 other. 답이 그대로 드러날 만큼 노골적이거나 근거로 삼을 단서(표현·어조·반복·상황 맥락·수치)가 없어 모호하면 other. 학생에게 낯선 주제면 other.',
  5: `문항마다 예시답안을 채점표로 실제로 채점해 적힌 요소별 점수·총점이 나오는지, 논술형 상/중/하 예시답안 총점에 assumed_short_points(그 예시가 전제한 서술형 문항 점수 ${ASSUMED_SHORT_RANGE})를 더한 세트 총점이 등급표에서 각 밴드에 떨어지는지(rubric; 불일치면 어느 요소가 몇 점 차이인지 detail에 적는다). 서술형 예시답안의 assumed_short_points가 null인지. 문항 lesson_no가 3단계 unit_plan.assessment_plan.summative_placement의 차시(단원 평가 차시)와 같은지(coverage). 문항 ${SET_ITEM_COUNT}개 = ${POINTS_SUM}, 등급표 일치. 두 문항 모두 총체적 상/중/하가 있고 요소별 점수와 어긋나지 않는지(rubric, C-15). 서술형 예시답안이 1~${SHORT_POINTS}점 단계마다 있는지. 문두가 전제문+발문+[배점]이고 사고 순서 = 조건 순서인지. 자료에서 골라 쓰게 하는 발문이 무엇을 고르는지 막연하면("한 가지씩 골라"만 있고 어느 자료에서 어떤 항목(사실·품목·수치)인지 없으면) other. 논술형 situation의 role·audience가 대주제·자료에 나오지 않는 인물이면 other(대주제·자료에 등장하는 사람만). 문항은 자료와 한 덩어리다: materials_used가 문두가 자료를 쓰는 순서와 같은지, stem·conditions가 자료를 문항 안 번호 <자료 1>·<자료 2>로만 가리키는지(세트 자료 ID "자료 A"·"자료 F"로 가리키면 other), 전제문이 <자료 n>마다 무엇인지 한 마디씩 소개하는지(없으면 other). 서술형에 조건(items)이 있으면 other, 논술형 조건이 2~4개가 아니면 other. 채점 요소마다 taught_in(가르친 교수 차시 번호)이 있고, 그 차시(3단계 교수 차시)의 전개 활동·발문·활동지에 그 요소가 평가하는 내용·표현·기능이 실제로 나오는지 — 어느 교수 차시에서도 다루지 않은 표현·기능을 채점하면(예: 차시에서 비교급·최상급을 가르치지 않았는데 "비교 표현 사용"을 채점) coverage(C-39; 채점 요소에서 빼거나 3단계 차시 활동에 먼저 넣어야 한다). 요소 이름은 학생에게 보이므로(평가 요소) 답(수치·결론)을 담으면 other. 3단계 lesson_map.criteria_focus에 적힌 이름이 두 문항의 채점 요소 이름에 글자 그대로 없는데 references에 까닭이 없으면 coverage(L-17 — 마지막 교수 차시 자기 점검표가 그 이름으로 학생에게 보였다; 채점 요소를 더 두는 것은 괜찮다). 채점 요소마다 competency(역량)가 하나 있고 척도 descriptor가 실제로 보는 것과 맞는지 — 빠졌거나 눈에 띄게 어긋나면(예: 계산 결과만 보는 요소에 글로 표현하기) other(C-40; 역량이 고르게 퍼지지 않았다는 것만으로는 짚지 않는다). 조건이 풀이 과정·공식·수치·순서를 담고 있으면 other(조건은 지침만). 문두·조건이 글자 수·낱말 수로 답을 좁히면 other(C-42 — 분량 지침은 해당 없음). 지침은 입장·근거 개수·인용할 자료·형식·분량·초과 응답 규칙이다(C-32). 반면 예시(피해야 할 조건 문구 — 풀이 힌트): "미지수를 정하고 일차방정식을 세울 것"처럼 풀이 방법 자체를 지시하는 문구, "π를 3으로 계산할 것"처럼 계산에 쓸 값을 지정하는 문구, 학생이 채워야 할 값을 미리 짝지어 나열한 표나 목록 — 이런 조건이 있으면 other. length가 셀 수 있는 분량이고 format이 표/문장/문단·종결어미를 밝히는지("제한 없음" 같은 빈 분량이 있으면 other). 척도 descriptor가 관찰 가능한 표현인지, 인접 단계가 부사만 다른지(level). 논술형에 가치·태도 축 요소가 있으면 정당화 가능성 기준인지. 예시 은행 문장을 그대로 베끼지 않았는지(source). 형식·밀도를 위 "예시 문항 전체" 2건(서술형 1·논술형 1)과 견준다: 형식 틀(평가 요소 → 전제문·<자료 n>·발문·[N점] → 조건 → 채점 기준표(요소 × 척도, 총체적) → 예시답안 → 채점 시 유의점) 중 빠진 칸이 있으면 other, 척도 서술이 예시보다 얇으면(단계마다 학생이 무엇을 했고 무엇이 빠졌는지 없이 "정확히/대체로" 같은 정도 표현뿐이면) other, 예시답안이 예시보다 눈에 띄게 짧아 그 점수의 근거를 보여 주지 못하면 other. 예시의 요소 수·배점·조건 개수·조건 내용은 견주지 않는다(이 세트 규칙이 우선). 성취기준 이탈 여부. 8문항 자가 점검(성취기준 부합·3범주 반영·상황맥락·고차 사고·채점기준 부합·변별·명료성·채점자 불변성).`,
  6: '비전공자가 따라 할 수 있는 구체성. merge_guide가 3단계 병합 표시와 같은지, per_lesson 수가 차시 수와 같은지. common_errors가 채점표 요소와 연결되는지. 글에 칸 이름(merge_guide·per_lesson·example 같은 영문 필드 이름)이 그대로 있으면 other(C-43). 영어(외국어) 자료·예시답안의 한국어 번역(translations, S-영-08): 영문 자료나 영어 예시답안인데 번역이 없거나 제목·본문·표 칸·예시답안 일부가 빠졌으면 other(번역 누락), 뜻이 원문과 다르게 옮겨졌으면 other(오역 — 어느 문장인지 detail에 적는다), 원문의 수치·고유명사가 번역에서 바뀌거나 빠졌으면 other(수치 불일치). 한국어 자료만 있는 세트에서 translations가 비어 있는 것은 정상이다.',
  7: `문장이 활동명으로 시작하는지, 근거 없는 인성 평가가 없는지, 학부모가 읽어도 어색하지 않은지, 부정 서술어·비교·단독 평어가 없는지(notice). 문장이 '~습니다'·'~봅시다'로 끝나 말투가 하나인지 — '~요' 말투가 섞이면 notice(N-13). per_lesson 수가 차시 수와 같고 단원 평가 차시에만 criteria_phrases가 있는지(두 문항의 요소 전부). criteria_phrases의 요소명이 5단계 채점표와 같은지. home_study_suggestion이 혼자 실행 가능한 구체 행동인지.`,
}
/**
 * 검토에 붙이는 이전 단계(확정본). 검토 초점이 실제로 대조하는 단계만 넣는다 — 전부 넣으면 5~7단계 검토 입력이 4만 자를 넘는다.
 * 2→1(추천 이유), 3→2(재구조화·목표), 4→3(자료가 쓰일 차시), 5→3·4(평가 배치·자료), 6→3·4·5(병합 표시·영문 자료 원문(번역 대조, S-영-08)·채점표), 7→3·5(차시·퀴즈 수, 채점표 요소명).
 */
const REVIEW_PRIOR: Record<Stage, number[]> = { 0: [], 1: [], 2: [1], 3: [2], 4: [3], 5: [3, 4], 6: [3, 4, 5], 7: [3, 5] }
/** 대주제 공유 자료(prior.shared_materials)를 같이 보여 줄 검토 단계: 4(공유 수치를 그대로 썼는지)·5(문항이 공유 자료 ID를 참조할 수 있음). */
const REVIEW_SHARED_MATERIALS = new Set<Stage>([3, 4, 5])

type Rec = Record<string, unknown>
const isRec = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v)
const dropKeys = (o: unknown, keys: string[]): unknown => (isRec(o) ? Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k))) : o)
/** 3단계 확정본의 차시마다 fn 을 적용한다(lessons 배열만 손댄다). */
const mapLessons = (fn: (l: unknown) => unknown) => (o: unknown): unknown => (isRec(o) && Array.isArray(o.lessons) ? { ...o, lessons: o.lessons.map(fn) } : o)
/** 5단계 확정본에서 등급표·피드백 틀·참고 목록과 문항마다의 A~E 구간을 뺀다(지침서는 쓰지 않는다). */
const dropAssessmentExtras = (o: unknown): unknown => {
  if (!isRec(o)) return o
  const base = dropKeys(o, ['grade_boundaries', 'feedback_templates', 'references']) as Rec
  return Array.isArray(base.items) ? { ...base, items: base.items.map((it) => dropKeys(it, ['level_map'])) } : base
}
/** o[key] 가 있을 때만 fn 을 적용한다(없는 키를 새로 만들지 않는다). */
const mapKey = (o: Rec, key: string, fn: (v: unknown) => unknown): Rec => (key in o ? { ...o, [key]: fn(o[key]) } : o)
const mapArray = (keys: string[]) => (v: unknown): unknown => (Array.isArray(v) ? v.map((x) => dropKeys(x, keys)) : v)
/**
 * 5단계(문항)가 쓰지 않는 3단계 차시 칸(2026-10-02, 5단계 입력이 45k 가드 턱밑·검토 52~53k). 문항 설계·검토가 차시에서 보는 것은 taught_in 의
 * 근거(전개 활동·발문·활동지 과제), 퀴즈 문항·정답·수준·역량(C-40 역량 분포, 답 겹침), 단원 평가 차시의 자료·시간, 마지막 차시의 self_check 이름이다.
 * 뺀 것: feedback_plan(6·7단계용), caution_notes·materials_needed(교사 운영 메모·준비물), images(첨부 ID), mergeable_with·merge_note(6단계 병합 안내용),
 * flow.intro·wrapup(도입·정리 불릿 — 가르친 내용은 전개에 있다), 발문 if_stuck(막힐 때 힌트), 퀴즈 explanation(해설)·type·choices(L-09 상수 "short"·null),
 * 활동지 worksheet.self_check(활동지 자기평가 문장 — 채점 요소 이름은 lessons[].self_check 에 있다).
 */
const pruneLessonForItems = (l: unknown): unknown => {
  if (!isRec(l)) return l
  let out = dropKeys(l, ['feedback_plan', 'caution_notes', 'materials_needed', 'images', 'mergeable_with', 'merge_note']) as Rec
  out = mapKey(out, 'flow', (f) => dropKeys(f, ['intro', 'wrapup']))
  out = mapKey(out, 'teacher_script', (t) => (isRec(t) ? mapKey(t, 'questions', mapArray(['if_stuck'])) : t))
  out = mapKey(out, 'formative_check', (f) => (isRec(f) ? mapKey(f, 'quiz', mapArray(['explanation', 'type', 'choices', 'keywords', 'partial_note', 'criteria_ref', 'language_form'])) : f))   // keywords(L-22)·partial_note(L-25)는 채점용, criteria_ref(L-10)는 lesson_map.criteria_focus 에 있다 — 5단계는 쓰지 않는다
  out = mapKey(out, 'worksheet', (w) => dropKeys(w, ['self_check']))
  return out
}
/**
 * 5단계가 쓰지 않는 2단계 칸: prerequisites(선수 학습), key_question_candidates(고른 핵심질문은 3단계 unit_plan.set_key_question 에 있다),
 * 성취기준마다의 original_text(머리말 "성취기준(원문)"에 같은 문장이 있다)·reason_note(재구조화 해설 — 2단계 검토용).
 */
const pruneStage2ForItems = (o: unknown): unknown => {
  if (!isRec(o)) return o
  return mapKey(dropKeys(o, ['prerequisites', 'key_question_candidates']) as Rec, 'standards', mapArray(['original_text', 'reason_note']))
}
/**
 * 7단계(안내장)가 쓰지 않는 칸: 3단계 차시의 준비물·이미지·병합 표시·시간 배분·발문 힌트(안내장은 활동명·퀴즈·피드백 계획·채점 요소 이름을 쓴다),
 * 5단계의 예시답안·A~E 구간·등급표·참고 목록(criteria_phrases 는 채점표 요소 이름·척도 서술로 쓴다; 등급·점수는 안내장에 적지 않는다).
 */
const pruneLessonForNotice = (l: unknown): unknown => {
  if (!isRec(l)) return l
  let out = dropKeys(l, ['materials_needed', 'images', 'mergeable_with', 'merge_note', 'time_budget', 'language_focus']) as Rec
  out = mapKey(out, 'formative_check', (f) => (isRec(f) ? mapKey(f, 'quiz', mapArray(['keywords', 'partial_note', 'criteria_ref', 'language_form'])) : f))   // keywords(L-22)·partial_note(L-25)·criteria_ref(L-10)는 채점·설계용 — 안내장은 쓰지 않는다
  return mapKey(out, 'teacher_script', (t) => (isRec(t) ? mapKey(t, 'questions', mapArray(['if_stuck'])) : t))
}
const dropAssessmentForNotice = (o: unknown): unknown => {
  if (!isRec(o)) return o
  const base = dropKeys(o, ['grade_boundaries', 'references']) as Rec
  return Array.isArray(base.items) ? { ...base, items: base.items.map((it) => dropKeys(it, ['level_map', 'exemplar_answers'])) } : base
}
/**
 * 단계별로 prior 에서 그 단계가 쓰지 않는 칸을 뺀다 — 교육청 지침 칸(feedback_plan·prerequisites 등, 2026-10-01)이 더해지며 5·6단계 입력이
 * 45k자 가드를 넘었다. 5단계(문항): pruneLessonForItems·pruneStage2ForItems(위 주석). 6단계(지침서): 등급표·피드백 틀·
 * 참고 목록·A~E 구간은 지침서가 받아 쓰지 않는다(채점 안내는 채점표·예시답안으로 쓴다). 7단계(안내장): pruneLessonForNotice·dropAssessmentForNotice.
 * 생성과 검토가 같은 pruning 을 쓴다(priorBlockFor). 크기 가드: tests/prompts.test.ts(5단계 생성 ≤ 41k·검토 ≤ 48k, 6단계 < 45k, 7단계 검토 ≤ 48k).
 */
const PRIOR_PRUNE: Partial<Record<Stage, Record<string, (o: unknown) => unknown>>> = {
  5: { stage3: mapLessons(pruneLessonForItems), stage2: pruneStage2ForItems },
  // 6단계는 3단계에서 차시(병합 표시·흐름·피드백 계획)만 쓴다 — unit_plan(차시 구성표·평가 계획)은 뺀다
  // criteria_ref(L-10)·partial_note(L-25, 2026-11-13)도 뺀다 — unit_plan 을 빼면 가리키는 lesson_map.criteria_focus 가 없고, 부분 답의 모습은 채점용이며, 6단계 검토 입력이 45k 가드 턱밑이다
  6: { stage3: (o) => mapLessons((l) => (isRec(l) ? mapKey(l, 'formative_check', (f) => (isRec(f) ? mapKey(f, 'quiz', mapArray(['criteria_ref', 'partial_note', 'language_form'])) : f)) : l))(dropKeys(o, ['unit_plan'])), stage5: dropAssessmentExtras },
  7: { stage3: mapLessons(pruneLessonForNotice), stage5: dropAssessmentForNotice },
}

/** 생성(GENERATE_PRIOR)·검토(REVIEW_PRIOR)가 같이 쓴다. scope 는 머리말 괄호 안 문구. stage 가 있으면 PRIOR_PRUNE 을 적용한다. */
function priorBlockFor(ctx: Ctx, stages: number[], extraKeys: string[] = [], scope = '검토에 필요한 단계만', labels: Record<string, string> = {}, stage?: Stage): string {
  const keys = [...stages.map((n) => `stage${n}`), ...extraKeys].filter((k) => ctx.prior[k] !== undefined)
  if (keys.length === 0) return ''
  const prune = stage !== undefined ? PRIOR_PRUNE[stage] ?? {} : {}
  // 목표 언어 형식(S-영-11): 후보 전체와 고른 이름은 JSON 으로 싣지 않는다 — 고른 것만 englishFormsBlock 이 보여 준다(고르지 않은 후보가 뒤 단계에 새지 않게)
  const base = (k: string) => (k === 'stage2' ? dropKeys(ctx.prior[k], ['language_form_candidates', 'language_forms']) : ctx.prior[k])
  return `\n\n지금까지 확정된 내용(${scope}):\n${JSON.stringify(Object.fromEntries(keys.map((k) => [labels[k] ?? k, prune[k] ? prune[k](base(k)) : base(k)])), null, 1)}`
}
/** prior 블록의 키 이름표 — 영어 세트(S-영-09)만 공유 자료를 "원본(한국어, 학생에게 주지 않음)"으로 보여 준다. */
function sharedLabels(ctx: Ctx): Record<string, string> {
  return englishVersionMode(ctx) ? { shared_materials: ENGLISH_SHARED_LABEL } : {}
}

const REVIEWER = '당신은 이제 검토자다. 생성 결과가 규칙을 지켰는지 검사하고 pass/issues로만 답한다. 문제가 없으면 pass=true, issues=[]. issues[].kind는 fidelity·grade_level·coverage·quiz·rubric·level·source·notice·other 중 하나. grade_level은 학교급이 실제로 틀린 경우(예: 중학교 세트에 고등학교·초등학교 성취기준이나 내용)에만 쓴다 — 성취기준은 학년군 단위라 같은 학년군 안의 학년 차이는 grade_level이 아니다.'

export function buildReviewPrompt(stage: Stage, ctx: Ctx, output: unknown) {
  // 규칙은 첫 블록(캐시), 검토자 지시는 둘째 블록(캐시 없음) → 같은 과목의 생성·검토가 같은 캐시 항목을 공유한다
  const system: string[] = [rulesFor(ctx.subject), REVIEWER]
  const prior = priorBlockFor(ctx, REVIEW_PRIOR[stage], REVIEW_SHARED_MATERIALS.has(stage) ? ['shared_materials'] : [], undefined, sharedLabels(ctx), stage)
  const user = `${header(ctx)}${knowledgeBlocks(stage, ctx)}${gradeUnitsBlock(stage, ctx)}${englishFormsBlock(stage, ctx)}${prior}\n\n검토 초점: ${reviewFocusFor(stage, ctx)}${stage === 1 ? schoolCodeNote(ctx) : ''}\n\n생성 결과:\n${JSON.stringify(output, null, 1)}`
  return { system, user, fixtureKey: fixtureKeyFor(stage, 'review', ctx) }
}
