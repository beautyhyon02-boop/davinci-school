'use server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getSessionProfile } from '@/lib/auth/session'
import { parseAcademy, parseAcademyMap } from '@/lib/academies/validate'
import { generatePassword } from '@/lib/auth/passwords'
import { app } from '@/content/site'
import { isPlan, type Plan } from '@/lib/academies/plan'
import { isMissingColumn } from '@/lib/classroom/quiz-entry'

const copy = app.adminAcademies

async function assertAdmin() {
  const s = await getSessionProfile()
  if (s.role !== 'admin') throw new Error('forbidden')
}

export async function createAcademy(_prev: { error?: string } | undefined, formData: FormData) {
  await assertAdmin()
  const r = parseAcademy(formData)
  if (!r.ok) return { error: r.error }
  const supabase = await createClient()
  let { data, error } = await supabase.from('academies').insert(r.data).select('id').single()
  if (error && isMissingColumn(error)) {
    // 마이그레이션 0021 전: 지도 칸(sido·website·show_on_map)이 없어 PostgREST 가 통째로 거절한다.
    // 가맹원 등록이 막히지 않도록 지도 칸 없이 한 번 더 시도한다(지도 정보는 저장되지 않는다).
    const { code, name, region, director_phone, plan } = r.data
    ;({ data, error } = await supabase.from('academies').insert({ code, name, region, director_phone, plan }).select('id').single())
  }
  // 23514(check 위반): 마이그레이션 0022 전이라 기본 상품 davinci_basic 이 옛 check 에 걸린 경우
  if (error || !data) return { error: error?.code === '23505' ? copy.errors.codeTaken : error?.code === '23514' ? copy.errors.planMigration : (error?.message ?? copy.errors.invalidInput) }
  redirect(`/admin/academies/${data.id}`)
}

/**
 * 원장 계정 발급. 폼에서 고른 가맹 상품을 먼저 그 학원에 저장하고(대표 2026-11-09 — 발급할 때 올·베이직을 구분해 체크), 그다음 계정을 만든다.
 * 상품 저장이 실패하면 계정도 만들지 않는다(두 번 눌러 중복 계정이 생기지 않게 순서를 이렇게 둔다).
 */
export async function createTeacherAccount(
  academyId: string,
  _prev: { error?: string; issued?: { email: string; password: string; plan: Plan } } | undefined,
  formData: FormData,
) {
  const s = await getSessionProfile()
  if (s.role !== 'admin') throw new Error('forbidden')
  const email = String(formData.get('email') ?? '').trim().toLowerCase()
  const name = String(formData.get('name') ?? '').trim()
  if (!email || !name) return { error: copy.errors.teacherMissing }
  const plan = String(formData.get('plan') ?? '')
  if (!isPlan(plan)) return { error: copy.errors.planInvalid }
  const supabase = await createClient()
  const { error: planError } = await supabase.from('academies')
    .update({ plan, plan_changed_at: new Date().toISOString(), plan_changed_by: s.userId })
    .eq('id', academyId)
  if (planError) return { error: planError.code === '23514' ? copy.errors.planMigration : planError.message }
  const password = generatePassword()
  const admin = createAdminClient()
  const { error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    // role/academy_id/login_id 는 service role 만 쓸 수 있는 app_metadata 에 둔다(사용자가 수정 불가).
    app_metadata: { role: 'teacher', academy_id: academyId, login_id: email },
    user_metadata: { name },
  })
  if (error) return { error: error.message }
  revalidatePath(`/admin/academies/${academyId}`)
  revalidatePath('/admin/academies')
  revalidatePath('/programs/inquiry')
  return { issued: { email, password, plan } }
}

/**
 * 원장 비밀번호 다시 발급(대표 2026-11-11: 발급 화면에서 초기 비밀번호를 복사하지 못했을 때). 본사만.
 * 그 학원의 원장 계정인지 먼저 확인하고(다른 학원·학생·본사 계정은 건드리지 않는다), 새 비밀번호를 정해 한 번만 돌려준다.
 * 옛 비밀번호는 그 즉시 못 쓴다. 비밀번호는 기록·오류 문구에 남기지 않는다.
 */
export async function reissueTeacherPassword(
  academyId: string,
  profileId: string,
): Promise<{ error?: string; issued?: { email: string; password: string } }> {
  await assertAdmin()
  const supabase = await createClient()
  const { data: t } = await supabase.from('profiles').select('id, login_id')
    .eq('id', profileId).eq('academy_id', academyId).eq('role', 'teacher').maybeSingle()
  if (!t) return { error: copy.teacherAccount.reissue.notFound }
  const password = generatePassword()
  const { error } = await createAdminClient().auth.admin.updateUserById(t.id, { password })
  if (error) return { error: copy.teacherAccount.reissue.failed }
  return { issued: { email: t.login_id, password } }
}

/** 가맹 상품 바꾸기(PRD 2026-10-20): 본사만. 바꾸면 그 원의 원장에게 RED 자료실이 바로 열리거나 닫힌다(RLS·API 가 academies.plan 을 본다). */
export async function setAcademyPlan(
  academyId: string,
  _prev: { error?: string; saved?: boolean } | undefined,
  formData: FormData,
) {
  const s = await getSessionProfile()
  if (s.role !== 'admin') throw new Error('forbidden')
  const plan = String(formData.get('plan') ?? '')
  if (!isPlan(plan)) return { error: copy.errors.planInvalid }
  const note = String(formData.get('plan_note') ?? '').trim()
  const supabase = await createClient()
  const { error } = await supabase.from('academies')
    .update({ plan, plan_note: note, plan_changed_at: new Date().toISOString(), plan_changed_by: s.userId })
    .eq('id', academyId)
  if (error) return { error: error.message }
  revalidatePath(`/admin/academies/${academyId}`)
  revalidatePath('/admin/academies')
  revalidatePath('/programs/inquiry')
  return { saved: true }
}

/**
 * 학원 이름 바꾸기(대표 2026-11-27). 본사만. 이름만 고친다 — 원 코드(학생 아이디의 앞머리)·상품·계정은 건드리지 않는다.
 * 이름은 리포트·안내장·지도가 그때그때 읽으므로 다음 요청부터 바뀐다.
 */
export async function renameAcademy(
  academyId: string,
  _prev: { error?: string; saved?: boolean } | undefined,
  formData: FormData,
) {
  await assertAdmin()
  const name = String(formData.get('name') ?? '').trim()
  if (!name) return { error: copy.errors.nameRequired }
  if (name.length > 60) return { error: copy.rename.tooLong }
  const supabase = await createClient()
  const { error } = await supabase.from('academies').update({ name }).eq('id', academyId)
  if (error) return { error: copy.rename.failed }
  revalidatePath(`/admin/academies/${academyId}`)
  revalidatePath('/admin/academies')
  revalidatePath('/')
  revalidatePath('/franchise')
  return { saved: true }
}

/** 지도 정보 바꾸기(대표 2026-10-25): 시·도·홈페이지·지도 표시. 본사만. 홈·가맹 안내의 지도가 다음 요청부터 바뀐다. */
export async function setAcademyMapInfo(
  academyId: string,
  _prev: { error?: string; saved?: boolean } | undefined,
  formData: FormData,
) {
  await assertAdmin()
  const r = parseAcademyMap(formData)
  if (!r.ok) return { error: r.error }
  const supabase = await createClient()
  const { error } = await supabase.from('academies').update(r.data).eq('id', academyId)
  if (error) return { error: isMissingColumn(error) ? copy.map.columnsMissing : error.message }
  revalidatePath(`/admin/academies/${academyId}`)
  revalidatePath('/admin/academies')
  revalidatePath('/')
  revalidatePath('/franchise')
  return { saved: true }
}
