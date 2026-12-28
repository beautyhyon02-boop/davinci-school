// 자료·차시에 붙인 그림은 잘리지 않고 크게 보여야 한다(대표 2026-12-28: 과학 세트의 빛의 경로·파동 그래프 그림).
// 예전에는 화면 96px·교재 45mm 정사각형으로 잘라(object-cover) 눈금과 글자를 읽을 수 없었다.
import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { MaterialBody } from '@/components/studio/parts/MaterialsFull'
import { AttachedImages } from '@/components/studio/parts/AttachedImages'

const URLS = ['https://example.test/storage/a.jpg', 'https://example.test/storage/b.jpg']
const imgs = (html: string) => [...html.matchAll(/<img [^>]*>/g)].map((m) => m[0])

describe('AttachedImages (화면: 제작소·학생 과제)', () => {
  const html = renderToStaticMarkup(createElement(AttachedImages, { images: URLS, alts: ['그림 1', '그림 2'] }))

  it('shows every picture whole: no square crop, no fixed thumbnail size', () => {
    expect(imgs(html)).toHaveLength(2)
    for (const img of imgs(html)) {
      expect(img).toContain('object-contain')
      expect(img).toContain('h-auto')
      expect(img).toContain('w-full')
      expect(img).not.toMatch(/object-cover|h-24|w-24/)
    }
  })

  it('lays pictures two to a row from tablet width, one to a row on a phone', () => {
    expect(html).toMatch(/data-attached-images[^>]*class="[^"]*grid-cols-1[^"]*sm:grid-cols-2/)
  })

  it('each picture is a link that opens the original in a new tab (a tap, not a hover)', () => {
    for (const [i, src] of URLS.entries()) {
      expect(html).toContain(`<a href="${src}" target="_blank" rel="noopener noreferrer"`)
      expect(html).toContain(`alt="그림 ${i + 1}"`)
    }
  })

  it('renders nothing when there is no picture', () => {
    expect(renderToStaticMarkup(createElement(AttachedImages, { images: [], alts: [] }))).toBe('')
  })
})

describe('MaterialBody', () => {
  it('uses the uncropped picture block for a material with pictures', () => {
    const html = renderToStaticMarkup(createElement(MaterialBody, { material: { id: 'E', title: '빛의 경로', body: '그림 넷이다.', table: null, images: URLS } }))
    expect(html).toContain('data-attached-images')
    expect(imgs(html)).toHaveLength(2)
    expect(html).not.toMatch(/object-cover|h-24 w-24/)
    expect(html).toContain('alt="빛의 경로 첨부 이미지 1"')
  })
})

describe('LessonCards (차시 그림)', () => {
  it('uses the same uncropped block, not a 96px square', () => {
    const src = readFileSync('components/studio/parts/LessonCards.tsx', 'utf8')
    expect(src).toContain('<AttachedImages')
    expect(src).not.toMatch(/h-24 w-24[^"]*object-cover/)
  })
})

describe('교재(인쇄) 그림', () => {
  const css = readFileSync('app/globals.css', 'utf8')
  const rule = css.match(/\.book \.book-images img \{([^}]*)\}/)?.[1] ?? ''

  it('keeps the whole picture at half the text width: no fixed 45mm square, no cover crop', () => {
    expect(rule).not.toBe('')
    expect(rule).toMatch(/width:\s*calc\(50% - 1mm\)/)
    expect(rule).toMatch(/height:\s*auto/)
    expect(rule).toMatch(/object-fit:\s*contain/)
    expect(rule).not.toMatch(/45mm|object-fit:\s*cover/)
  })
})
