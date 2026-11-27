'use client'
import { useActionState } from 'react'
import { renameAcademy } from '../actions'
import { Button } from '@/components/ui/Button'
import { app } from '@/content/site'

const copy = app.adminAcademies.rename

/** 학원 이름 바꾸기(대표 2026-11-27). 원 코드는 학생 아이디에 쓰이므로 바꾸지 않는다 — 이름만. */
export function NameForm({ academyId, name }: { academyId: string; name: string }) {
  const [state, action, pending] = useActionState(renameAcademy.bind(null, academyId), undefined)
  return (
    <form action={action} className="mt-2 grid max-w-md gap-3 rounded-2xl bg-white p-4">
      <label className="grid gap-1 text-sm">
        {copy.label}
        <input name="name" defaultValue={name} required maxLength={60} className="rounded-xl border border-ink-300 px-3 py-2" />
      </label>
      <p className="text-xs text-ink-500">{copy.hint}</p>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.saved && <p className="text-sm text-mint-700">{copy.saved}</p>}
      <Button type="submit" disabled={pending}>{copy.submit}</Button>
    </form>
  )
}
