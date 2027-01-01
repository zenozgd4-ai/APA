import { CopyButton } from "@/components/copy-button";
import { SKILL_MD } from "@/lib/skill-content";

export const metadata = { title: "Skill — Advanced Prompt Engine" };

export default function SkillPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl font-semibold">Give your agent the skill</h1>
      <p className="mt-4">
        A skill is a short instruction file your agent reads once and follows
        from then on. This one teaches it to call the engine — MCP{" "}
        <code>optimize_prompt</code> or the REST API — before an important
        task, to ask the returned questions instead of inventing, and to
        leave neutral pieces alone: a piece that is not needed is never
        forced.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <a
          href="/api/skill"
          download="SKILL.md"
          className="inline-flex min-h-11 items-center rounded-md bg-[var(--ink)] px-4 font-medium text-[var(--sheet)]"
        >
          Download SKILL.md
        </a>
        <CopyButton text={SKILL_MD} label="Copy SKILL.md" />
      </div>
      <p className="mt-3 text-sm opacity-80">
        Install it where your agent reads skills (for example{" "}
        <code>~/.muse/skills/advanced-prompt-engine/SKILL.md</code>), or
        paste it into its instructions. The engine itself needs no key: MCP{" "}
        <code>https://apa-lake-seven.vercel.app/api/mcp</code>, API{" "}
        <code>POST https://apa-lake-seven.vercel.app/api/optimize</code>.
      </p>
      <h2 className="mt-8 text-xl font-semibold">SKILL.md</h2>
      <pre className="mt-2 overflow-x-auto rounded bg-black/5 p-3 text-sm whitespace-pre-wrap">
        {SKILL_MD}
      </pre>
    </main>
  );
}
