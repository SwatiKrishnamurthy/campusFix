import { useEffect, useMemo, useState } from "react"
import { AlertTriangle, AlertCircle } from "lucide-react"
import { useAuth } from "@/hooks/useAuth"
import { getAssignedIssues } from "@/services/issueService"
import IssueCard from "@/components/issues/IssueCard"

const PRIORITY_RANK = { Emergency: 0, High: 1, Medium: 2, Low: 3 }

export default function PriorityIssues() {
  const { user } = useAuth()
  const [issues, setIssues] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState("")

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setLoadError("")

    getAssignedIssues(user.id)
      .then((data) => {
        if (!cancelled) setIssues(data)
      })
      .catch(() => {
        if (!cancelled) setLoadError("Couldn't load priority issues right now.")
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [user.id])

  const priorityIssues = useMemo(() => {
    return issues
      .filter((i) => (i.priority === "Emergency" || i.priority === "High") && i.status !== "Resolved" && i.status !== "Rejected")
      .sort((a, b) => (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9))
  }, [issues])

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Priority Issues</h2>
        <p className="text-sm text-muted-foreground">Open Emergency and High priority issues assigned to you.</p>
      </div>

      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="h-32 animate-pulse rounded-lg border border-border bg-muted/50" />
          ))}
        </div>
      ) : loadError ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border py-12 text-center">
          <AlertCircle className="h-8 w-8 text-danger" />
          <p className="text-sm font-medium text-foreground">{loadError}</p>
        </div>
      ) : priorityIssues.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border py-12 text-center">
          <AlertTriangle className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">No open High or Emergency issues assigned to you.</p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {priorityIssues.map((issue) => (
            <IssueCard key={issue.id} issue={issue} to={`/staff/assigned-issues/${issue.id}`} />
          ))}
        </div>
      )}
    </div>
  )
}
