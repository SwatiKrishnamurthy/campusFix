import { useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { Loader2, CheckCircle2 } from "lucide-react"
import { useAuth } from "@/hooks/useAuth"
import { createIssue, classifyIssueImage } from "@/services/issueService"
import { ISSUE_CATEGORIES, ISSUE_PRIORITIES } from "@/data/mockIssues"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select"
import ImageUpload from "@/components/issues/ImageUpload"

const DESCRIPTION_MAX_LENGTH = 500
const MIN_AI_CONFIDENCE = 0.6

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error("Failed to read image file."))
    reader.readAsDataURL(file)
  })
}

const initialForm = {
  title: "",
  category: "",
  description: "",
  location: "",
  building: "",
  floor: "",
  room: "",
  priority: "",
}

export default function ReportIssue() {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [form, setForm] = useState(initialForm)
  const [image, setImage] = useState(null)
  const [errors, setErrors] = useState({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState("")
  const [submittedId, setSubmittedId] = useState(null)
  const [isClassifying, setIsClassifying] = useState(false)
  const [aiSuggestion, setAiSuggestion] = useState(null)

  const classifyRequestIdRef = useRef(0)
  const categoryManuallyEditedRef = useRef(false)

  function setField(field, val) {
    setForm((prev) => ({ ...prev, [field]: val }))
  }

  const hasPassingAiClassification = Boolean(
    !isClassifying &&
      image?.file &&
      aiSuggestion?.available &&
      !aiSuggestion.isLowConfidence &&
      typeof aiSuggestion.confidence === "number" &&
      aiSuggestion.confidence >= MIN_AI_CONFIDENCE &&
      aiSuggestion.suggestedCategory
  )

  async function handleImageChange(nextImage) {
    setImage(nextImage)
    classifyRequestIdRef.current += 1
    const requestId = classifyRequestIdRef.current
    setAiSuggestion(null)
    setErrors((prev) => ({ ...prev, image: undefined }))

    if (!nextImage?.file) {
      setIsClassifying(false)
      return
    }

    categoryManuallyEditedRef.current = false
    setIsClassifying(true)
    try {
      const dataUrl = await readFileAsDataUrl(nextImage.file)
      if (requestId !== classifyRequestIdRef.current) return

      const result = await classifyIssueImage(dataUrl)
      if (requestId !== classifyRequestIdRef.current) return

      setAiSuggestion(result)
      if (
        result?.available &&
        !result.isLowConfidence &&
        typeof result.confidence === "number" &&
        result.confidence >= MIN_AI_CONFIDENCE &&
        result.suggestedCategory &&
        !categoryManuallyEditedRef.current
      ) {
        setForm((prev) => ({ ...prev, category: result.suggestedCategory }))
        setErrors((prev) => ({ ...prev, category: undefined }))
      }
    } catch (err) {
      if (requestId !== classifyRequestIdRef.current) return
      setAiSuggestion({
        available: false,
        reason: err?.message || "AI classification failed. Please upload a clearer image and try again.",
      })
    } finally {
      if (requestId === classifyRequestIdRef.current) {
        setIsClassifying(false)
      }
    }
  }

  function validate() {
    const nextErrors = {}
    if (!form.title.trim()) nextErrors.title = "Issue title is required."
    if (!form.category) nextErrors.category = "Please select a category."
    if (!form.description.trim()) nextErrors.description = "Please describe the issue."
    if (!form.location.trim()) nextErrors.location = "Location is required."
    if (!form.priority) nextErrors.priority = "Please select a priority."
    if (!image?.file) {
      nextErrors.image = "Please attach a valid image of the issue."
    } else if (isClassifying) {
      nextErrors.image = "Please wait for AI image classification to finish."
    } else if (!aiSuggestion?.available) {
      nextErrors.image = "AI classification failed or is unavailable. Please upload a clearer image and try again."
    } else if (
      aiSuggestion.isLowConfidence ||
      typeof aiSuggestion.confidence !== "number" ||
      aiSuggestion.confidence < MIN_AI_CONFIDENCE
    ) {
      nextErrors.image =
        "AI confidence is below 60%. Please upload a clearer image showing the issue before submitting."
    }
    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSubmitError("")
    if (!validate()) return
    if (isSubmitting || isClassifying || !hasPassingAiClassification) return

    setIsSubmitting(true)
    try {
      const created = await createIssue({
        ...form,
        reportedBy: user.id,
        reportedByName: user.name,
        image: image?.previewUrl ?? null,
      })
      setSubmittedId(created.id)
    } catch (err) {
      setSubmitError(err.message || "Something went wrong while submitting your issue. Please try again.")
    } finally {
      setIsSubmitting(false)
    }
  }

  // Success state — shown in place of the form right after a successful submit.
  if (submittedId) {
    return (
      <div className="mx-auto max-w-lg">
        <Card className="p-6 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-success" />
          <h2 className="mt-3 text-lg font-semibold text-foreground">Issue reported</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Your issue <span className="font-medium text-foreground">{submittedId}</span> has been
            submitted and is now <span className="font-medium">Pending</span> review.
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button onClick={() => navigate(`/student/issues/${submittedId}`)}>Track this issue</Button>
            <Button
              variant="outline"
              onClick={() => {
                setForm(initialForm)
                setImage(null)
                setAiSuggestion(null)
                setIsClassifying(false)
                categoryManuallyEditedRef.current = false
                setSubmittedId(null)
              }}
            >
              Report another issue
            </Button>
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Card>
        <CardHeader>
          <CardTitle>Report a Campus Issue</CardTitle>
          <CardDescription>
            Give as much detail as you can — it helps staff resolve it faster.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {submitError && (
            <div role="alert" className="mb-4 rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
              {submitError}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <div className="space-y-1.5">
              <label htmlFor="title" className="text-sm font-medium text-foreground">
                Issue Title <span className="text-danger">*</span>
              </label>
              <Input
                id="title"
                placeholder="e.g. Broken fan in Classroom 204"
                value={form.title}
                onChange={(e) => setField("title", e.target.value)}
                disabled={isSubmitting}
                aria-invalid={Boolean(errors.title)}
              />
              {errors.title && <p className="text-xs text-danger">{errors.title}</p>}
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="category" className="text-sm font-medium text-foreground">
                  Category <span className="text-danger">*</span>
                </label>
                <Select
                  value={form.category}
                  onValueChange={(v) => {
                    categoryManuallyEditedRef.current = true
                    setField("category", v)
                  }}
                  disabled={isSubmitting}
                >
                  <SelectTrigger id="category" aria-invalid={Boolean(errors.category)}>
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    {ISSUE_CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.category && <p className="text-xs text-danger">{errors.category}</p>}
                {isClassifying && (
                  <p className="text-xs text-muted-foreground">Analyzing image for category suggestion…</p>
                )}
                {!isClassifying && aiSuggestion?.available && !aiSuggestion.isLowConfidence && aiSuggestion.suggestedCategory && (
                  <p className="text-xs text-muted-foreground">
                    AI suggested <span className="font-medium text-foreground">{aiSuggestion.suggestedCategory}</span> (
                    {aiSuggestion.predictedClass} · {Math.round(aiSuggestion.confidence * 100)}%) — you can change this
                    anytime.
                  </p>
                )}
                {!isClassifying && aiSuggestion?.available && aiSuggestion.isLowConfidence && (
                  <p className="text-xs text-muted-foreground">
                    {aiSuggestion.message || "Low confidence prediction. Please select a category manually."}
                  </p>
                )}
                {!isClassifying && aiSuggestion && !aiSuggestion.available && (
                  <p className="text-xs text-muted-foreground">
                    {aiSuggestion.reason || "AI category suggestion unavailable. Please select a category manually."}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="priority" className="text-sm font-medium text-foreground">
                  Priority <span className="text-danger">*</span>
                </label>
                <Select value={form.priority} onValueChange={(v) => setField("priority", v)} disabled={isSubmitting}>
                  <SelectTrigger id="priority" aria-invalid={Boolean(errors.priority)}>
                    <SelectValue placeholder="Select priority" />
                  </SelectTrigger>
                  <SelectContent>
                    {ISSUE_PRIORITIES.map((p) => (
                      <SelectItem key={p} value={p}>
                        {p}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.priority && <p className="text-xs text-danger">{errors.priority}</p>}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between">
                <label htmlFor="description" className="text-sm font-medium text-foreground">
                  Description <span className="text-danger">*</span>
                </label>
                <span className="text-xs text-muted-foreground">
                  {form.description.length}/{DESCRIPTION_MAX_LENGTH}
                </span>
              </div>
              <Textarea
                id="description"
                rows={4}
                maxLength={DESCRIPTION_MAX_LENGTH}
                placeholder="Describe what's wrong, and anything else that would help staff fix it..."
                value={form.description}
                onChange={(e) => setField("description", e.target.value)}
                disabled={isSubmitting}
                aria-invalid={Boolean(errors.description)}
              />
              {errors.description && <p className="text-xs text-danger">{errors.description}</p>}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="location" className="text-sm font-medium text-foreground">
                Location <span className="text-danger">*</span>
              </label>
              <Input
                id="location"
                placeholder="e.g. Main Block"
                value={form.location}
                onChange={(e) => setField("location", e.target.value)}
                disabled={isSubmitting}
                aria-invalid={Boolean(errors.location)}
              />
              {errors.location && <p className="text-xs text-danger">{errors.location}</p>}
            </div>

            <div className="grid gap-5 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label htmlFor="building" className="text-sm font-medium text-foreground">
                  Building <span className="text-xs font-normal text-muted-foreground">(optional)</span>
                </label>
                <Input
                  id="building"
                  placeholder="e.g. CSE Block"
                  value={form.building}
                  onChange={(e) => setField("building", e.target.value)}
                  disabled={isSubmitting}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="floor" className="text-sm font-medium text-foreground">
                  Floor <span className="text-xs font-normal text-muted-foreground">(optional)</span>
                </label>
                <Input
                  id="floor"
                  placeholder="e.g. 2nd Floor"
                  value={form.floor}
                  onChange={(e) => setField("floor", e.target.value)}
                  disabled={isSubmitting}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="room" className="text-sm font-medium text-foreground">
                  Room / Area <span className="text-xs font-normal text-muted-foreground">(optional)</span>
                </label>
                <Input
                  id="room"
                  placeholder="e.g. Lab 2"
                  value={form.room}
                  onChange={(e) => setField("room", e.target.value)}
                  disabled={isSubmitting}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-sm font-medium text-foreground">
                Attach an image <span className="text-danger">*</span>
              </p>
              <ImageUpload value={image} onChange={handleImageChange} disabled={isSubmitting} />
              {errors.image && <p className="text-xs text-danger">{errors.image}</p>}

              {(isClassifying || aiSuggestion) && (
                <div
                  data-testid="ai-detection-card"
                  className="mt-3 rounded-xl border border-blue-200/80 bg-gradient-to-br from-white to-blue-50/40 p-4 text-sm shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">AI Detection Result</span>
                    {isClassifying ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-[#1E3A8A]">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Analyzing…
                      </span>
                    ) : hasPassingAiClassification ? (
                      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                        Verified (≥ 60%)
                      </span>
                    ) : aiSuggestion?.available ? (
                      <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
                        Low Confidence (&lt; 60%)
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700 ring-1 ring-red-200">
                        Classification Failed
                      </span>
                    )}
                  </div>

                  {isClassifying ? (
                    <p className="mt-2 text-xs text-slate-600">
                      Running TensorFlow.js MobileNetV2 classification and Grad-CAM explanation…
                    </p>
                  ) : aiSuggestion?.available ? (
                    <div className="mt-3 space-y-3">
                      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-4">
                        <div className="rounded-lg bg-white/90 p-2.5 ring-1 ring-slate-200/70">
                          <dt className="text-slate-500">Detected issue class</dt>
                          <dd className="mt-0.5 font-semibold text-slate-900">{aiSuggestion.predictedClass || "—"}</dd>
                        </div>
                        <div className="rounded-lg bg-white/90 p-2.5 ring-1 ring-slate-200/70">
                          <dt className="text-slate-500">Mapped CampusFix category</dt>
                          <dd className="mt-0.5 font-semibold text-[#1E3A8A]">
                            {aiSuggestion.mappedCategory || aiSuggestion.suggestedCategory || "—"}
                          </dd>
                        </div>
                        <div className="rounded-lg bg-white/90 p-2.5 ring-1 ring-slate-200/70">
                          <dt className="text-slate-500">Confidence</dt>
                          <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
                            {typeof aiSuggestion.confidence === "number"
                              ? `${Math.round(aiSuggestion.confidence * 100)}%`
                              : "—"}
                          </dd>
                        </div>
                        <div className="rounded-lg bg-white/90 p-2.5 ring-1 ring-slate-200/70">
                          <dt className="text-slate-500">Classification status</dt>
                          <dd className="mt-0.5 font-semibold text-slate-900">
                            {hasPassingAiClassification ? "Ready to submit" : "Below 60% threshold"}
                          </dd>
                        </div>
                      </dl>

                      {aiSuggestion.gradCam?.available ? (
                        <div
                          data-testid="gradcam-panel"
                          className="rounded-lg border border-slate-200/80 bg-white/90 p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-800">
                              Explainable AI (Grad-CAM Heatmap)
                            </p>
                            <span className="text-[11px] text-slate-500">
                              {aiSuggestion.gradCam.method}
                            </span>
                          </div>
                          <div className="mt-2.5 grid grid-cols-2 gap-3 sm:max-w-sm">
                            <div className="space-y-1">
                              <img
                                src={aiSuggestion.gradCam.overlayDataUrl}
                                alt="Grad-CAM overlay on uploaded issue image"
                                className="h-32 w-full rounded-lg border border-slate-200 object-cover"
                              />
                              <p className="text-center text-[11px] font-medium text-slate-600">Grad-CAM Overlay</p>
                            </div>
                            <div className="space-y-1">
                              <img
                                src={aiSuggestion.gradCam.heatmapDataUrl}
                                alt="Grad-CAM raw gradient heatmap"
                                className="h-32 w-full rounded-lg border border-slate-200 bg-slate-900/5 object-cover"
                              />
                              <p className="text-center text-[11px] font-medium text-slate-600">Attention Heatmap</p>
                            </div>
                          </div>
                        </div>
                      ) : aiSuggestion.gradCam ? (
                        <p className="text-xs text-slate-500">
                          {aiSuggestion.gradCam.reason || "Grad-CAM visual explanation is unavailable for this image."}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {!isClassifying &&
                    aiSuggestion?.available &&
                    (aiSuggestion.isLowConfidence ||
                      typeof aiSuggestion.confidence !== "number" ||
                      aiSuggestion.confidence < MIN_AI_CONFIDENCE) && (
                      <p className="mt-2.5 text-xs font-medium text-danger">
                        Confidence is below 60%. Please upload a clearer image showing the issue before submitting.
                      </p>
                    )}

                  {!isClassifying && aiSuggestion && !aiSuggestion.available && (
                    <p className="mt-2.5 text-xs font-medium text-danger">
                      {aiSuggestion.reason || "Classification failed. Please upload a clearer image and try again."}
                    </p>
                  )}
                </div>
              )}
            </div>

            <Button type="submit" className="w-full sm:w-auto" disabled={isSubmitting || isClassifying}>
              {(isSubmitting || isClassifying) && <Loader2 className="h-4 w-4 animate-spin" />}
              {isSubmitting ? "Submitting…" : isClassifying ? "Analyzing image…" : "Submit Issue"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
