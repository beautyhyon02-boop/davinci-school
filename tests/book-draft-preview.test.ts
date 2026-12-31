// 본사 초안 미리보기(2026-12-31): 게시 판이 있는 세트를 다시 만들 때, 게시 전의 새 판을 인쇄 전용 쪽으로 볼 수 있어야 한다.
// 인쇄 단추는 게시 판을 보여 주므로(원장도 같은 판을 본다) 본사가 새 판을 검수받으려다 예전 판을 내려받는 일이 있었다.
import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { bookSource } from '@/lib/book/source'
import { BookButtons } from '@/components/book/BookShell'
import { app } from '@/content/site'

const copy = app.book

describe('bookSource — 인쇄 전용 쪽이 어느 판을 그릴지', () => {
  it('게시 판이 없으면 지금 단계 출력(초안)', () => {
    expect(bookSource({ hasPublished: false, draftParam: undefined })).toBe('draft')
  })
  it('게시 판이 있고 따로 청하지 않으면 게시 판', () => {
    expect(bookSource({ hasPublished: true, draftParam: undefined })).toBe('published')
  })
  it('게시 판이 있어도 ?draft=1 이면 지금 단계 출력(초안)', () => {
    expect(bookSource({ hasPublished: true, draftParam: '1' })).toBe('draft')
  })
  it('?draft 값이 1 이 아니거나 여러 개면 게시 판', () => {
    expect(bookSource({ hasPublished: true, draftParam: '0' })).toBe('published')
    expect(bookSource({ hasPublished: true, draftParam: '' })).toBe('published')
    expect(bookSource({ hasPublished: true, draftParam: ['1', '1'] })).toBe('published')
  })
})

describe('BookButtons — 새 판 초안 단추는 청한 화면(본사)에만', () => {
  const html = (props: { base: string; draftToo?: boolean }) => renderToStaticMarkup(createElement(BookButtons, props))
  const hrefs = (s: string) => [...s.matchAll(/href="([^"]+)"/g)].map((m) => m[1])

  it('draftToo 가 없으면 게시 판 단추 둘뿐(원장 화면)', () => {
    const out = html({ base: '/teacher/items/s1' })
    expect(hrefs(out)).toEqual(['/teacher/items/s1/book/student', '/teacher/items/s1/book/teacher'])
    expect(out).not.toContain('draft=1')
  })
  it('draftToo 면 새 판 초안 단추 둘이 더 나오고 ?draft=1 로 간다', () => {
    const out = html({ base: '/admin/items/t1/sets/s1', draftToo: true })
    expect(hrefs(out)).toEqual([
      '/admin/items/t1/sets/s1/book/student',
      '/admin/items/t1/sets/s1/book/teacher',
      '/admin/items/t1/sets/s1/book/student?draft=1',
      '/admin/items/t1/sets/s1/book/teacher?draft=1',
    ])
    expect(out).toContain(copy.buttons.studentDraft)
    expect(out).toContain(copy.buttons.teacherDraft)
  })
})
