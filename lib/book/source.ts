/**
 * 본사 인쇄 전용 쪽이 어느 판을 그릴지(2026-12-31).
 * 게시 판이 있으면 그 판을 그린다 — 원장이 보는 것과 같은 판. 게시 판이 없으면 지금 단계 출력(초안)을 그린다.
 * 게시 판이 있는 세트를 다시 만드는 동안에는 `?draft=1` 로 지금 단계 출력을 청할 수 있다(게시 전 새 판 검수용, 본사만).
 */
export type BookSource = 'published' | 'draft'

export function bookSource({ hasPublished, draftParam }: { hasPublished: boolean; draftParam: string | string[] | undefined }): BookSource {
  if (!hasPublished) return 'draft'
  return draftParam === '1' ? 'draft' : 'published'
}
