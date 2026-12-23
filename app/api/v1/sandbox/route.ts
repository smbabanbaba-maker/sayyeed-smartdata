import { forwardDeveloperApi } from "../../../../lib/developer-api-proxy";

export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  return forwardDeveloperApi(request, "/sandbox", "POST");
}
