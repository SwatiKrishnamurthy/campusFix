import { useEffect, useMemo, useState } from "react"
import { Search, UsersRound, AlertCircle, Eye, UserPlus } from "lucide-react"
import { getStaffList, createStaffMember, updateUserStatus } from "@/services/adminService"
import { STAFF_DEPARTMENTS, STAFF_STATUSES } from "@/data/mockStaff"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select"
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"

const ALL = "all"

const STATUS_BADGE = {
  Active: "success",
  "On Leave": "warning",
  Inactive: "muted",
}

export default function Staff() {
  const [staff, setStaff] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState("")

  const [search, setSearch] = useState("")
  const [departmentFilter, setDepartmentFilter] = useState(ALL)
  const [statusFilter, setStatusFilter] = useState(ALL)
  const [selectedStaff, setSelectedStaff] = useState(null)
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [newStaff, setNewStaff] = useState({ name: "", email: "", password: "", staffId: "", department: "", specialization: "" })
  const [actionError, setActionError] = useState("")
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setLoadError("")

    getStaffList()
      .then((data) => {
        if (!cancelled) setStaff(data)
      })
      .catch(() => {
        if (!cancelled) setLoadError("Couldn't load staff right now. Please try again.")
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  const filteredStaff = useMemo(() => {
    const query = search.trim().toLowerCase()
    return staff.filter((s) => {
      const matchesSearch =
        !query ||
        s.name.toLowerCase().includes(query) ||
        s.staffId.toLowerCase().includes(query) ||
        s.email.toLowerCase().includes(query)
      const matchesDepartment = departmentFilter === ALL || s.department === departmentFilter
      const matchesStatus = statusFilter === ALL || s.status === statusFilter
      return matchesSearch && matchesDepartment && matchesStatus
    })
  }, [staff, search, departmentFilter, statusFilter])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Staff</h2>
          <p className="text-sm text-muted-foreground">Maintenance staff directory across all departments.</p>
        </div>
        <Button size="sm" onClick={() => { setActionError(""); setIsAddOpen(true) }}>
          <UserPlus className="h-4 w-4" />
          Add Staff
        </Button>
      </div>

      <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative flex-1 sm:min-w-[220px]">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by name, staff ID, or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8"
            aria-label="Search staff"
          />
        </div>

        <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
          <SelectTrigger className="sm:w-48" aria-label="Filter by department">
            <SelectValue placeholder="Department" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All departments</SelectItem>
            {STAFF_DEPARTMENTS.map((d) => (
              <SelectItem key={d} value={d}>
                {d}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="sm:w-36" aria-label="Filter by status">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All statuses</SelectItem>
            {STAFF_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-14 animate-pulse rounded-lg border border-border bg-muted/50" />
          ))}
        </div>
      ) : loadError ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border py-12 text-center">
          <AlertCircle className="h-8 w-8 text-danger" />
          <p className="text-sm font-medium text-foreground">{loadError}</p>
        </div>
      ) : filteredStaff.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border py-12 text-center">
          <UsersRound className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">No staff match your search or filters.</p>
        </div>
      ) : (
        <>
          <div className="hidden rounded-lg border border-border bg-surface sm:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Staff ID</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Specialization</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Assigned</TableHead>
                  <TableHead className="text-right">Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredStaff.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell>{s.staffId}</TableCell>
                    <TableCell>{s.email}</TableCell>
                    <TableCell>{s.department}</TableCell>
                    <TableCell className="max-w-[200px] truncate">{s.specialization}</TableCell>
                    <TableCell>
                      <Badge variant={STATUS_BADGE[s.status] ?? "muted"}>{s.status}</Badge>
                    </TableCell>
                    <TableCell>{s.assignedIssueCount}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" onClick={() => setSelectedStaff(s)}>
                        <Eye className="h-4 w-4" />
                        View
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="grid gap-3 sm:hidden">
            {filteredStaff.map((s) => (
              <Card key={s.id} className="p-4">
                <CardContent className="space-y-2 p-0">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-foreground">{s.name}</p>
                      <p className="text-xs text-muted-foreground">{s.staffId}</p>
                    </div>
                    <Badge variant={STATUS_BADGE[s.status] ?? "muted"}>{s.status}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{s.email}</p>
                  <p className="text-xs text-muted-foreground">
                    {s.department} · {s.assignedIssueCount} assigned
                  </p>
                  <Button variant="outline" size="sm" className="w-full" onClick={() => setSelectedStaff(s)}>
                    <Eye className="h-4 w-4" />
                    View Details
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}

      <Dialog open={Boolean(selectedStaff)} onOpenChange={(open) => !open && setSelectedStaff(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{selectedStaff?.name}</DialogTitle>
            <DialogDescription>{selectedStaff?.staffId}</DialogDescription>
          </DialogHeader>
          {selectedStaff && (
            <div className="space-y-2 text-sm">
              <p>
                <span className="font-medium text-foreground">Email: </span>
                <span className="text-muted-foreground">{selectedStaff.email}</span>
              </p>
              <p>
                <span className="font-medium text-foreground">Department: </span>
                <span className="text-muted-foreground">{selectedStaff.department}</span>
              </p>
              <p>
                <span className="font-medium text-foreground">Specialization: </span>
                <span className="text-muted-foreground">{selectedStaff.specialization}</span>
              </p>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="font-medium text-foreground">Status:</span>
                <Select
                  value={selectedStaff.status}
                  onValueChange={async (nextStatus) => {
                    setIsSaving(true)
                    setActionError("")
                    try {
                      await updateUserStatus(selectedStaff.id, nextStatus)
                      setStaff((prev) => prev.map((m) => (m.id === selectedStaff.id ? { ...m, status: nextStatus } : m)))
                      setSelectedStaff((prev) => (prev ? { ...prev, status: nextStatus } : prev))
                    } catch (err) {
                      setActionError(err.message || "Could not update status.")
                    } finally {
                      setIsSaving(false)
                    }
                  }}
                  disabled={isSaving}
                >
                  <SelectTrigger className="w-36">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STAFF_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <p>
                <span className="font-medium text-foreground">Assigned Issues: </span>
                <span className="text-muted-foreground">{selectedStaff.assignedIssueCount}</span>
              </p>
              {actionError && <p className="text-xs text-danger">{actionError}</p>}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={isAddOpen} onOpenChange={(open) => !isSaving && setIsAddOpen(open)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Maintenance Staff</DialogTitle>
            <DialogDescription>Create a new staff account in CampusFix.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault()
              setActionError("")
              setIsSaving(true)
              try {
                const created = await createStaffMember(newStaff)
                setStaff((prev) => [created, ...prev])
                setNewStaff({ name: "", email: "", password: "", staffId: "", department: "", specialization: "" })
                setIsAddOpen(false)
              } catch (err) {
                setActionError(err.message || "Could not create staff account.")
              } finally {
                setIsSaving(false)
              }
            }}
          >
            <Input
              placeholder="Full Name *"
              value={newStaff.name}
              onChange={(e) => setNewStaff((p) => ({ ...p, name: e.target.value }))}
              required
            />
            <Input
              type="email"
              placeholder="Email *"
              value={newStaff.email}
              onChange={(e) => setNewStaff((p) => ({ ...p, email: e.target.value }))}
              required
            />
            <Input
              type="password"
              placeholder="Temporary Password (min 6 chars) *"
              value={newStaff.password}
              onChange={(e) => setNewStaff((p) => ({ ...p, password: e.target.value }))}
              minLength={6}
              required
            />
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                placeholder="Staff ID (e.g. STF-2042)"
                value={newStaff.staffId}
                onChange={(e) => setNewStaff((p) => ({ ...p, staffId: e.target.value }))}
              />
              <Select
                value={newStaff.department}
                onValueChange={(val) => setNewStaff((p) => ({ ...p, department: val }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Department" />
                </SelectTrigger>
                <SelectContent>
                  {STAFF_DEPARTMENTS.map((d) => (
                    <SelectItem key={d} value={d}>
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Input
              placeholder="Specialization (optional)"
              value={newStaff.specialization}
              onChange={(e) => setNewStaff((p) => ({ ...p, specialization: e.target.value }))}
            />
            {actionError && <p className="text-xs text-danger">{actionError}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)} disabled={isSaving}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? "Creating…" : "Create Staff"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
