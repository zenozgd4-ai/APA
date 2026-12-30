import { connection } from "next/server";
import { modelStatus } from "@/lib/models";

export async function GET() {
  // Read the key when asked, not when the site was built.
  await connection();
  return Response.json(modelStatus());
}
