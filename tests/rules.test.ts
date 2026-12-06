import { describe, it, expect } from 'vitest'
import { COMPETENCIES, COMPETENCY_MEANING } from '@/lib/studio/competency'
import { readFileSync } from 'node:fs'
import { rulesFor, allRuleIds, COMMON_RULES, LESSON_RULES, SUBJECT_RULES, NOTICE_RULES, NOTICE_PROMPT_RULES, GRADING_RULES_V2, GRADING_PROMPT_RULES } from '@/lib/studio/prompts/rules/index'

describe('rules v2', () => {
  it('every rule id is unique and appears exactly once in the spec appendix', () => {
    const ids = allRuleIds()
    expect(new Set(ids).size).toBe(ids.length)
    const spec = readFileSync('docs/superpowers/specs/2026-09-25-item-studio-v2-design.md', 'utf8')
    for (const id of ids) expect(spec.split(`| ${id} |`).length - 1, id).toBe(1)
    // 부록 A: 공통 38(C-31 대표 확정값, C-32 조건=지침(2026-09-26), C-33 자료 설계·유형(대표 연수 2기), C-34·C-36·C-37 경기2025, C-39 배운 것만 채점·C-40 역량 꼬리표(대표 2026-09-29) 포함) + 차시 21(L-13 정답 노출·활동지 되풀이 금지, 2026-10-01 영어 세트 검토; L-14~L-21 교육청 재구성 예시 자료집 G-1~G-8, 대표 2026-10-01) + 과목 40(국6·수7·사7·역3·과8·영9 — S-영-08 번역·S-영-09 공동 자료 영어판(대표 2026-09-29), S-사-07 사회 통합(대표 2026-09-30)) + 채점 10(G-10 경기2025) + 안내장 12 = 121
    expect(ids.length).toBe(42 + 25 + 50 + 10 + 13)   // S-영-15 영어 쓰기 단계(대표 2026-12-06);   // S-영-11~14 목표 언어 형식(대표 2026-11-14);   // L-24·L-25 와 과목별 퀴즈 줄 다섯(S-국-07·S-영-10·S-수-08·S-사-08·S-과-09, 대표 2026-11-13);   // C-41 자료의 사실성(대표 2026-10-03), C-42 글자 수로 답을 유도하지 않는다(대표 2026-10-05), N-13 안내장 말투 통일·C-43 안쪽 칸 이름 금지(대표 2026-10-06), C-44 학년 교과서 단원·성취기준 원문 안에서(대표 2026-10-07), L-22 단답형 정답 표기 여러 꼴 + 핵심어(대표 2026-10-12), L-23 구 정답 퀴즈의 답 조건(대표 2026-11-06)
  })
  it('the spec appendix has no rule row that the code lacks', () => {
    const spec = readFileSync('docs/superpowers/specs/2026-09-25-item-studio-v2-design.md', 'utf8')
    const appendix = spec.slice(spec.indexOf('## 부록 A'), spec.indexOf('## 부록 B'))
    const specIds = [...appendix.matchAll(/^\| ([CLGN]-\d{2}|S-[^-|]+-\d{2}) \|/gm)].map((m) => m[1])
    expect(specIds.slice().sort()).toEqual(allRuleIds().slice().sort())
  })
  it('rulesFor joins common + lesson + subject rules with ids, excludes 운영(O) rules, and stays stable', () => {
    const math = rulesFor('수학')
    expect(math).toMatch(/^C-01 /m); expect(math).toMatch(/^L-05 /m); expect(math).toMatch(/^S-수-01 /m)
    expect(math).not.toMatch(/S-국-01/); expect(math).not.toMatch(/^C-23 /m)
    expect(rulesFor('수학')).toBe(rulesFor('수학'))
    expect(rulesFor('한국사')).toMatch(/S-역-01/); expect(rulesFor('세계사')).toMatch(/S-역-01/)
    expect(rulesFor('')).not.toMatch(/^S-/m)
  })
  it('keeps the owner-bound numbers in the text', () => {
    const all = COMMON_RULES.concat(Object.values(SUBJECT_RULES).flat()).map((r) => r.text).join('\n')
    expect(all).toMatch(/서술형 1문항\(6점, 채점 요소 2~3개\) \+ 논술형 1문항\(16점, 4요소 × 0~4점\) = 22점/)
    expect(all).toMatch(/4요소 × 0~4점/)
    expect(NOTICE_RULES.map((r) => r.id)).toEqual(Array.from({ length: 13 }, (_, i) => `N-${String(i + 1).padStart(2, '0')}`))
    expect(GRADING_RULES_V2.map((r) => r.id)[0]).toBe('G-01')
  })
  it('세트 구조 (대표 2026-09-26): C-31·C-15·C-14·L-09 와 과목 규칙이 서술형 1 + 논술형 1, 단원 평가 차시를 말한다', () => {
    const text = (id: string) => [...COMMON_RULES, ...LESSON_RULES, ...Object.values(SUBJECT_RULES).flat()].find((r) => r.id === id)!
    expect(text('C-31').tags).toContain('대표'); expect(text('C-31').text).toMatch(/두 문항 모두 분석적 \+ 총체적/); expect(text('C-31').text).toMatch(/0~6/)
    expect(text('C-15').text).toMatch(/서술형·논술형 모두/); expect(text('C-15').text).not.toMatch(/holistic=null|분석적 하나만/); expect(text('C-15').tags).toContain('대표')
    expect(text('C-14').text).toMatch(/6점이면 6·5·4·3·2·1/)
    const l09 = text('L-09').text
    expect(l09).toMatch(/마지막 교수 차시까지 모두/); expect(l09).toMatch(/단원 평가 차시/); expect(l09).toMatch(/서술형 작성 15/); expect(l09).toMatch(/논술형 작성 35/)
    expect(l09).not.toMatch(/서술형1·2|논술형을 배치한 차시는 마무리 퀴즈 0문항/)
    // 대표 2026-09-26: 서논술 과정이라 객관식은 없다 — 퀴즈는 단답형만(L-09·L-10), 어느 규칙도 선택형 퀴즈를 말하지 않는다
    expect(l09).toMatch(/모두 단답형 — 낱말·수치·짧은 구·한 문장을 직접 쓰는 문항, 선택지 없음/); expect(l09).not.toMatch(/선택형/)
    expect(text('L-10').text).toMatch(/3문항은 모두 단답형이되 자리마다 역할이 다르고/)
    // 필수 용어는 문두(전제문·발문)에 — 조건에 쓰지 않는다(C-32와 충돌 해소, 리드 판정 2026-09-26)
    expect(text('S-과-03').text).toMatch(/문두/); expect(text('S-과-03').text).toMatch(/조건에는 쓰지 않/)
    expect(text('S-영-05').text).toMatch(/C-32/)
    expect(text('S-수-02').text).not.toMatch(/저배점\(3점\)/)
    const all = [...COMMON_RULES, ...LESSON_RULES, ...Object.values(SUBJECT_RULES).flat()].map((r) => r.text).join('\n')
    expect(all).not.toMatch(/서술형 2개|서술형1|서술형2|서술형 두 문항/)
    expect(all).not.toMatch(/선택형\/단답형|선택형 퀴즈/)
    const spec = readFileSync('docs/superpowers/specs/2026-09-25-item-studio-v2-design.md', 'utf8')
    for (const id of ['C-14', 'C-15', 'C-31', 'L-05', 'L-08', 'L-09', 'L-10', 'S-수-01', 'S-수-02', 'S-과-03', 'S-영-05']) {
      const r = text(id)
      const row = spec.split('\n').find((line) => line.startsWith(`| ${id} |`))!
      // 이번에 고친 행은 스펙 부록 A 문장이 코드 문장과 글자까지 같다
      expect(row, id).toContain(`| ${id} | ${r.text} |`)
    }
  })
  it('L-10·L-08 (대표 2026-09-26, "차시 설계나 퀴즈가 너무 쉬운 수준이 아닌지"): 퀴즈 3문항은 성취수준 D~E·C·B 하나씩, 문장 베끼기 금지; 전개는 C 목표 + A~B 확장 1개; 스펙 부록 A 행과 같은 문장', () => {
    const spec = readFileSync('docs/superpowers/specs/2026-09-25-item-studio-v2-design.md', 'utf8')
    const row = (id: string) => spec.split('\n').find((line) => line.startsWith(`| ${id} |`))!
    const l10 = LESSON_RULES.find((r) => r.id === 'L-10')!
    expect(l10.nature).toBe('PS'); expect(l10.tags).toContain('대표')
    // 대표 2026-11-13: 수준은 자리의 역할 — 1번 핵심 지식(D~E)·2번 과목답게 해 보기(C)·3번 단원 평가 디딤돌(B). 자세한 문구는 tests/quiz-roles.test.ts
    for (const s of ['3문항은 모두 단답형이되 자리마다 역할이 다르고', '1번 핵심 지식(D~E)', '2번 과목답게 해 보기(C)', '3번 단원 평가 디딤돌(B)',
      'level_ref', '정답이 자료·대본에 그대로 적힌 문장을 옮겨 적는 문항은 금지']) expect(l10.text, s).toContain(s)
    expect(l10.text).not.toMatch(/워밍업|단일 조회/)
    expect(row('L-10')).toBe(`| L-10 | ${l10.text} | P+S | [WP11-3][WP11-9][대표] |`)
    const l08 = LESSON_RULES.find((r) => r.id === 'L-08')!
    expect(l08.text).toContain('전개 활동은 C(도달점)를 목표로 하고 A~B 학생용 확장 활동(발문 또는 활동지 도전 과제) 1개를 포함한다')
    expect(l08.tags).toContain('대표')
    expect(row('L-08')).toBe(`| L-08 | ${l08.text} | P+S | [WP7 §3(e)][WP1 §5][대표] |`)
    // 생성 프롬프트 규칙 블록에 들어간다
    expect(rulesFor('수학')).toMatch(/^L-10 퀴즈는 그 차시 성취기준의 기능어/m)
    expect(rulesFor('과학')).toMatch(/^L-08 .*A~B 학생용 확장 활동/m)
  })
  it('C-32 (대표 2026-09-26): 조건은 지침이지 풀이 힌트가 아니고 논술형에만 둔다; C-11은 풀이 단계 쪼개기를 뜻하지 않는다', () => {
    const c32 = COMMON_RULES.find((r) => r.id === 'C-32')!
    expect(c32.tags).toEqual(['대표', 'v2-0926']); expect(c32.nature).toBe('PS')
    for (const s of ['지침이지 풀이 힌트가 아니다', '논술형', '서술형에는 조건을 두지 않는다', '2~4개', '입장', '근거 개수', '인용할 자료', '분량', '초과 응답', '계산식', '반올림', '순서', '결론']) expect(c32.text, s).toContain(s)
    const c11 = COMMON_RULES.find((r) => r.id === 'C-11')!.text
    expect(c11).not.toMatch(/행동 동사 단위로 쪼개/); expect(c11).toMatch(/요건 하나당 한 줄/)
    expect(COMMON_RULES.find((r) => r.id === 'C-01')!.text).toMatch(/빈 배열/)
    // 과목 규칙도 서술형 조건·풀이 힌트를 요구하지 않는다
    const subj = Object.values(SUBJECT_RULES).flat().map((r) => r.text).join('\n')
    expect(subj).not.toMatch(/핵심 채점 포인트를 조건에 명시/); expect(subj).not.toMatch(/조건 3~5개/); expect(subj).not.toMatch(/서술형은 조건-점수/)
    const spec = readFileSync('docs/superpowers/specs/2026-09-25-item-studio-v2-design.md', 'utf8')
    expect(spec).toContain(`| C-32 | ${c32.text} |`)
  })
})

// 대표 연수 2기 실습-2(2026-09-02): 핵심질문 6단계(p.3~14) → L-04, 자료 설계·유형(p.15~17) → C-33. 스펙 부록 A 행은 코드 문장과 글자까지 같다.
describe('대표 연수 2기: L-04 핵심질문 6단계, C-33 자료 설계·유형', () => {
  const spec = readFileSync('docs/superpowers/specs/2026-09-25-item-studio-v2-design.md', 'utf8')
  const row = (id: string) => spec.split('\n').find((line) => line.startsWith(`| ${id} |`))!
  it('L-04 names the 6 steps, the two axes (무엇인가 + 어떻게 알 수 있는가), 주장·감상 as 입장/인상 + 근거, reuse across materials, and "not an item sentence"', () => {
    const l04 = LESSON_RULES.find((r) => r.id === 'L-04')!
    expect(l04.nature).toBe('P'); expect(l04.tags).toContain('대표-연수2기')
    for (const s of ['6단계', '기능어', '핵심 이해', '질문형', '수업 전체를 끌고 가는지', '문항과 구분', '"무엇인가?" + "어떻게 알 수 있는가?"',
      '그렇게 판단할 수 있는 단서는 무엇인가', '무엇이 같고 다르며', '주장한다는 입장 + 근거', '감상한다는 인상 + 근거', '자료를 바꿔도 반복해 쓸 수 있고',
      '단원 평가 문항', '문항 문장이 아니므로', '자료 지시·응답 방식', '도입 제시·전개 상기·정리 재확인']) expect(l04.text, s).toContain(s)
    expect(row('L-04')).toContain(`| L-04 | ${l04.text} |`)
    expect(row('L-04')).toContain('[대표-연수2기]')
  })
  it('C-33 carries the material type table by 기능어 and the design principles (PS, 대표-연수2기), and reaches the generation prompt', () => {
    const c33 = COMMON_RULES.find((r) => r.id === 'C-33')!
    expect(c33.nature).toBe('PS'); expect(c33.tags).toEqual(['대표-연수2기'])
    for (const s of ['형식보다 사고를 먼저', '기능어 → 핵심 단서 → 최종 답안의 방향',
      '추론형은 짧은 대화문·메시지·안내문·광고문·이메일·짧은 글', '주장형은 서로 다른 입장이 드러나는 짧은 자료 2개·통계 사례·찬반 상황 자료',
      '비교형은 두 대상 소개문·표·그래프·설명글 2개', '파악형은 연표·사료·기사·요약문·개념도·설명문', '이해·적용형은 실험 결과·생활 사례·그림·도식·조건 제시문',
      '친숙하게', '노골적이지도 너무 모호하지도', '표현·어조·반복·상황 맥락']) expect(c33.text, s).toContain(s)
    expect(row('C-33')).toContain(`| C-33 | ${c33.text} | P+S | [대표-연수2기] |`)
    expect(rulesFor('과학')).toMatch(/^C-33 자료는 형식보다 사고를 먼저/m)
    // 태그 범례에 출처가 있다
    expect(spec).toContain('`[대표-연수2기]` 대표 교사 연수 2기 실습-2')
  })
  it('C-32 cites the material by its item-local number (<자료 1>), not by a set letter', () => {
    const c32 = COMMON_RULES.find((r) => r.id === 'C-32')!.text
    expect(c32).toContain('<자료 1>의 수치를 근거로'); expect(c32).not.toContain('자료 B의 수치')
  })
})

describe('학년 선택(대표 2026-09-26): 규칙은 학교급(학년군) 수준을 말한다', () => {
  const all = [...COMMON_RULES, ...LESSON_RULES, ...Object.values(SUBJECT_RULES).flat()]
  const spec = readFileSync('docs/superpowers/specs/2026-09-25-item-studio-v2-design.md', 'utf8')
  it('C-24 says 교육과정 학교급(학년군) 수준 and S-영-07·S-국-01·S-수-05·S-수-06 no longer pin 중1; spec 부록 A rows are identical', () => {
    const c24 = all.find((r) => r.id === 'C-24')!
    expect(c24.text).toContain('교육과정 학교급(학년군) 수준')
    expect(c24.text).not.toMatch(/교육과정 학년 수준/)
    expect(c24.tags).toContain('v2-0926')
    const e07 = all.find((r) => r.id === 'S-영-07')!
    expect(e07.text).not.toMatch(/중1/); expect(e07.text).toMatch(/학년군/)
    const pinned = ['S-국-01', 'S-수-05', 'S-수-06'].map((id) => all.find((r) => r.id === id)!)
    expect(pinned[0].text).toContain('중학교는 각 200~400자'); expect(pinned[1].text).toContain('중학교는 선택')
    expect(pinned[2].text).toContain('학년을 정하지 않았으면 성취기준 원문에')
    for (const r of [c24, e07, ...pinned]) {
      const row = spec.split('\n').find((line) => line.startsWith(`| ${r.id} |`))!
      expect(row, r.id).toContain(`| ${r.id} | ${r.text} |`)
    }
  })
  it('no generation rule pins a single grade (중1·N학년) — 학생 학년 어휘(채점 G-05)는 학생 학년이라 그대로', () => {
    const text = all.map((r) => r.text).join('\n')
    expect(text).not.toMatch(/중1은|중1 이하|중1 어휘|[1-6]학년 /)
    expect(text).not.toMatch(/교육과정 학년 수준/)
  })
})

// 경기 논술형 평가 장학자료(2025.7, WP9 §7) 채택분 — 대표님 결정 불필요(2026-09-25). C-35(분량 미감점)·조건 0개 허용(C-32 개정안)은 대표님 결정 대기(docs/STATUS.md), 채택하지 않는다.
describe('경기2025: 사다리 설계·동점 두 줄·답안 틀·오류 이월·과학 타당성, C-14 입장별 예시답안 보강', () => {
  const all = [...COMMON_RULES, ...LESSON_RULES, ...Object.values(SUBJECT_RULES).flat()]
  const spec = readFileSync('docs/superpowers/specs/2026-09-25-item-studio-v2-design.md', 'utf8')
  const row = (id: string) => spec.split('\n').find((line) => line.startsWith(`| ${id} |`))!
  it('C-34·C-36·C-37 exist with the 경기2025 tag and reach the generation prompt (rulesFor)', () => {
    const c34 = all.find((r) => r.id === 'C-34')!
    expect(c34.nature).toBe('PS'); expect(c34.tags).toContain('경기2025')
    expect(c34.text).toContain('사다리'); expect(c34.text).toContain('앞부분'); expect(c34.text).toContain('뒷부분')
    const c36 = all.find((r) => r.id === 'C-36')!
    expect(c36.nature).toBe('PS'); expect(c36.tags).toContain('경기2025')
    expect(c36.text).toContain('X만 충족'); expect(c36.text).toContain('Y만 충족'); expect(c36.text).toContain('같은 점수의 두 줄')
    const c37 = all.find((r) => r.id === 'C-37')!
    expect(c37.nature).toBe('P'); expect(c37.tags).toContain('경기2025')
    expect(c37.text).toContain('답안 틀'); expect(c37.text).toContain('[A][B]')
    for (const r of [c34, c36, c37]) {
      expect(row(r.id), r.id).toContain(`| ${r.id} | ${r.text} |`)
      expect(rulesFor('수학'), r.id).toMatch(new RegExp(`^${r.id} `, 'm'))
    }
  })
  it('C-14 is amended in place (no new id) to add one exemplar per position when students choose a side; spec row identical', () => {
    const c14 = all.find((r) => r.id === 'C-14')!
    expect(c14.text).toContain('입장을 선택하는 논술형은 입장별로 예시답안을 각 1편씩 만든다')
    expect(c14.text).toMatch(/6점이면 6·5·4·3·2·1/)
    expect(c14.tags).toContain('경기2025')
    expect(row('C-14')).toContain(`| C-14 | ${c14.text} |`)
  })
  it('C-38 ("피드백 시 유의점" 필드안) is NOT a new schema field — AssessmentItem has no dedicated place for it, so its text is folded into C-16 (rubric.notes guidance) instead; no C-38 id exists', () => {
    expect(all.some((r) => r.id === 'C-38')).toBe(false)
    const c16 = all.find((r) => r.id === 'C-16')!
    expect(c16.text).toContain('전용 칸이 없으므로'); expect(c16.text).toContain('피드백 시 유의점')
    expect(c16.tags).toContain('경기2025')
    expect(row('C-16')).toContain(`| C-16 | ${c16.text} |`)
  })
  it('G-10 (오류 이월 인정) is a grading rule and reaches GRADING_PROMPT_RULES; spec row identical', () => {
    const g10 = GRADING_RULES_V2.find((r) => r.id === 'G-10')!
    expect(g10.nature).toBe('P'); expect(g10.tags).toContain('경기2025')
    expect(g10.text).toContain('오류 이월 인정')
    expect(GRADING_PROMPT_RULES).toMatch(/^G-10 /m)
    expect(row('G-10')).toContain(`| G-10 | ${g10.text} |`)
  })
  it('S-과-08 (과학 타당성 평가 소문항) exists, distinct from C-27, and reaches the 과학 generation prompt; spec row identical', () => {
    const s08 = SUBJECT_RULES['과학'].find((r) => r.id === 'S-과-08')!
    expect(s08.nature).toBe('P'); expect(s08.tags).toContain('경기2025')
    expect(s08.text).toContain('가치 판단만 한 의견을 정답으로 인정하지 않는다')
    expect(row('S-과-08')).toContain(`| S-과-08 | ${s08.text} |`)
    expect(rulesFor('과학')).toMatch(/^S-과-08 /m)
  })
  it('C-35(분량 미감점)와 조건 0개 허용(C-32 개정안)은 채택하지 않는다 — 대표님 결정 대기', () => {
    expect(all.some((r) => r.id === 'C-35')).toBe(false)
    const c32 = all.find((r) => r.id === 'C-32')!
    expect(c32.text).toContain('논술형 문항에만 2~4개')
    const docs = readFileSync('docs/STATUS.md', 'utf8')
    expect(docs).toContain('C-35')
  })
})

// 2026-10-01 영어 세트 실제 검토: 정답 "Bring your own cup"이 전개 문장에, "plastic cups"가 발문 예상 답에 그대로; 활동지 도전 과제 = 퀴즈 3; B라고 붙인 퀴즈가 회상.
describe('L-13 퀴즈 정답 노출·활동지 되풀이 금지 (2026-10-01 영어 세트 검토)', () => {
  const spec = readFileSync('docs/superpowers/specs/2026-09-25-item-studio-v2-design.md', 'utf8')
  const row = (id: string) => spec.split('\n').find((line) => line.startsWith(`| ${id} |`))!
  it('exists as PS/v2-1001 in the lesson rules; spec row identical; tag in the legend; reaches every subject prompt', () => {
    const l13 = LESSON_RULES.find((r) => r.id === 'L-13')!
    expect(l13.nature).toBe('PS'); expect(l13.tags).toEqual(['v2-1001'])
    for (const s of ['전개·발문·활동지 문장에 그대로 적혀 있지 않아야', '옮겨 적으면 답이 되는 구·문장 금지', '1번 핵심 지식이 가르친 낱말·표현을 묻는 것은 예외', '2·3번은 활동지가 이미 쓰게 한 문장·풀이를 그대로 다시 묻지 않는다', '활동지와 퀴즈는 서로 다른 것을 확인한다']) expect(l13.text, s).toContain(s)
    expect(row('L-13')).toBe(`| L-13 | ${l13.text} | P+S | [v2-1001] |`)
    expect(spec).toContain('`[v2-1001]` 2026-10-01 영어 세트 실제 검토')
    for (const subject of ['수학', '과학', '영어']) expect(rulesFor(subject)).toMatch(/^L-13 퀴즈 정답\(구·문장\)은/m)
    expect(LESSON_RULES).toHaveLength(25)   // L-24·L-25 퀴즈의 성격(대표 2026-11-13);   // L-22 핵심어(대표 2026-10-12), L-23 답 조건(대표 2026-11-06)
  })
})

// 대표 2026-10-01 "교육청 자료(재구성 예시 자료집)에 나온 차시와 문항의 수준을 보고 오류 없는 문항 설계" — wp13-reconstruction-examples.md §4 G-1~G-8 을
// 지침 L-14~L-21 로. G-3 은 L-01 을 유지하고 범위 메모(scope_note)를 더하는 쪽, 결함 찾기는 활동지에서만(둘 다 대표 결정 → [대표] 태그).
describe('L-14~L-21 교육청 재구성 예시 자료집 지침 (대표 2026-10-01)', () => {
  const spec = readFileSync('docs/superpowers/specs/2026-09-25-item-studio-v2-design.md', 'utf8')
  const row = (id: string) => spec.split('\n').find((line) => line.startsWith(`| ${id} |`))!
  const text = (id: string) => LESSON_RULES.find((r) => r.id === id)!
  it('eight rules exist with the 교육청2021 tag (G-3·G-6 also 대표), spec rows identical, legend has the tag, every subject prompt carries them', () => {
    const ids = ['L-14', 'L-15', 'L-16', 'L-17', 'L-18', 'L-19', 'L-20', 'L-21']
    for (const id of ids) {
      const r = text(id)
      expect(r.tags, id).toContain('교육청2021')
      const nat = r.nature === 'PS' ? 'P+S' : r.nature
      expect(row(id), id).toBe(`| ${id} | ${r.text} | ${nat} | ${r.tags.map((t) => `[${t}]`).join('')} |`)
      for (const subject of ['국어', '수학', '사회', '과학', '영어']) expect(rulesFor(subject), `${subject} ${id}`).toMatch(new RegExp(`^${id} `, 'm'))
    }
    expect(text('L-16').tags).toEqual(['교육청2021', '대표']); expect(text('L-19').tags).toEqual(['교육청2021', '대표'])
    expect(spec).toContain('`[교육청2021]` 교육부·시도교육청')
  })
  it('G-1 reason_note·차시 분량, G-2 [지식]/[기능]·prerequisites, G-3 scope_note keeps L-01, G-4 criteria_draft → criteria_focus → taught_in', () => {
    expect(text('L-14').text).toMatch(/reason_note/); expect(text('L-14').text).toMatch(/중심 코드/); expect(text('L-14').text).toMatch(/매개 요소/); expect(text('L-14').text).not.toMatch(/교과서 기준/)   // 2026-10-02: 차시 분량 줄은 검증할 수 없어 뺐다
    expect(text('L-15').text).toMatch(/\[지식\]/); expect(text('L-15').text).toMatch(/\[기능\]/); expect(text('L-15').text).toMatch(/prerequisites/)
    expect(text('L-16').text).toMatch(/좁히지 않는다\(L-01·L-02 유지\)/); expect(text('L-16').text).toMatch(/scope_note/); expect(text('L-16').text).toMatch(/다루지 않는 범위/); expect(text('L-16').text).toMatch(/용어의 뜻/)
    expect(text('L-17').text).toMatch(/criteria_draft/); expect(text('L-17').text).toMatch(/criteria_focus/); expect(text('L-17').text).toMatch(/taught_in\(C-39\)/)
    // 2026-10-02: 초안 3~4개 ≠ 5단계 6~7 요소 모순 해소 — 초안은 요소 이름 꼴의 핵심 이름, criteria_focus·5단계는 이름을 더 둘 수 있고 criteria_focus 이름이 5단계에 없을 때만 어긋남
    for (const s of ['핵심 평가 요소 초안(criteria_draft)을 3~4개', '짧은 명사구', '"~하기" 문장이 아니다', '글자 그대로 들어가고', '이름은 더 둘 수 있다', '요소를 더 둘 수 있다', '5단계 채점 요소에 없을 때만 어긋난 것으로 본다']) expect(text('L-17').text, s).toContain(s)
    expect(text('L-17').text).not.toContain('"~하기" 3~4개')
  })
  it('G-5 발문 사다리·회상은 퀴즈로·if_stuck 다르게, G-6 활동지 ≠ 발문·인지 진행·질문형 도움말·결함 찾기는 활동지에서만, G-7 feedback_plan, G-8 self_check 이름만', () => {
    expect(text('L-18').nature).toBe('P')
    for (const s of ['자료 관찰', '추론', '종합·판단', '퀴즈 1번(핵심 지식)으로 보낸다', 'if_stuck은 발문마다 다르게', '일반 문구 반복 금지', '꼬리 발문']) expect(text('L-18').text, s).toContain(s)
    for (const s of ['발문 문장을 복사하지 않고', '인지 수준만 올라가게', '질문형 활동 도움말', '하 수준 지원', '상 수준 확장', '결함 찾기', '교수 차시 활동지에서만 허용', 'flaw_check: true', '평가 문항·세트 자료에는 넣지 않는다']) expect(text('L-19').text, s).toContain(s)
    for (const s of ['feedback_plan', '다음 차시의 전제', 'who: 개별/모둠/전체', 'sentence_frame', '이전 수행 대비', '성취기준 대비 뒤처짐은 말하지 않는다']) expect(text('L-20').text, s).toContain(s)
    for (const s of ['마지막 교수 차시', '채점 요소 이름', 'lessons[].self_check(활동지의 worksheet.self_check와 다른 칸)', '"나는 ~했다"', '3~5개', '요소 이름만으로', '척도 서술·예시답안·답·결론은 보여 주지 않는다', '배점·만점은 5단계가 정하므로 여기서 말하지 않는다']) expect(text('L-21').text, s).toContain(s)
    expect(text('L-21').text).not.toMatch(/이름.*과 만점/)   // 2026-10-02: 3단계는 배점을 모른다
    // 조건은 지침(C-32)과 같은 결: 도움말에 답·수치·결론을 담지 않는다
    expect(text('L-19').text).toContain('답·수치·결론을 담지 않는')
  })
})

// 대표 2026-09-29(영어 서술형 "비교급·최상급 표현을 쓰면 2점"은 그 표현을 이 단원이나 그 이전에 배웠어야 넣을 수 있다): 채점 요소는 배운 것만.
// C-38은 "피드백 시 유의점" 필드안(C-16에 접음)이라 비워 두고, C-35는 대표님 결정 대기 — 새 규칙은 C-39.
describe('C-39 채점 요소는 교수 차시에서 가르친 것만 (대표 2026-09-29)', () => {
  const spec = readFileSync('docs/superpowers/specs/2026-09-25-item-studio-v2-design.md', 'utf8')
  const row = (id: string) => spec.split('\n').find((line) => line.startsWith(`| ${id} |`))!
  it('exists as PS/대표 with taught_in and the 비교급·최상급 example; spec row identical; reaches the generation prompt; C-35·C-38 stay unused', () => {
    const c39 = COMMON_RULES.find((r) => r.id === 'C-39')!
    expect(c39.nature).toBe('PS'); expect(c39.tags).toEqual(['대표'])
    for (const s of ['교수 차시에서 가르친 내용·표현만 평가한다', 'taught_in', '비교급·최상급', '채점 요소로 넣지 않는다', '3단계 차시 활동에 먼저 있어야 한다']) expect(c39.text, s).toContain(s)
    expect(row('C-39')).toBe(`| C-39 | ${c39.text} | P+S | [대표] |`)
    for (const subject of ['수학', '과학', '영어']) expect(rulesFor(subject)).toMatch(/^C-39 채점 요소는 이 세트의 교수 차시에서/m)
    expect(COMMON_RULES.some((r) => r.id === 'C-35' || r.id === 'C-38')).toBe(false)
  })
})

// 대표 2026-09-29(단원 리포트 R-1, 육각형 6축): 퀴즈 문항·채점 요소마다 역량 꼬리표 하나. C-35·C-38은 비워 둔 번호라 새 규칙은 C-40.
describe('C-40 역량 꼬리표 (대표 2026-09-29, 단원 리포트 6축)', () => {
  const spec = readFileSync('docs/superpowers/specs/2026-09-25-item-studio-v2-design.md', 'utf8')
  const row = (id: string) => spec.split('\n').find((line) => line.startsWith(`| ${id} |`))!
  it('exists as PS/대표 with the six competencies and their plain meanings; spec row identical; reaches the generation prompt; C-35·C-38 stay unused', () => {
    const c40 = COMMON_RULES.find((r) => r.id === 'C-40')!
    expect(c40.nature).toBe('PS'); expect(c40.tags).toEqual(['대표'])
    for (const s of ['역량(competency)을 하나씩', '지식·이해(개념·용어를 안다)', '자료 읽기(표·글·그림에서 정보를 찾는다)', '근거 들어 설명하기(이유·근거를 들어 설명·주장한다)',
      '글로 표현하기(읽는 사람에게 맞게 문장·글로 쓴다)', '과정·기능(계산·절차·탐구 방법을 수행한다)', '가치·태도(가치를 판단하고 실천 의지를 보인다)', '억지로 맞추지 않는다']) expect(c40.text, s).toContain(s)
    for (const c of COMPETENCIES) expect(c40.text).toContain(`${c}(${COMPETENCY_MEANING[c]})`)
    expect(row('C-40')).toBe(`| C-40 | ${c40.text} | P+S | [대표] |`)
    for (const subject of ['수학', '과학', '영어']) expect(rulesFor(subject)).toMatch(/^C-40 퀴즈 문항과 채점 요소에는 역량/m)
    expect(COMMON_RULES.some((r) => r.id === 'C-35' || r.id === 'C-38')).toBe(false)
  })
})

// 대표 2026-09-29 "영어 자료의 경우 비전공 원장님을 위해 영문 자료에 한국어 번역본을 첨부해서 교사용 지침서에 넣어줘"
describe('S-영-08 영문 자료·영어 예시답안 한국어 번역 (대표 2026-09-29)', () => {
  const spec = readFileSync('docs/superpowers/specs/2026-09-25-item-studio-v2-design.md', 'utf8')
  const row = (id: string) => spec.split('\n').find((line) => line.startsWith(`| ${id} |`))!
  it('exists as PS/대표 in the English rules; spec row identical; reaches only the English generation prompt', () => {
    const s08 = SUBJECT_RULES['영어'].find((r) => r.id === 'S-영-08')!
    expect(s08.nature).toBe('PS'); expect(s08.tags).toEqual(['대표'])
    for (const s of ['교사용 지침서', '영문 자료와 영어 예시답안의 한국어 번역', '비전공 원장용', '학생 비공개', '수치·고유명사를 바꾸지 않는다']) expect(s08.text, s).toContain(s)
    expect(row('S-영-08')).toBe(`| S-영-08 | ${s08.text} | [대표] |`)
    expect(rulesFor('영어')).toMatch(/^S-영-08 영어 세트의 교사용 지침서에는/m)
    expect(rulesFor('수학')).not.toMatch(/S-영-08/)
  })
})

// 대표 2026-09-30 "사회, 한국사, 세계사를 따로 분리하지 않고 사회 한 과목으로 묶는다. 사회 서논술은 통합"
describe('S-사-07 사회는 통합 과목 — 사회 세트 프롬프트는 역사 규칙을 함께 싣는다 (대표 2026-09-30)', () => {
  const spec = readFileSync('docs/superpowers/specs/2026-09-25-item-studio-v2-design.md', 'utf8')
  const row = (id: string) => spec.split('\n').find((line) => line.startsWith(`| ${id} |`))!
  it('S-사-07 exists as PS/대표; spec row identical; reaches only the 사회 prompt', () => {
    const s07 = SUBJECT_RULES['사회'].find((r) => r.id === 'S-사-07')!
    expect(s07.nature).toBe('PS'); expect(s07.tags).toEqual(['대표'])
    for (const s of ['사회 세트는 통합 과목이다', '세트가 고른 성취기준의 영역에 맞춰', '경제와 역사', '억지로 섞지 않는다', '역사 규칙(S-역)을 함께 따른다']) expect(s07.text, s).toContain(s)
    expect(row('S-사-07')).toBe(`| S-사-07 | ${s07.text} | [대표] |`)
    expect(rulesFor('수학')).not.toMatch(/S-사-07/)
  })
  it('rulesFor(사회) carries S-사-01..07 and S-역-01..03 under headings that say 역사 is included', () => {
    const social = rulesFor('사회')
    for (const id of ['S-사-01', 'S-사-02', 'S-사-03', 'S-사-04', 'S-사-05', 'S-사-06', 'S-사-07', 'S-역-01', 'S-역-02', 'S-역-03']) expect(social, id).toMatch(new RegExp(`^${id} `, 'm'))
    expect(social).toContain('[사회 — 역사 포함]')
    expect(social).toContain('[사회 — 역사 영역(역사 성취기준을 고른 세트에 적용)]')
    expect(social.indexOf('S-사-07')).toBeLessThan(social.indexOf('S-역-01'))
    // 역사 규칙 문장은 그대로다(스펙 부록 A와 같은 ID·문장)
    for (const r of SUBJECT_RULES['역사']) expect(social).toContain(`${r.id} ${r.text}`)
  })
  it('legacy 한국사·세계사 keep the 역사 rules only (no 사회 rules), other subjects get no 역사 rules', () => {
    for (const legacy of ['한국사', '세계사']) {
      const t = rulesFor(legacy)
      expect(t).toContain('[역사]'); expect(t).toMatch(/^S-역-03 /m); expect(t).not.toMatch(/S-사-0/)
    }
    for (const subject of ['국어', '영어', '수학', '과학']) expect(rulesFor(subject)).not.toMatch(/^S-역-/m)
  })
})

// 대표 2026-10-05(국어 세트 2차시 퀴즈 3 "…무엇인지 다섯 글자로 쓰시오"): "글자 수에 맞춰서 답을 유도하는 건 지양" — 퀴즈·활동지·서술형·논술형에 일관되게
describe('C-42 글자 수로 답을 유도하지 않는다 (대표 2026-10-05)', () => {
  const spec = readFileSync('docs/superpowers/specs/2026-09-25-item-studio-v2-design.md', 'utf8')
  const row = (id: string) => spec.split('\n').find((line) => line.startsWith(`| ${id} |`))!
  it('exists as PS/대표 and covers 퀴즈·활동지·서술형·논술형; 답의 꼴·분량 지침은 그대로 둔다; spec row identical; reaches every subject prompt', () => {
    const c42 = COMMON_RULES.find((r) => r.id === 'C-42')!
    expect(c42.nature).toBe('PS'); expect(c42.tags).toEqual(['대표'])
    for (const s of ['퀴즈·활동지 과제·평가 문항(서술형·논술형의 문두와 조건)', '글자 수·낱말 수로 답을 좁히는 단서', '"두 글자로 쓰시오"', '낱말을 묻는 문항은 글자 수 없이 묻고',
      '답의 꼴을 알리는 말("한 낱말로", "짧은 구로", "한 문장으로")', '분량 지침("350자 내외", "4~6문장", "40~60단어")은 그대로 쓴다']) expect(c42.text, s).toContain(s)
    expect(row('C-42')).toBe(`| C-42 | ${c42.text} | P+S | [대표] |`)
    for (const subject of ['국어', '수학', '과학', '영어', '사회']) expect(rulesFor(subject)).toMatch(/^C-42 퀴즈·활동지 과제·평가 문항/m)
  })
})

// 대표 2026-10-06(과학 세트 7단계 퀴즈 오답 코멘트만 "~어요/~봐요"): "앞으로 톤앤매너를 꼭 맞추도록 지침을 추가"
describe('N-13 안내장 말투 통일 (대표 2026-10-06)', () => {
  const spec = readFileSync('docs/superpowers/specs/2026-09-25-item-studio-v2-design.md', 'utf8')
  const row = (id: string) => spec.split('\n').find((line) => line.startsWith(`| ${id} |`))!
  it("exists as PS/대표: 서술은 '~습니다', 제안은 '~봅시다', '~요' 말투를 섞지 않는다; spec row carries the same sentence; reaches the per-student notice prompt", () => {
    const n13 = NOTICE_RULES.find((r) => r.id === 'N-13')!
    expect(n13.nature).toBe('PS'); expect(n13.tags).toEqual(['대표'])
    for (const s of ['말투를 하나로 맞춘다', "서술은 '~습니다'", "제안은 '~봅시다'", "'~요' 말투를 섞지 않는다", '차시·세트마다 톤앤매너가 같아야 한다']) expect(n13.text, s).toContain(s)
    expect(row('N-13')).toBe(`| N-13 | ${n13.text} | S+P |`)
    expect(NOTICE_PROMPT_RULES).toMatch(/^N-13 안내장의 문장은 말투를 하나로 맞춘다/m)
  })
})

// 대표 2026-10-06(국어·과학 세트 6단계 지침서에 "merge_guide에 따라", "척도표의 example 문장"): "칸 이름 새는 것도 막아줘"
describe('C-43 안쪽 칸 이름을 글에 쓰지 않는다 (대표 2026-10-06)', () => {
  const spec = readFileSync('docs/superpowers/specs/2026-09-25-item-studio-v2-design.md', 'utf8')
  const row = (id: string) => spec.split('\n').find((line) => line.startsWith(`| ${id} |`))!
  it('exists as PS/대표: 영문 필드 이름 대신 화면에 보이는 한국어 이름; spec row identical; reaches every subject prompt', () => {
    const c43 = COMMON_RULES.find((r) => r.id === 'C-43')!
    expect(c43.nature).toBe('PS'); expect(c43.tags).toEqual(['대표'])
    for (const s of ['원장·학생·학부모가 읽는 글', '안쪽 칸 이름', 'merge_guide·per_lesson·criteria_focus·example 같은 영문 필드 이름', '화면에 보이는 한국어 이름(병합 안내·차시별 유의점·예시)']) expect(c43.text, s).toContain(s)
    expect(row('C-43')).toBe(`| C-43 | ${c43.text} | P+S | [대표] |`)
    for (const subject of ['국어', '수학', '과학', '영어', '사회']) expect(rulesFor(subject)).toMatch(/^C-43 원장·학생·학부모가 읽는 글/m)
  })
})

// 대표 2026-10-07: 수학·과학은 교육과정이 학년 순서를 사실상 정해 두어 교과서 단원대로, 나머지는 학년군 안이면 유연하게 — 단 성취기준 원문에서 벗어나는 차시·문항은 없게
describe('C-44 학년 교과서 단원·성취기준 원문 안에서 (대표 2026-10-07)', () => {
  const spec = readFileSync('docs/superpowers/specs/2026-09-25-item-studio-v2-design.md', 'utf8')
  const row = (id: string) => spec.split('\n').find((line) => line.startsWith(`| ${id} |`))!
  it('exists as PS/대표: 수학·과학만 학년 단원 엄격, 모든 과목 원문 밖 금지; spec row identical; reaches every subject prompt', () => {
    const c44 = COMMON_RULES.find((r) => r.id === 'C-44')!
    expect(c44.nature).toBe('PS'); expect(c44.tags).toEqual(['대표'])
    for (const s of ['수학·과학 세트는 그 학년 교과서 단원', '다른 학년 단원의 개념을 가르치거나 채점 요소로 삼지 않는다', '국어·영어·사회는', '중학교 1~3학년군 안이면 된다', '성취기준 원문에 없는 개념·활동으로 차시·문항을 설계하지 않는다']) expect(c44.text, s).toContain(s)
    expect(row('C-44')).toBe(`| C-44 | ${c44.text} | P+S | [대표] |`)
    for (const subject of ['국어', '수학', '과학', '영어', '사회']) expect(rulesFor(subject)).toMatch(/^C-44 학년을 정한 대주제의 수학·과학 세트는/m)
  })
})

// 대표 2026-10-12(영어 세트 퀴즈 "bring your own cup from home"이 X 로 나온 것을 보고): 정답 표기를 여러 꼴로, 핵심어도 함께 — 글자 비교 → 핵심어 → AI 뜻 판정 순
describe('L-22 단답형 정답 표기 여러 꼴 + 핵심어 (대표 2026-10-12)', () => {
  const spec = readFileSync('docs/superpowers/specs/2026-09-25-item-studio-v2-design.md', 'utf8')
  const row = (id: string) => spec.split(String.fromCharCode(10)).find((line) => line.startsWith(`| ${id} |`))!
  it('exists as PS/대표: 표기 2~4개·keywords 1~3개·채점 순서; spec row identical; reaches every subject prompt', () => {
    const l22 = LESSON_RULES.find((r) => r.id === 'L-22')!
    expect(l22.nature).toBe('PS'); expect(l22.tags).toEqual(['대표'])
    for (const s of ['" / "', '2~4개', 'keywords', '핵심어 1~3개', '글자 비교', 'AI']) expect(l22.text, s).toContain(s)
    expect(row('L-22')).toBe(`| L-22 | ${l22.text} | P+S | [대표] |`)
    for (const subject of ['국어', '수학', '과학', '영어', '사회']) expect(rulesFor(subject)).toMatch(/^L-22 단답형 퀴즈의 정답/m)
  })
  // 대표 2026-11-06: 구 정답 퀴즈의 답 조건(condition) — 꼴·담을 것·가짓수만, 답·수치·결론·글자 수 금지
  it('L-23 exists as PS/대표: 답 조건 한 줄(꼴·담을 것·가짓수), 글자 수 단서 금지; spec row identical; reaches every subject prompt', () => {
    const l23 = LESSON_RULES.find((r) => r.id === 'L-23')!
    expect(l23.nature).toBe('PS'); expect(l23.tags).toEqual(['대표'])
    for (const s of ['condition', '답의 꼴', '반드시 담을 것', '가짓수', '답 자체·수치·결론은 아님', 'C-42', '낱말·숫자뿐인 문항은 비워 둔다']) expect(l23.text, s).toContain(s)
    expect(row('L-23')).toBe(`| L-23 | ${l23.text} | P+S | [대표] |`)
    for (const subject of ['국어', '수학', '과학', '영어', '사회']) expect(rulesFor(subject)).toMatch(/^L-23 정답이 낱말·수치가 아니라/m)
  })
})
