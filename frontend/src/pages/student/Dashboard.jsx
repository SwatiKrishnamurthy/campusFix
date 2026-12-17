import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import {
  PlusCircle,
  ListChecks,
  Clock3,
  CheckCircle2,
  Bell,
  Inbox,
  MapPin,
  ArrowRight,
  MessageSquare,
  ArrowBigUp,
  RefreshCcw,
  Sparkles,
} from "lucide-react"
import { useAuth } from "@/hooks/useAuth"
import { getStudentIssues, getNotifications } from "@/services/issueService"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import StatusBadge from "@/components/issues/StatusBadge"
import PriorityBadge from "@/components/issues/PriorityBadge"

const STAT_CARDS = [
  {
    key: "total",
    label: "Total Reported",
    icon: ListChecks,
    iconBox: "bg-blue-50 text-[#1E3A8A] ring-1 ring-blue-100",
    accentBar: "bg-[#1E3A8A]",
    subtext: () => "All submitted campus issues",
  },
  {
    key: "pending",
    label: "Pending Review",
    icon: Inbox,
    iconBox: "bg-sky-50 text-sky-700 ring-1 ring-sky-100",
    accentBar: "bg-sky-500",
    subtext: (stats) =>
      stats.total > 0 ? `${Math.round((stats.pending / stats.total) * 100)}% awaiting assignment` : "Awaiting review",
  },
  {
    key: "inProgress",
    label: "In Progress",
    icon: Clock3,
    iconBox: "bg-amber-50 text-amber-700 ring-1 ring-amber-100",
    accentBar: "bg-amber-500",
    subtext: () => "Actively handled by staff",
  },
  {
    key: "resolved",
    label: "Resolved",
    icon: CheckCircle2,
    iconBox: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100",
    accentBar: "bg-emerald-500",
    subtext: (stats) =>
      stats.total > 0 ? `${Math.round((stats.resolved / stats.total) * 100)}% completion rate` : "Completed issues",
  },
]

const NOTIF_ICON = {
  status: RefreshCcw,
  vote: ArrowBigUp,
  comment: MessageSquare,
}

function formatRelativeTime(iso) {
  const diffHours = Math.floor((Date.now() - new Date(iso).getTime()) / (1000 * 60 * 60))
  if (diffHours < 1) return "Just now"
  if (diffHours < 24) return `${diffHours}h ago`
  return `${Math.floor(diffHours / 24)}d ago`
}

function formatShortDate(iso) {
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })
}

export default function StudentDashboard() {
  const { user } = useAuth()
  const [issues, setIssues] = useState([])
  const [notifications, setNotifications] = useState([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    Promise.all([getStudentIssues(user.id), getNotifications(user.id)]).then(([issueData, notifData]) => {
      if (cancelled) return
      setIssues(issueData)
      setNotifications(notifData.slice(0, 4))
      setIsLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [user.id])

  const stats = {
    total: issues.length,
    pending: issues.filter((i) => i.status === "Pending").length,
    inProgress: issues.filter((i) => i.status === "In Progress" || i.status === "Acknowledged").length,
    resolved: issues.filter((i) => i.status === "Resolved").length,
  }

  const recentIssues = [...issues]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 4)

  const unreadCount = notifications.filter((n) => !n.read).length

  return (
    <div className="w-full space-y-6">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0F2461] via-[#1E3A8A] to-[#2563EB] p-6 text-white shadow-md sm:p-7">
        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-16 right-28 h-40 w-40 rounded-full bg-sky-300/15 blur-2xl" />

        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-blue-100 backdrop-blur-xs">
              <Sparkles className="h-3.5 w-3.5" />
              CampusFix Student Portal · AI-Assisted Reporting
            </div>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Welcome back, {user.name.split(" ")[0]}
            </h2>
            <p className="max-w-2xl text-sm text-blue-100/90">
              Report campus maintenance issues with instant AI category detection, inspect Grad-CAM visual explanations, and track live resolution updates.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              asChild
              variant="outline"
              className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
            >
              <Link to="/student/campus-map">
                <MapPin className="h-4 w-4" />
                Campus Map
              </Link>
            </Button>
            <Button
              asChild
              className="bg-white font-semibold text-[#1E3A8A] shadow-sm hover:bg-blue-50"
            >
              <Link to="/student/report">
                <PlusCircle className="h-4 w-4" />
                Report Issue
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {STAT_CARDS.map(({ key, label, icon: Icon, iconBox, accentBar, subtext }) => (
          <Card
            key={key}
            className="relative overflow-hidden rounded-2xl border-slate-200/90 bg-white shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
          >
            <CardContent className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
                  <p className="mt-2 text-3xl font-bold tabular-nums tracking-tight text-slate-900">
                    {isLoading ? "–" : stats[key]}
                  </p>
                </div>
                <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${iconBox}`}>
                  <Icon className="h-6 w-6" />
                </div>
              </div>
              <p className="mt-3 text-xs font-medium text-slate-500">
                {isLoading ? "Loading…" : subtext(stats)}
              </p>
            </CardContent>
            <div className={`h-1 w-full ${accentBar}`} />
          </Card>
        ))}
      </section>

      {/* Main Content Grid */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Recent Issues Panel */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs xl:col-span-8">
          <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3.5">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Recent Issues</h3>
              <p className="text-xs text-slate-500">Your latest reported maintenance requests and live status.</p>
            </div>
            <Link
              to="/student/issues"
              className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] transition-colors hover:bg-blue-100"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {isLoading ? (
            <div className="grid gap-3.5 sm:grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-36 animate-pulse rounded-xl border border-slate-200 bg-slate-100/70" />
              ))}
            </div>
          ) : recentIssues.length === 0 ? (
            <div className="flex flex-col items-center gap-2.5 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-12 text-center">
              <Inbox className="h-8 w-8 text-slate-400" />
              <p className="text-sm font-semibold text-slate-800">No issues reported yet</p>
              <p className="text-xs text-slate-500">Submit your first campus maintenance issue to track it here.</p>
              <Button asChild size="sm" className="mt-1 bg-[#1E3A8A] text-white hover:bg-[#1E40AF]">
                <Link to="/student/report">Report your first issue</Link>
              </Button>
            </div>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2">
              {recentIssues.map((issue) => (
                <Link
                  key={issue.id}
                  to={`/student/issues/${issue.id}`}
                  className="group flex flex-col justify-between rounded-xl border border-slate-200/90 bg-slate-50/40 p-4 transition-all hover:border-blue-300 hover:bg-white hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-[#1E3A8A]">
                        {issue.id}
                      </span>
                      <StatusBadge status={issue.status} className="shrink-0" />
                    </div>
                    <h4 className="mt-2.5 line-clamp-1 text-sm font-semibold text-slate-900 group-hover:text-[#1E3A8A]">
                      {issue.title}
                    </h4>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        {issue.location}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
                        {issue.category}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3.5 flex items-center justify-between border-t border-slate-100 pt-2.5">
                    <PriorityBadge priority={issue.priority} />
                    <span className="text-[11px] font-medium text-slate-400">
                      {formatShortDate(issue.createdAt)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Recent Activity & Notifications Panel */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs xl:col-span-4">
          <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3.5">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold text-slate-900">Recent Activity</h3>
              {unreadCount > 0 && (
                <span className="rounded-full bg-[#2563EB] px-2 py-0.5 text-[11px] font-semibold text-white">
                  {unreadCount} new
                </span>
              )}
            </div>
            <Link
              to="/student/notifications"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] hover:underline"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-16 animate-pulse rounded-xl border border-slate-200 bg-slate-100/70" />
              ))}
            </div>
          ) : notifications.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-12 text-center">
              <Bell className="h-7 w-7 text-slate-400" />
              <p className="text-sm font-medium text-slate-700">No recent notifications</p>
              <p className="text-xs text-slate-500">Updates on your issues will appear here.</p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {notifications.map((n) => {
                const Icon = NOTIF_ICON[n.type] ?? Bell
                const target = n.issueId ? `/student/issues/${n.issueId}` : "/student/notifications"
                return (
                  <li key={n.id}>
                    <Link
                      to={target}
                      className={`flex items-start gap-3 rounded-xl border p-3.5 transition-all hover:shadow-xs ${
                        n.read
                          ? "border-slate-200/80 bg-white hover:border-slate-300"
                          : "border-blue-200 bg-blue-50/60 hover:border-blue-300"
                      }`}
                    >
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                          n.read ? "bg-slate-100 text-slate-500" : "bg-blue-100 text-[#1E3A8A]"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-semibold text-slate-900">{n.title}</p>
                          {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-[#2563EB]" />}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">{n.message}</p>
                        <p className="mt-1.5 text-[11px] font-medium text-slate-400">
                          {formatRelativeTime(n.createdAt)}
                        </p>
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  )
}
