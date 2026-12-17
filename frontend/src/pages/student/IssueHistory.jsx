import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { History, AlertCircle, Clock, Search } from "lucide-react"
import { useAuth } from "@/hooks/useAuth"
import { getStudentIssues } from "@/services/issueService"
import { ISSUE_STATUSES } from "@/data/mockIssues"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import StatusBadge from "@/components/issues/StatusBadge"
import PriorityBadge from "@/components/issues/PriorityBadge"
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select"

const ALL = "all"

export default function IssueHistory() {
  const { user } = useAuth()
  const [issues, setIssues] = useState([])
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState(ALL)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState("")

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setLoadError("")

    getStudentIssues(user.id)
      .then((data) => {
        if (!cancelled) setIssues(data)
      })
      .catch(() => {
        if (!cancelled) setLoadError("Couldn't load your issue history right now.")
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [user.id])

  const sortedIssues = useMemo(() => {
    const q = search.trim().toLowerCase()
    return issues
      .filter((i) => {
        const matchesStatus = statusFilter === ALL || i.status === statusFilter
        const matchesQuery =
          !q ||
          i.title.toLowerCase().includes(q) ||
          i.id.toLowerCase().includes(q) ||
          (i.category || "").toLowerCase().includes(q) ||
          (i.location || "").toLowerCase().includes(q)
        return matchesStatus && matchesQuery
      })
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
  }, [issues, search, statusFilter])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Issue History</h2>
          <p className="text-sm text-slate-600">Chronological record of your reported issues and updates.</p>
        </div>

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          <div className="relative sm:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search history…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="bg-white pl-8"
              aria-label="Search issue history"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full bg-white sm:w-44" aria-label="Filter history by status">
              <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All statuses</SelectItem>
              {ISSUE_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-lg border border-border bg-muted/50" />
          ))}
        </div>
      ) : loadError ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border py-12 text-center">
          <AlertCircle className="h-8 w-8 text-danger" />
          <p className="text-sm font-medium text-foreground">{loadError}</p>
        </div>
      ) : sortedIssues.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border py-12 text-center">
          <History className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">No issues found in your history.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {sortedIssues.map((issue) => (
            <Link key={issue.id} to={`/student/issues/${issue.id}`} className="block">
              <Card className="rounded-xl border-slate-200/80 bg-white shadow-2xs transition-all hover:border-blue-300 hover:shadow-sm">
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-muted-foreground">
                      {issue.id} · {issue.category}
                    </p>
                    <p className="truncate text-sm font-semibold text-foreground">{issue.title}</p>
                    <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock className="h-3.5 w-3.5" />
                      Last updated {new Date(issue.updatedAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <PriorityBadge priority={issue.priority} />
                    <StatusBadge status={issue.status} />
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
