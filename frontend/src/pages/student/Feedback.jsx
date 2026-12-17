import { useEffect, useState } from "react"
import { Star, CheckCircle2, AlertCircle, MessageSquare } from "lucide-react"
import { useAuth } from "@/hooks/useAuth"
import { getStudentIssues, getMyFeedback, submitFeedback } from "@/services/issueService"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select"

const NONE = "none"

export default function Feedback() {
  const { user } = useAuth()
  const [issues, setIssues] = useState([])
  const [feedbackList, setFeedbackList] = useState([])
  const [rating, setRating] = useState(5)
  const [issueId, setIssueId] = useState(NONE)
  const [comment, setComment] = useState("")
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [successMsg, setSuccessMsg] = useState("")
  const [errorMsg, setErrorMsg] = useState("")

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)

    Promise.all([getStudentIssues(user.id), getMyFeedback()])
      .then(([issueData, fbData]) => {
        if (cancelled) return
        setIssues(issueData)
        setFeedbackList(fbData)
      })
      .catch(() => {
        if (!cancelled) setErrorMsg("Couldn't load feedback right now.")
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [user.id])

  async function handleSubmit(e) {
    e.preventDefault()
    setSuccessMsg("")
    setErrorMsg("")

    if (!comment.trim()) {
      setErrorMsg("Please write your feedback before submitting.")
      return
    }

    setIsSubmitting(true)
    try {
      const created = await submitFeedback({
        rating,
        comment: comment.trim(),
        issueId: issueId === NONE ? null : issueId,
      })
      setFeedbackList((prev) => [created, ...prev])
      setComment("")
      setIssueId(NONE)
      setRating(5)
      setSuccessMsg("Thank you — your feedback has been saved.")
    } catch (err) {
      setErrorMsg(err.message || "Could not submit feedback. Please try again.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Feedback</h2>
        <p className="text-sm text-muted-foreground">Share feedback on issue resolution and campus maintenance.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Submit Feedback</CardTitle>
          <CardDescription>Rate your experience and optionally link it to one of your reported issues.</CardDescription>
        </CardHeader>
        <CardContent>
          {successMsg && (
            <div className="mb-4 flex items-center gap-2 rounded-md border border-success/30 bg-success/10 px-3 py-2 text-sm text-success">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {successMsg}
            </div>
          )}
          {errorMsg && (
            <div className="mb-4 flex items-center gap-2 rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <p className="text-sm font-medium text-foreground">Rating</p>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setRating(value)}
                    aria-label={`Rate ${value} out of 5`}
                    className="rounded p-1 hover:bg-muted"
                  >
                    <Star
                      className={`h-5 w-5 ${
                        value <= rating ? "fill-warning text-warning" : "text-muted-foreground"
                      }`}
                    />
                  </button>
                ))}
                <span className="ml-2 text-xs text-muted-foreground">{rating} / 5</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="feedback-issue" className="text-sm font-medium text-foreground">
                Related Issue <span className="text-xs font-normal text-muted-foreground">(optional)</span>
              </label>
              <Select value={issueId} onValueChange={setIssueId} disabled={isSubmitting}>
                <SelectTrigger id="feedback-issue">
                  <SelectValue placeholder="Select an issue" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>General campus feedback</SelectItem>
                  {issues.map((i) => (
                    <SelectItem key={i.id} value={i.id}>
                      {i.id} · {i.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="feedback-comment" className="text-sm font-medium text-foreground">
                Comments <span className="text-danger">*</span>
              </label>
              <Textarea
                id="feedback-comment"
                rows={3}
                maxLength={500}
                placeholder="Tell us how the resolution went or what can be improved..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                disabled={isSubmitting}
              />
            </div>

            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Submitting…" : "Submit Feedback"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-foreground">Your Submitted Feedback</h3>
        {isLoading ? (
          <div className="h-20 animate-pulse rounded-lg border border-border bg-muted/50" />
        ) : feedbackList.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border py-8 text-center">
            <MessageSquare className="h-6 w-6 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">You haven't submitted any feedback yet.</p>
          </div>
        ) : (
          feedbackList.map((item) => (
            <Card key={item.id}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {Array.from({ length: item.rating }).map((_, idx) => (
                      <Star key={idx} className="h-3.5 w-3.5 fill-warning text-warning" />
                    ))}
                    {item.issueId && (
                      <span className="ml-2 text-xs font-medium text-muted-foreground">{item.issueId}</span>
                    )}
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {new Date(item.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <p className="mt-2 text-sm text-foreground">{item.comment}</p>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  )
}
