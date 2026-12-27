"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Shell } from "../../components/Shell";
import type { Profile } from "../../lib/auth";
import type { Row } from "../../lib/database.types";
import { supabase } from "../../lib/supabase";

type Exercise = Pick<Row<"exercises">, "id" | "title" | "answer_type">;

export default function CoursePage() {
  return (
    <Shell>
      {(profile) => (
        <Suspense>
          <Course profile={profile} />
        </Suspense>
      )}
    </Shell>
  );
}

function JoinCourse() {
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function join(event: { preventDefault: () => void }) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const { data, error } = await (supabase as unknown as SupabaseClient).rpc("join_by_code", {
      p_code: code,
    });
    if (error) {
      setMessage(error.message);
      setBusy(false);
      return;
    }
    window.location.href = `/course/?id=${data}`;
  }

  return (
    <>
      <h1>Join a course</h1>
      <p className="muted">Enter the course code your teacher gave you.</p>
      <form onSubmit={join}>
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Course code" required />
        <button type="submit" disabled={busy}>
          {busy ? "Joining…" : "Join course"}
        </button>
      </form>
      {message && <p className="error">{message}</p>}
    </>
  );
}

function Course({ profile }: { profile: Profile }) {
  const id = useSearchParams().get("id") ?? "";
  const [course, setCourse] = useState<Row<"courses"> | null>(null);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [best, setBest] = useState<Record<string, number>>({});
  const [error, setError] = useState("");
  const [notJoined, setNotJoined] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      supabase.from("courses").select("*").eq("id", id).maybeSingle(),
      supabase.from("exercises").select("id, title, answer_type").eq("course_id", id).order("created_at"),
      supabase.from("submissions").select("exercise_id, score").eq("student_id", profile.id),
    ]).then(([c, ex, subs]) => {
      if (!active) return;
      const failure = c.error ?? ex.error ?? subs.error;
      if (failure) return setError(failure.message);
      if (!c.data) return setNotJoined(true);
      setCourse(c.data);
      setExercises(ex.data ?? []);
      const scores: Record<string, number> = {};
      for (const s of subs.data ?? []) scores[s.exercise_id] = Math.max(scores[s.exercise_id] ?? 0, s.score);
      setBest(scores);
    });
    return () => {
      active = false;
    };
  }, [id, profile.id]);

  if (error) return <p className="error">{error}</p>;
  if (notJoined) return <JoinCourse />;
  if (!course) return <p className="muted">Loading…</p>;
  const isTeacher = course.teacher_id === profile.id;

  return (
    <>
      <p className="eyebrow">
        <Link href="/">Courses</Link> / {isTeacher ? `join code ${course.join_code}` : "course"}
      </p>
      <h1>{course.name}</h1>
      {isTeacher && (
        <p>
          <Link href={`/exercise-new/?course=${course.id}`}>+ New exercise</Link>
        </p>
      )}
      {exercises.length === 0 ? (
        <p className="muted">No exercises yet.</p>
      ) : (
        <ul className="list">
          {exercises.map((e) => (
            <li key={e.id}>
              <Link href={`/exercise/?id=${e.id}`}>{e.title}</Link>
              <span className="tag">{e.answer_type}</span>
              {isTeacher ? (
                <Link href={`/results/?id=${e.id}`}>Results</Link>
              ) : (
                <span className={`score ${best[e.id] === 1 ? "full" : ""}`}>
                  {e.id in best ? `best ${Math.round(best[e.id] * 100)}%` : "not attempted"}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}