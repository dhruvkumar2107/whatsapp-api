import { SessionProvider } from "next-auth/react";
import { auth } from "@/lib/auth";

/**
 * Server-side session for the signed-in areas. Kept out of the root layout:
 * reading cookies there forces every page, including public ones, to be
 * rendered by a function on every request.
 */
export async function AppSessionProvider({ children }: { children: React.ReactNode }) {
  const session = await auth();
  return <SessionProvider session={session}>{children}</SessionProvider>;
}
