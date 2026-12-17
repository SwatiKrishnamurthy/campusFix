import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { MessageSquare, AlertCircle } from "lucide-react"
import { useAuth } from "@/hooks/useAuth"
import { getAssignedIssues, getIssueById } from "@/services/issueService"
import { Card, CardContent } from "@/components/ui/card"

export default function Comments() {
  const { user } = useAuth()
  const [entries, setEntries] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState("")

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setLoadError("")

    getAssignedIssues(user.id)
      .then((issues) => Promise.all(issues.map((i) => getIssueById(i.id))))
      .then((detailedIssues) => {
        if (cancelled) return
        const flat = detailedIssues.flatMap((issue) =>
          (issue.comments || []).map((c) => ({
            ...c,
            issueId: issue.id,
            issueTitle: issue.title,
          }))
        )
        flat.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        setEntries(flat)
      })
      .catch(() => {
        if (!cancelled) setLoadError("Couldn't load comments right now.")
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [user.id])

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Comments</h2>
        <p className="text-sm text-muted-foreground">Recent discussion across your assigned issues.</p>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-lg border border-border bg-muted/50" />
          ))}
        </div>
      ) : loadError ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border py-12 text-center">
          <AlertCircle className="h-8 w-8 text-danger" />
          <p className="text-sm font-medium text-foreground">{loadError}</p>
        </div>
      ) : entries.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border py-12 text-center">
          <MessageSquare className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">No comments on your assigned issues yet.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {entries.map((c) => (
            <Link key={c.id} to={`/staff/assigned-issues/${c.issueId}`} className="block">
              <Card className="transition-colors hover:border-primary/50">
                <CardContent className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-medium text-primary">
                      {c.issueId} · {c.issueTitle}
                    </p>
                    <span className="text-xs text-muted-foreground">
                      {new Date(c.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-foreground">{c.text}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    By {c.author} ({c.role})
                  </p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
