import { useEffect, useState } from "react"
import { ClipboardList, CheckCircle2, Percent, Clock, AlertCircle } from "lucide-react"
import { useAuth } from "@/hooks/useAuth"
import { getAssignedIssues } from "@/services/issueService"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import StatCard from "@/components/admin/StatCard"
import { BarList } from "@/components/admin/BarStat"

function toEntries(obj) {
  return Object.entries(obj)
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
}

export default function Performance() {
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
        if (!cancelled) setLoadError("Couldn't load performance metrics right now.")
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [user.id])

  const total = issues.length
  const resolvedIssues = issues.filter((i) => i.status === "Resolved")
  const resolved = resolvedIssues.length
  const resolutionRate = total > 0 ? Math.round((resolved / total) * 100) : 0
  const avgHours =
    resolved > 0
      ? Math.round(
          resolvedIssues.reduce((sum, i) => sum + (new Date(i.updatedAt) - new Date(i.createdAt)), 0) /
            resolved /
            (1000 * 60 * 60)
        )
      : 0

  const byStatus = toEntries(
    issues.reduce((acc, i) => {
      acc[i.status] = (acc[i.status] ?? 0) + 1
      return acc
    }, {})
  )

  const byCategory = toEntries(
    issues.reduce((acc, i) => {
      acc[i.category] = (acc[i.category] ?? 0) + 1
      return acc
    }, {})
  )

  if (loadError) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border py-12 text-center">
        <AlertCircle className="h-8 w-8 text-danger" />
        <p className="text-sm font-medium text-foreground">{loadError}</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Performance</h2>
        <p className="text-sm text-muted-foreground">Live resolution metrics from your assigned issues.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={ClipboardList} label="Total Assigned" value={isLoading ? "–" : total} tone="primary" />
        <StatCard icon={CheckCircle2} label="Resolved" value={isLoading ? "–" : resolved} tone="success" />
        <StatCard icon={Percent} label="Resolution Rate" value={isLoading ? "–" : `${resolutionRate}%`} tone="success" />
        <StatCard
          icon={Clock}
          label="Avg. Resolution Time"
          value={isLoading ? "–" : avgHours > 0 ? `${avgHours}h` : "—"}
          tone="info"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>Assigned Issues by Status</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <BarList data={byStatus} tone="default" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle>Assigned Issues by Category</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <BarList data={byCategory} tone="accent" />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
