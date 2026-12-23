import { forwardDeveloperApi } from "../../../../lib/developer-api-proxy";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  return forwardDeveloperApi(request, "/catalog", "GET");
}
