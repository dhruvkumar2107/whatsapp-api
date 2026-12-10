import { AppSessionProvider } from "@/components/app-session-provider";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <AppSessionProvider>{children}</AppSessionProvider>;
}
