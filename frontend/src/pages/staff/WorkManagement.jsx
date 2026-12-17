import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { ListChecks, AlertCircle } from "lucide-react"
import { useAuth } from "@/hooks/useAuth"
import { getAssignedIssues, updateIssueStatus } from "@/services/issueService"
import { ISSUE_STATUSES } from "@/data/mockIssues"
import { Card, CardContent } from "@/components/ui/card"
import StatusBadge from "@/components/issues/StatusBadge"
import PriorityBadge from "@/components/issues/PriorityBadge"
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select"

export default function WorkManagement() {
  const { user } = useAuth()
  const [issues, setIssues] = useState([])
  const [savingId, setSavingId] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState("")

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setErrorMsg("")

    getAssignedIssues(user.id)
      .then((data) => {
        if (!cancelled) setIssues(data)
      })
      .catch(() => {
        if (!cancelled) setErrorMsg("Couldn't load your work queue right now.")
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [user.id])

  async function handleStatusUpdate(issueId, nextStatus) {
    setSavingId(issueId)
    setErrorMsg("")
    try {
      const updated = await updateIssueStatus(issueId, nextStatus, { name: user.name, role: user.role })
      setIssues((prev) => prev.map((item) => (item.id === issueId ? updated : item)))
    } catch (err) {
      setErrorMsg(err.message || "Couldn't update status. Please try again.")
    } finally {
      setSavingId(null)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Work Management</h2>
        <p className="text-sm text-muted-foreground">Update progress on your assigned maintenance tasks.</p>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-lg border border-border bg-muted/50" />
          ))}
        </div>
      ) : issues.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border py-12 text-center">
          <ListChecks className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">No assigned tasks in your work queue.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {issues.map((issue) => (
            <Card key={issue.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <Link
                    to={`/staff/assigned-issues/${issue.id}`}
                    className="text-sm font-semibold text-foreground hover:text-primary hover:underline"
                  >
                    {issue.id} · {issue.title}
                  </Link>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {issue.location} · {issue.category}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <PriorityBadge priority={issue.priority} />
                  <StatusBadge status={issue.status} />
                  <Select
                    value={issue.status}
                    onValueChange={(val) => handleStatusUpdate(issue.id, val)}
                    disabled={savingId === issue.id}
                  >
                    <SelectTrigger className="w-36" aria-label={`Update status for ${issue.id}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ISSUE_STATUSES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
