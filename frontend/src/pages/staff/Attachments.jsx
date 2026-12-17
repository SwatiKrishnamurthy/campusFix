import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { Paperclip, AlertCircle } from "lucide-react"
import { useAuth } from "@/hooks/useAuth"
import { getAssignedIssues } from "@/services/issueService"
import { Card, CardContent } from "@/components/ui/card"
import StatusBadge from "@/components/issues/StatusBadge"

export default function Attachments() {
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
        if (!cancelled) setIssues(data.filter((i) => Boolean(i.image)))
      })
      .catch(() => {
        if (!cancelled) setLoadError("Couldn't load attachments right now.")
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
        <h2 className="text-lg font-semibold text-foreground">Attachments</h2>
        <p className="text-sm text-muted-foreground">Images attached to issues assigned to you.</p>
      </div>

      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-48 animate-pulse rounded-lg border border-border bg-muted/50" />
          ))}
        </div>
      ) : loadError ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border py-12 text-center">
          <AlertCircle className="h-8 w-8 text-danger" />
          <p className="text-sm font-medium text-foreground">{loadError}</p>
        </div>
      ) : issues.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border py-12 text-center">
          <Paperclip className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">No image attachments on your assigned issues.</p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {issues.map((issue) => (
            <Link key={issue.id} to={`/staff/assigned-issues/${issue.id}`}>
              <Card className="overflow-hidden transition-colors hover:border-primary/50">
                <img
                  src={issue.image}
                  alt={issue.title}
                  className="h-40 w-full border-b border-border object-cover"
                />
                <CardContent className="flex items-center justify-between gap-2 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{issue.title}</p>
                    <p className="text-xs text-muted-foreground">{issue.id}</p>
                  </div>
                  <StatusBadge status={issue.status} />
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
