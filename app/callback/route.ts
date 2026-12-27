import { handleAuth } from "@workos-inc/authkit-nextjs";
import { NextResponse } from "next/server";

export const GET = handleAuth({
  returnPathname: "/dashboard",
  onError: ({ request }) => {
    const url = new URL("/auth-error", request.url);
    url.searchParams.set("reason", "callback_failed");
    return NextResponse.redirect(url);
  },
});
