import { SKILL_MD } from "@/lib/skill-content";

/** GET /api/skill — download the agent skill as SKILL.md. Docs: /skill */
export async function GET() {
  return new Response(SKILL_MD, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": 'attachment; filename="SKILL.md"',
      "Access-Control-Allow-Origin": "*",
    },
  });
}
