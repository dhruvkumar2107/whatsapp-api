import { AppSessionProvider } from "@/components/app-session-provider";
import DashboardShell from "./dashboard-shell";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppSessionProvider>
      <DashboardShell>{children}</DashboardShell>
    </AppSessionProvider>
  );
}
