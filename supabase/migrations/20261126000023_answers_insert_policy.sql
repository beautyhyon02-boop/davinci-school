-- 0023: 학생 답안 저장이 막혀 있던 것을 고친다 (2026-11-26, 도서관 영어 6차시에서 "저장하지 못했어요. 다시 시도해 주세요.")
--
-- 0009 의 정책 student_insert_answers 는 with check 안에서 answers 표를 다시 읽었다(2회차 조건: 같은 문항 1회차가 확정됐는지).
-- answers 의 select 정책에도 하위 질의가 있어서, Postgres 는 이 정책을 실행하기 전에 통째로 거부한다:
--   42P17 infinite recursion detected in policy for relation "answers"
-- "attempt = 1 or (…)" 의 앞가지만 참이어도 마찬가지다(실행이 아니라 질의를 펼치는 단계에서 난다). 그래서 학생의 모든 insert —
-- 1회차 임시저장(saveDraft)·재도전 줄 만들기(startRetry) — 가 실패했고, 실제 DB 의 answers·gradings 는 한 줄도 없었다.
--
-- 고침: 1회차 확정 여부를 security definer 함수로 옮긴다(함수는 소유자 권한으로 읽으므로 정책이 다시 걸리지 않는다 —
-- current_user_role() 과 같은 방식). 본인 배정의 것만 본다(student_id = auth.uid()). 그 밖의 조건은 0009 와 글자 그대로다.
-- 여러 번 실행해도 같은 결과다.

create or replace function public.first_attempt_confirmed(p_assignment_id uuid, p_item_no int) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from answers a1
    join gradings g on g.answer_id = a1.id
    join assignments s on s.id = a1.assignment_id
    where a1.assignment_id = p_assignment_id and a1.item_no = p_item_no and a1.attempt = 1
      and g.status = 'confirmed' and s.student_id = auth.uid()
  )
$$;

drop policy if exists student_insert_answers on answers;
-- 새 줄: 제출 시각 없이만. 1회차는 언제나, 2회차는 재도전 허용 배정이고 같은 문항 1회차가 확정(공개)된 뒤에만.
create policy student_insert_answers on answers for insert
  with check (
    source = 'student' and entered_by = auth.uid() and submitted_at is null
    and exists (select 1 from assignments a where a.id = assignment_id and a.student_id = auth.uid() and a.closed = false)
    and (
      attempt = 1
      or (
        attempt = 2
        and exists (select 1 from assignments a where a.id = assignment_id and a.allow_retry)
        and public.first_attempt_confirmed(assignment_id, item_no)
      )
    )
  );
