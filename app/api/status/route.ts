import { modelStatus } from "@/lib/models";

export async function GET() {
  return Response.json(modelStatus());
}
