import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Badge } from '@/components/ui/Badge'
import { StageWizard } from './StageWizard'
import { SetPageTabs } from './SetPageTabs'
import { PublishPanel } from './PublishPanel'
import { PackageView } from '@/components/studio/PackageView'
import { PrintButton } from '@/components/classroom/PrintButton'
import { BookButtons } from '@/components/book/BookShell'
import { canPublish, buildSnapshot, type DraftLessonQuizzes } from '@/lib/studio/publish'
import type { StageStatus } from '@/lib/studio/stages'
import { app } from '@/content/site'
import { WIZARD_STAGES, type WizardStage } from '@/lib/studio/wizard-stages'
import { withMaterialDefaults } from '@/lib/studio/draft-defaults'
import { parseSharedMaterialIds, selectSharedMaterials, selectionChangeNeedsNotice } from '@/lib/studio/shared-selection'
import { cleanMaterialTitle } from '@/lib/studio/materials'
import { SharedMaterialsSelector } from './SharedMaterialsSelector'
import { loadTaughtLanguageForms } from '@/lib/studio/taught-forms'

const copy = app.studio.wizard

const STATUS_TONE: Record<string, 'gray' | 'lemon' | 'mint'> = { draft: 'gray', review: 'lemon', published: 'mint', retired: 'gray' }

export default async function SetWizardPage({ params }: { params: Promise<{ themeId: string; setId: string }> }) {
  const { themeId, setId } = await params
  const supabase = await createClient()

  const { data: itemSet } = await supabase
    .from('item_sets')
    .select('id, theme_id, subject, level, grade, status, version, key_question, stage_status, materials, unit_plan, lessons, reconstruction, reconstruction_detail, learning_goals, assessment, teacher_guide, notice_plan, shared_material_ids')
    .eq('id', setId)
    .single()
  if (!itemSet || itemSet.theme_id !== themeId) notFound()

  const { data: theme } = await supabase.from('themes').select('title, level, grade, intro, materials').eq('id', themeId).single()
  if (!theme) notFound()

  const { data: standardRows } = await supabase
    .from('item_set_standards')
    .select('standards(code, text, verified_at)')
    .eq('item_set_id', setId)
  const standardsFull = (standardRows ?? [])
    .map((r) => r.standards as unknown as { code: string; text: string; verified_at: string | null } | null)
    .filter((s): s is { code: string; text: string; verified_at: string | null } => !!s)
    .sort((a, b) => a.code.localeCompare(b.code))

  const stageStatus = (itemSet.stage_status ?? {}) as Record<string, StageStatus>
  const initialStatuses: Partial<Record<WizardStage, StageStatus>> = {}
  for (const s of WIZARD_STAGES) {
    const st = stageStatus[`stage${s}`]
    if (st) initialStatuses[s] = st
  }
  const stage2 = stageStatus.stage2

  // 세트별 공동 자료 선택(대표 결정 2026-09-28): 체크 목록은 대주제 공동 자료 전부, 제작소 탭에는 체크한 것만 넘긴다.
  const themeMaterials = (Array.isArray(theme.materials) ? theme.materials : []) as { id: string; title?: string; kind?: string }[]
  const selectedSharedIds = parseSharedMaterialIds(itemSet.shared_material_ids)
  const sharedOptions = themeMaterials.map((m) => ({ id: m.id, title: cleanMaterialTitle(m.title ?? ''), kind: m.kind ?? '' }))
  const candidates = (stage2?.output as { key_question_candidates?: string[] } | undefined)?.key_question_candidates ?? []

  // 영어 세트(S-영-11, 2026-11-17): 같은 학교급의 다른 영어 세트에서 이미 고른 문법 — 「목표 문법 고르기」에 보여 준다(2단계 생성도 같은 목록을 본다)
  const taughtForms = itemSet.subject === '영어' ? await loadTaughtLanguageForms(supabase, { setId, level: itemSet.level }) : []

  // publishItemSet과 같은 규칙: 다음 버전은 item_sets.version이 아니라 item_set_versions 최댓값+1로 미리보기에서도 미리 계산한다.
  const { data: lastVersion } = await supabase
    .from('item_set_versions')
    .select('version')
    .eq('item_set_id', setId)
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle()
  const nextVersion = (lastVersion?.version ?? 0) + 1

  const draftSnapshot = buildSnapshot({
    theme: { title: theme.title, level: theme.level, grade: theme.grade, intro: theme.intro, materials: theme.materials },
    itemSet: { ...itemSet, stage_status: stageStatus },
    standards: standardsFull.map((s) => ({ code: s.code, text: s.text })),
    version: nextVersion,
  })
  const { blockers } = canPublish({
    statuses: stageStatus,
    standards: standardsFull.map((s) => ({ code: s.code, verified: !!s.verified_at })),
    keyQuestion: itemSet.key_question,
    lessons: itemSet.lessons as DraftLessonQuizzes[] | null,
  })

  return (
    <>
      <div data-print="omit">
        <Link href={`/admin/items/${themeId}`} className="text-sm text-mint-700 underline">{copy.backToTheme}</Link>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold">{theme.title}</h1>
          <Badge tone="gray">{itemSet.subject}</Badge>
          <Badge tone={STATUS_TONE[itemSet.status] ?? 'gray'}>{app.studio.sets.statusLabel[itemSet.status as keyof typeof app.studio.sets.statusLabel] ?? itemSet.status}</Badge>
          <Badge tone="gray">{copy.versionLabel(itemSet.version ?? 1)}</Badge>
        </div>
        <p className="mt-1 text-sm text-ink-500">{app.studio.theme.meta(itemSet.level, itemSet.grade)}</p>
      </div>

      <div className="mt-6">
        <SetPageTabs
          wizard={
            <div className="space-y-4">
              <SharedMaterialsSelector
                setId={setId}
                options={sharedOptions}
                initialSelected={selectedSharedIds}
                showRegenNotice={selectionChangeNeedsNotice(stageStatus)}
              />
              <StageWizard
                setId={setId}
                initialStatuses={initialStatuses}
                keyQuestion={itemSet.key_question}
                candidates={candidates}
                materials={(itemSet.materials ?? []) as { id: string; images?: string[] }[]}
                lessons={(itemSet.lessons ?? []) as { no: number; images?: string[] }[]}
                // 4·5단계 탭에 이 세트가 체크하고 가리키는 공동 자료를 함께 보인다 — 공유 자료는 v1 모양일 수 있어 v2 기본값을 입혀 넘긴다
                sharedMaterials={selectSharedMaterials(themeMaterials, selectedSharedIds).map(withMaterialDefaults)}
                taughtForms={taughtForms}
              />
            </div>
          }
          preview={
            <div className="space-y-4">
              <div data-print="omit" className="space-y-4">
                <PublishPanel
                  setId={setId}
                  currentVersion={itemSet.version ?? 1}
                  nextVersion={nextVersion}
                  initialBlockers={blockers}
                />
                <div className="no-print flex flex-wrap items-center gap-2">
                  <PrintButton label={app.packageView.print.button} sheet="questions" />
                  {/* 제본용 교재(설계 2026-10-01): 게시 판 기준, 게시 판이 없으면 초안 미리보기 표시. 게시 판이 있으면 새 판 초안 단추도 낸다(2026-12-31) — 인쇄 전용 쪽을 새 탭으로 */}
                  <BookButtons base={`/admin/items/${themeId}/sets/${setId}`} draftToo={!!lastVersion} />
                </div>
              </div>
              <PackageView snapshot={draftSnapshot} mode="admin" showAnswers />
            </div>
          }
        />
      </div>
    </>
  )
}
