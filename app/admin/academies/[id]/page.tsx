import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { TeacherAccountForm } from './TeacherAccountForm'
import { TeacherList } from './TeacherList'
import { PlanForm } from './PlanForm'
import { MapInfoForm } from './MapInfoForm'
import { NameForm } from './NameForm'
import { isSido } from '@/lib/academies/sido'
import { isPlan, DEFAULT_PLAN } from '@/lib/academies/plan'
import { app } from '@/content/site'

const copy = app.adminAcademies

export default async function AcademyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: a } = await supabase.from('academies').select('*').eq('id', id).single()
  if (!a) notFound()
  const { data: teachers } = await supabase.from('profiles').select('id, name, login_id').eq('academy_id', id).eq('role', 'teacher')

  return (
    <>
      <h1 className="text-2xl font-bold">
        {a.name} <span className="text-base font-normal text-ink-500">({a.code})</span>
      </h1>
      <p className="mt-1 text-ink-500">
        {a.region} · {copy.detailMeta.studentCapacity(a.student_capacity)} · {copy.detailMeta.monthlyGradingLimit(a.monthly_grading_limit)}
      </p>
      <h2 className="mt-8 text-lg font-bold">{copy.rename.heading}</h2>
      <NameForm academyId={id} name={a.name} />
      <h2 className="mt-8 text-lg font-bold">{copy.plan.changeHeading}</h2>
      <PlanForm academyId={id} academyName={a.name} current={isPlan(a.plan) ? a.plan : DEFAULT_PLAN} note={a.plan_note ?? ''} changedAt={a.plan_changed_at ?? null} />
      <h2 className="mt-8 text-lg font-bold">{copy.map.heading}</h2>
      <MapInfoForm academyId={id} sido={isSido(a.sido) ? a.sido : null} website={a.website ?? ''} showOnMap={a.show_on_map ?? true} />
      <h2 className="mt-8 text-lg font-bold">{copy.teacherAccount.heading}</h2>
      <TeacherList academyId={id} teachers={teachers ?? []} />
      <TeacherAccountForm academyId={id} currentPlan={isPlan(a.plan) ? a.plan : DEFAULT_PLAN} />
    </>
  )
}
