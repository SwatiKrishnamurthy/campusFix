import { NavLink, useNavigate } from "react-router-dom"
import { LogOut } from "lucide-react"
import { cn } from "@/lib/utils"
import { useAuth } from "@/hooks/useAuth"

/**
 * SidebarContent — the actual nav list, shared between the fixed desktop
 * sidebar and the mobile drawer (Sheet) so the two never drift apart.
 *
 * `navItems` and `roleLabel` come from src/routes/navConfig.js.
 * `onNavigate` lets the mobile drawer close itself after a link is clicked.
 */
export function SidebarContent({ navItems, roleLabel, onNavigate, variant = "default" }) {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const isStudent = variant === "student"

  async function handleLogout() {
    onNavigate?.() // closes the mobile drawer, if open
    await logout()
    navigate("/login", { replace: true })
  }

  return (
    <div className={cn("flex h-full flex-col", isStudent && "bg-white")}>
      <div className={cn("flex h-14 items-center gap-2.5 border-b border-border px-4", isStudent && "h-16 border-slate-200/80")}>
        <div
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-md bg-primary text-sm font-bold text-primary-foreground",
            isStudent && "h-9 w-9 rounded-lg bg-gradient-to-br from-[#1E3A8A] to-[#2563EB] shadow-xs"
          )}
        >
          CF
        </div>
        <div className="leading-tight">
          <p className="text-sm font-semibold tracking-tight text-foreground">CampusFix</p>
          <p className={cn("text-[11px] text-muted-foreground", isStudent && "font-medium text-blue-700/80")}>
            {roleLabel}
          </p>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3">
        <ul className="flex flex-col gap-1">
          {navItems.map(({ label, to, icon: Icon, end }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-all",
                    "border-l-2",
                    isStudent
                      ? isActive
                        ? "rounded-lg border-l-[#1E3A8A] bg-blue-50/90 font-semibold text-[#1E3A8A] shadow-2xs"
                        : "rounded-lg border-l-transparent text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
                      : isActive
                        ? "border-l-primary bg-primary/10 text-primary"
                        : "border-l-transparent text-muted-foreground hover:bg-muted hover:text-foreground"
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className={cn("border-t border-border p-2.5", isStudent && "border-slate-200/80")}>
        <button
          type="button"
          onClick={handleLogout}
          className={cn(
            "flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-danger",
            isStudent && "rounded-lg hover:bg-red-50/80"
          )}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          Logout
        </button>
      </div>
    </div>
  )
}

/**
 * Sidebar — fixed desktop sidebar (hidden below the lg breakpoint).
 * Mobile navigation is handled separately by MobileSidebar in TopHeader.
 */
export default function Sidebar({ navItems, roleLabel, variant = "default" }) {
  const isStudent = variant === "student"
  return (
    <aside
      className={cn(
        "hidden w-60 shrink-0 border-r border-border bg-surface lg:block",
        isStudent && "border-slate-200/80 bg-white shadow-2xs"
      )}
    >
      <div className="fixed h-screen w-60">
        <SidebarContent navItems={navItems} roleLabel={roleLabel} variant={variant} />
      </div>
    </aside>
  )
}
