import { Outlet, useMatches } from "react-router-dom"
import Sidebar from "@/components/layout/Sidebar"
import TopHeader from "@/components/layout/TopHeader"

/**
 * AppLayout — the shared shell (sidebar + header + content area) used by
 * every role-based layout. navItems/roleLabel are passed in by
 * StudentLayout/StaffLayout/AdminLayout so this component itself has no
 * idea which portal it's rendering. The signed-in user is read directly
 * from AuthContext inside TopHeader (see Phase 3B §9), not threaded through
 * here as props.
 *
 * pageTitle is resolved from the active route's `handle.title` (set per
 * route in AppRoutes.jsx) so each page doesn't need to manage the header.
 */
export default function AppLayout({ navItems, roleLabel, variant = "default" }) {
  const matches = useMatches()
  const current = [...matches].reverse().find((m) => m.handle?.title)
  const pageTitle = current?.handle?.title ?? roleLabel
  const isStudent = variant === "student"

  return (
    <div className={isStudent ? "flex min-h-screen bg-slate-50/90" : "flex min-h-screen bg-background"}>
      <Sidebar navItems={navItems} roleLabel={roleLabel} variant={variant} />

      <div className={isStudent ? "flex min-w-0 flex-1 flex-col" : "flex min-w-0 flex-1 flex-col lg:pl-60"}>
        <TopHeader pageTitle={pageTitle} navItems={navItems} roleLabel={roleLabel} variant={variant} />
        <main className={isStudent ? "flex-1 p-5 sm:p-6 lg:p-7" : "flex-1 p-4 sm:p-6"}>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
