import { getSignUpUrl } from "@workos-inc/authkit-nextjs";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { sanitizeReturnTo } from "@/lib/auth-redirect";

export async function GET(request: NextRequest) {
  const returnTo = sanitizeReturnTo(request.nextUrl.searchParams.get("returnTo"));
  const authorizationUrl = await getSignUpUrl({ returnTo });
  return redirect(authorizationUrl);
}
