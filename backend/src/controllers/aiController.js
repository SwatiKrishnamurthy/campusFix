const asyncHandler = require("../utils/asyncHandler")
const { classifyImage } = require("../../../ai-classifier/src")

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"])
const MAX_IMAGE_BYTES = 5 * 1024 * 1024 // 5MB raw binary limit, matching ImageUpload.jsx

function parseImageDataUrl(rawImage) {
  if (typeof rawImage !== "string" || !rawImage.trim()) {
    return { ok: false, message: "An image data URL is required." }
  }

  const match = rawImage.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/)
  if (!match) {
    return { ok: false, message: "Invalid image format. Please upload a JPG, PNG, or WEBP image." }
  }

  const mimeType = match[1].toLowerCase()
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return { ok: false, message: "Unsupported image type. Please upload a JPG, PNG, or WEBP image." }
  }

  const buffer = Buffer.from(match[2], "base64")
  if (buffer.length === 0) {
    return { ok: false, message: "Uploaded image is empty." }
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    return { ok: false, message: "Image must be smaller than 5MB." }
  }

  return { ok: true, buffer }
}

// POST /api/v1/issues/classify-image — optional AI category suggestion for students.
// Never exposes internal errors or blocks manual issue reporting.
const classifyIssueImage = asyncHandler(async (req, res) => {
  const parsed = parseImageDataUrl(req.body?.image)
  if (!parsed.ok) {
    return res.status(400).json({ success: false, message: parsed.message })
  }

  try {
    const result = await classifyImage(parsed.buffer)

    if (result?.invalidImage) {
      return res.status(400).json({
        success: false,
        message: "Invalid or unreadable image. Please upload a valid JPG, PNG, or WEBP image.",
      })
    }

    if (!result?.available) {
      return res.status(200).json({
        success: true,
        data: {
          available: false,
          reason: "AI category suggestion is currently unavailable. Please select a category manually.",
        },
      })
    }

    return res.status(200).json({
      success: true,
      data: result,
    })
  } catch (err) {
    console.error(`[AI] Classification error: ${err?.message || err}`)
    return res.status(200).json({
      success: true,
      data: {
        available: false,
        reason: "AI category suggestion is temporarily unavailable. Please select a category manually.",
      },
    })
  }
})

module.exports = { classifyIssueImage }
