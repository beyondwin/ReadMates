import { redirect } from "react-router";
import { readmatesFetch } from "@/shared/api/client";
import type { AuthMeResponse } from "@/shared/auth/auth-contracts";
import { loginPathForReturnTo } from "@/shared/auth/login-return";
import { returnToFromRequest } from "@/shared/auth/member-app-loader";
import { canUsePlatformAdmin } from "@/shared/auth/platform-admin-access";

type PlatformAdminLoaderArgs = {
  request?: Request;
};

/** `onAuthRead` receives the account read itself, before the admin rules turn it into a redirect. */
export async function requirePlatformAdminLoaderAuth(
  args?: PlatformAdminLoaderArgs,
  onAuthRead?: (read: Promise<AuthMeResponse>) => void,
) {
  const read = readmatesFetch<AuthMeResponse>("/api/auth/me", undefined, { clubSlug: undefined });
  onAuthRead?.(read);
  const auth = await read;

  if (!auth.authenticated) {
    throw redirect(loginPathForReturnTo(returnToFromRequest(args?.request)));
  }

  if (!canUsePlatformAdmin(auth)) {
    throw redirect("/app");
  }

  return auth;
}
