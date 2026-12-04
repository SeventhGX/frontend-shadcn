import { AuthGuard } from "@/components/common/auth-guard"

export default function Layout({ children }: { children: React.ReactNode }) {
  return <AuthGuard page="knowledge-prototype">{children}</AuthGuard>
}
