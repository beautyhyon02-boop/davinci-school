/**
 * 자료·차시에 붙인 그림(화면용: 제작소·학생 과제).
 * 그림은 자르지 않고 통째로 보인다 — 빛의 경로·그래프처럼 눈금과 글자를 읽어야 하는 그림이 있다(대표 2026-12-28).
 * 태블릿 너비부터 한 줄에 두 장, 휴대전화에서는 한 장. 그림을 누르면 원본이 새 탭에서 열린다(마우스 올림 없이 누르기만으로).
 * 대체 글은 함수가 아니라 글자 목록으로 받는다 — 조각(parts)은 함수 prop 을 받지 않는다(서버·클라이언트 어디서나 쓰임).
 */
export function AttachedImages({ images, alts, className = 'mt-2' }: { images: string[]; alts: string[]; className?: string }) {
  if (images.length === 0) return null
  return (
    <div data-attached-images className={`${className} grid grid-cols-1 gap-2 sm:grid-cols-2`}>
      {images.map((src, i) => (
        <a key={src} href={src} target="_blank" rel="noopener noreferrer" className="block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={alts[i] ?? ''} className="h-auto w-full rounded-lg border border-ink-100 object-contain" />
        </a>
      ))}
    </div>
  )
}
