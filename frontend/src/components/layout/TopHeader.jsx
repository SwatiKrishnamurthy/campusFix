import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { Menu, Bell, LogOut, UserCircle, Settings } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet"
import { SidebarContent } from "@/components/layout/Sidebar"
import { useAuth } from "@/hooks/useAuth"
import { getNotifications } from "@/services/issueService"

function getInitials(name) {
  if (!name) return "?"
  const parts = name.trim().split(/\s+/)
  const initials = parts.slice(0, 2).map((p) => p[0]?.toUpperCase())
  return initials.join("") || "?"
}

export default function TopHeader({ pageTitle, navItems, roleLabel, variant = "default" }) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const isStudent = variant === "student"

  useEffect(() => {
    let cancelled = false
    if (!user?.id) return undefined

    getNotifications(user.id)
      .then((items) => {
        if (!cancelled) {
          setUnreadCount(items.filter((n) => !n.read).length)
        }
      })
      .catch(() => {
        if (!cancelled) setUnreadCount(0)
      })

    return () => {
      cancelled = true
    }
  }, [user?.id, pageTitle])

  async function handleLogout() {
    await logout()
    navigate("/login", { replace: true })
  }

  const displayName = user?.name ?? "Guest"
  const initials = getInitials(user?.name)
  const rolePrefix = user?.role ? `/${user.role}` : ""

  return (
    <header
      className={
        isStudent
          ? "sticky top-0 z-40 flex h-16 items-center gap-3 border-b border-slate-200/80 bg-white/95 px-4 shadow-2xs backdrop-blur-sm sm:px-6"
          : "sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-border bg-surface px-4"
      }
    >
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetTrigger asChild>
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation menu">
            <Menu className="h-5 w-5" />
          </Button>
        </SheetTrigger>
        <SheetContent>
          <SidebarContent
            navItems={navItems}
            roleLabel={roleLabel}
            variant={variant}
            onNavigate={() => setMobileOpen(false)}
          />
        </SheetContent>
      </Sheet>

      <h1 className={isStudent ? "text-base font-semibold tracking-tight text-slate-900 sm:text-lg" : "text-base font-semibold text-foreground"}>
        {pageTitle}
      </h1>

      <div className="ml-auto flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
          className="relative"
          onClick={() => rolePrefix && navigate(`${rolePrefix}/notifications`)}
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-danger" />}
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="ml-1 flex items-center gap-2 rounded-md px-2 py-1 hover:bg-muted"
            >
              <Avatar className="h-8 w-8">
                {user?.avatar && <AvatarImage src={user.avatar} alt={displayName} />}
                <AvatarFallback>{initials}</AvatarFallback>
              </Avatar>
              <span className="hidden text-sm font-medium sm:inline">{displayName}</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="font-normal">
              <p className="text-sm font-medium text-foreground">{displayName}</p>
              <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
              <p className="mt-0.5 text-xs capitalize text-muted-foreground">{user?.role}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => rolePrefix && navigate(`${rolePrefix}/profile`)}>
              <UserCircle className="h-4 w-4" />
              My Profile
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => rolePrefix && navigate(`${rolePrefix}/settings`)}>
              <Settings className="h-4 w-4" />
              Settings
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={handleLogout} className="text-danger focus:text-danger">
              <LogOut className="h-4 w-4" />
              Logout
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
