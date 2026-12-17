import { useState } from "react"
import { CheckCircle2, AlertCircle } from "lucide-react"
import { useAuth } from "@/hooks/useAuth"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"

const PREF_KEY = "campusfix_ui_prefs"

function loadPrefs() {
  try {
    return JSON.parse(localStorage.getItem(PREF_KEY) || "{}")
  } catch {
    return {}
  }
}

export default function Settings() {
  const { user, updateUser } = useAuth()
  const initialPrefs = loadPrefs()

  const [name, setName] = useState(user?.name ?? "")
  const [emailAlerts, setEmailAlerts] = useState(initialPrefs.emailAlerts ?? true)
  const [compactCards, setCompactCards] = useState(initialPrefs.compactCards ?? false)
  const [isSaving, setIsSaving] = useState(false)
  const [statusMsg, setStatusMsg] = useState("")
  const [errorMsg, setErrorMsg] = useState("")
  const isStudent = user?.role === "student"

  async function handleSaveAccount(e) {
    e.preventDefault()
    setStatusMsg("")
    setErrorMsg("")

    if (!name.trim()) {
      setErrorMsg("Display name cannot be empty.")
      return
    }

    setIsSaving(true)
    try {
      await updateUser({ name: name.trim() })
      localStorage.setItem(PREF_KEY, JSON.stringify({ emailAlerts, compactCards }))
      setStatusMsg("Settings saved.")
    } catch (err) {
      setErrorMsg(err.message || "Could not save settings. Please try again.")
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Settings</h2>
        <p className="text-sm text-muted-foreground">Manage your account display name and portal preferences.</p>
      </div>

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-md border border-success/30 bg-success/10 px-3 py-2 text-sm text-success">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {statusMsg}
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSaveAccount} className="space-y-4">
        <Card className={isStudent ? "rounded-xl border-slate-200/80 bg-white shadow-xs" : undefined}>
          <CardHeader>
            <CardTitle>Account</CardTitle>
            <CardDescription>Persisted to your CampusFix profile.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="settings-name" className="text-sm font-medium text-foreground">
                Full Name
              </label>
              <Input
                id="settings-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={isSaving}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <p className="text-sm font-medium text-foreground">Email</p>
                <p className="text-sm text-muted-foreground">{user?.email}</p>
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-foreground">Role</p>
                <p className="text-sm capitalize text-muted-foreground">{user?.role}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Portal Preferences</CardTitle>
            <CardDescription>Saved locally in this browser.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <label className="flex items-center gap-2.5 text-sm text-foreground">
              <Checkbox checked={emailAlerts} onCheckedChange={(v) => setEmailAlerts(Boolean(v))} />
              Highlight unread notifications in the header
            </label>
            <label className="flex items-center gap-2.5 text-sm text-foreground">
              <Checkbox checked={compactCards} onCheckedChange={(v) => setCompactCards(Boolean(v))} />
              Prefer compact issue summaries
            </label>
          </CardContent>
        </Card>

        <Button type="submit" disabled={isSaving}>
          {isSaving ? "Saving…" : "Save Settings"}
        </Button>
      </form>
    </div>
  )
}
