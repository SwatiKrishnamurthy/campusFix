import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { MapPin, AlertCircle, Building2 } from "lucide-react"
import { useAuth } from "@/hooks/useAuth"
import { getIssues, getAssignedIssues } from "@/services/issueService"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import StatusBadge from "@/components/issues/StatusBadge"

export default function CampusMap({ scope = "all" }) {
  const { user } = useAuth()
  const [issues, setIssues] = useState([])
  const [selectedBuilding, setSelectedBuilding] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState("")

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setLoadError("")

    const loader = scope === "assigned" ? getAssignedIssues(user.id) : getIssues()
    loader
      .then((data) => {
        if (!cancelled) setIssues(data)
      })
      .catch(() => {
        if (!cancelled) setLoadError("Couldn't load campus location data right now.")
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [scope, user.id])

  const buildings = useMemo(() => {
    const map = new Map()
    for (const issue of issues) {
      const key = (issue.building || issue.location || "Other").trim()
      if (!map.has(key)) {
        map.set(key, { name: key, issues: [], openCount: 0 })
      }
      const entry = map.get(key)
      entry.issues.push(issue)
      if (issue.status !== "Resolved" && issue.status !== "Rejected") {
        entry.openCount += 1
      }
    }
    return Array.from(map.values()).sort((a, b) => b.openCount - a.openCount || b.issues.length - a.issues.length)
  }, [issues])

  const activeBuilding = selectedBuilding || buildings[0]?.name || null
  const activeIssues = buildings.find((b) => b.name === activeBuilding)?.issues ?? []
  const issueBasePath = user.role === "staff" ? "/staff/assigned-issues" : "/student/issues"
  const isStudent = user.role === "student"

  if (isLoading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-28 animate-pulse rounded-lg border border-border bg-muted/50" />
        ))}
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border py-12 text-center">
        <AlertCircle className="h-8 w-8 text-danger" />
        <p className="text-sm font-medium text-foreground">{loadError}</p>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Campus Map</h2>
        <p className="text-sm text-muted-foreground">
          Live maintenance hotspots grouped by campus building and location.
        </p>
      </div>

      {buildings.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border py-12 text-center">
          <MapPin className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">No campus locations with reported issues yet.</p>
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {buildings.map((b) => {
              const isSelected = b.name === activeBuilding
              return (
                <button
                  key={b.name}
                  type="button"
                  onClick={() => setSelectedBuilding(b.name)}
                  className="text-left"
                >
                  <Card
                    className={
                      isStudent
                        ? isSelected
                          ? "rounded-xl border-[#1E3A8A] bg-blue-50/40 shadow-sm ring-1 ring-blue-200"
                          : "rounded-xl border-slate-200/80 bg-white shadow-2xs transition-all hover:border-blue-300 hover:shadow-xs"
                        : isSelected
                          ? "border-primary ring-1 ring-primary/30"
                          : "hover:border-primary/50"
                    }
                  >
                    <CardContent className="flex items-start justify-between gap-3 p-4">
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-foreground">
                          <Building2 className="h-4 w-4 shrink-0 text-primary" />
                          {b.name}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {b.issues.length} total issue{b.issues.length === 1 ? "" : "s"}
                        </p>
                      </div>
                      <Badge variant={b.openCount > 0 ? "warning" : "success"}>
                        {b.openCount} open
                      </Badge>
                    </CardContent>
                  </Card>
                </button>
              )
            })}
          </div>

          {activeBuilding && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <MapPin className="h-4 w-4 text-primary" />
                  Issues in {activeBuilding}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 pt-0">
                {activeIssues.map((issue) => (
                  <Link
                    key={issue.id}
                    to={`${issueBasePath}/${issue.id}`}
                    className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface p-3 transition-colors hover:border-primary/50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {issue.id} · {issue.title}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {[issue.floor, issue.room].filter(Boolean).join(" · ") || issue.location} · {issue.category}
                      </p>
                    </div>
                    <StatusBadge status={issue.status} />
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  )
}
