import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { Bell, CheckCheck, MessageSquare, ArrowBigUp, RefreshCcw, BellOff } from "lucide-react"
import { useAuth } from "@/hooks/useAuth"
import { getNotifications, markNotificationRead, markAllNotificationsRead } from "@/services/issueService"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const TYPE_ICON = {
  status: RefreshCcw,
  vote: ArrowBigUp,
  comment: MessageSquare,
}

function formatRelativeTime(iso) {
  const diffMs = Date.now() - new Date(iso).getTime()
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60))
  if (diffHours < 1) return "Just now"
  if (diffHours < 24) return `${diffHours}h ago`
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 30) return `${diffDays}d ago`
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" })
}

export default function Notifications() {
  const { user } = useAuth()
  const [notifications, setNotifications] = useState([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    getNotifications(user.id).then((data) => {
      if (!cancelled) {
        setNotifications(data)
        setIsLoading(false)
      }
    })
    return () => {
      cancelled = true
    }
  }, [user.id])

  const unreadCount = notifications.filter((n) => !n.read).length

  async function handleMarkRead(id) {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)))
    await markNotificationRead(id)
  }

  async function handleMarkAllRead() {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
    await markAllNotificationsRead(user.id)
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Notifications</h2>
          <p className="text-sm text-muted-foreground">
            {unreadCount > 0 ? `${unreadCount} unread` : "You're all caught up"}
          </p>
        </div>
        {unreadCount > 0 && (
          <Button variant="outline" size="sm" onClick={handleMarkAllRead}>
            <CheckCheck className="h-4 w-4" />
            Mark all as read
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-lg border border-border bg-muted/50" />
          ))}
        </div>
      ) : notifications.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border py-12 text-center">
          <BellOff className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">No notifications yet.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {notifications.map((n) => {
            const Icon = TYPE_ICON[n.type] ?? Bell
            const content = (
              <div
                className={cn(
                  "flex items-start gap-3.5 rounded-xl border p-4 shadow-2xs transition-all hover:shadow-xs",
                  n.read ? "border-slate-200/80 bg-white" : "border-blue-200/80 bg-blue-50/50"
                )}
              >
                <div
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                    n.read ? "bg-slate-100 text-slate-500" : "bg-blue-100 text-[#1E3A8A]"
                  )}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className={cn("truncate text-sm", n.read ? "font-medium text-slate-800" : "font-semibold text-slate-900")}>
                      {n.title}
                    </p>
                    {!n.read && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#2563EB] ring-2 ring-blue-100" aria-label="Unread" />}
                  </div>
                  <p className="mt-0.5 text-sm text-slate-600">{n.message}</p>
                  <p className="mt-1 text-xs font-medium text-slate-400">{formatRelativeTime(n.createdAt)}</p>
                </div>
              </div>
            )

            return (
              <li key={n.id}>
                {n.issueId ? (
                  <Link to={`/student/issues/${n.issueId}`} onClick={() => !n.read && handleMarkRead(n.id)}>
                    {content}
                  </Link>
                ) : (
                  <button type="button" className="w-full text-left" onClick={() => !n.read && handleMarkRead(n.id)}>
                    {content}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
