"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function Home() {
  const [login, setLogin] = useState("");
  const router = useRouter();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const clean = login.trim().toLowerCase();
    if (clean) router.push(`/${encodeURIComponent(clean)}`);
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-zinc-50 to-zinc-100 px-6">
      <div className="w-full max-w-lg text-center">
        <div className="text-5xl">🧑‍⚖️</div>
        <h1 className="mt-4 text-4xl font-bold text-zinc-900 sm:text-5xl">
          동료평가 성향 분석기
        </h1>
        <p className="mt-3 text-lg text-zinc-600">
          42 로그인을 입력하면, 그 사람이{" "}
          <span className="font-semibold text-indigo-600">평가자로서</span> 어떤
          성향인지 분석해드립니다
        </p>

        <form onSubmit={submit} className="mt-8 flex gap-2">
          <input
            autoFocus
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            placeholder="42 로그인 (예: jaemyu)"
            className="flex-1 rounded-xl border border-zinc-300 bg-white px-4 py-3 text-zinc-900 shadow-sm placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          />
          <button
            type="submit"
            className="rounded-xl bg-indigo-600 px-6 py-3 font-semibold text-white shadow-sm transition hover:bg-indigo-500"
          >
            분석
          </button>
        </form>

        <Link
          href="/cancellers"
          className="mt-4 inline-block text-sm font-medium text-rose-600 hover:text-rose-500"
        >
          🚫 평가 취소자 명단 보기 →
        </Link>

        <div className="mt-8 grid grid-cols-2 gap-3 text-left text-sm text-zinc-600 sm:grid-cols-3">
          {[
            ["📊", "점수 성향", "후하게 vs 깐깐하게"],
            ["📝", "피드백 양", "코멘트 길이"],
            ["⏱️", "평가 속도", "얼마나 오래 보는지"],
            ["🦉", "활동 시간대", "올빼미 vs 아침형"],
            ["🚩", "플래그 내역", "어떤 판정을 주는지"],
            ["⭐", "받은 평점", "피평가자의 만족도"],
          ].map(([emoji, title, desc]) => (
            <div
              key={title}
              className="rounded-xl border border-zinc-200 bg-white/70 p-3"
            >
              <div className="text-lg">{emoji}</div>
              <div className="mt-1 font-semibold text-zinc-800">{title}</div>
              <div className="text-xs text-zinc-500">{desc}</div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
