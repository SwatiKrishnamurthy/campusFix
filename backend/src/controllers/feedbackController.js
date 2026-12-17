const Feedback = require("../models/Feedback")
const asyncHandler = require("../utils/asyncHandler")

// GET /api/v1/feedback/mine — student's own submitted feedback
const getMyFeedback = asyncHandler(async (req, res) => {
  const items = await Feedback.find({ user: req.user._id }).sort({ createdAt: -1 })
  res.status(200).json({ success: true, data: items.map((f) => f.toPublicJSON()) })
})

// POST /api/v1/feedback — student submits feedback
const createFeedback = asyncHandler(async (req, res) => {
  const { rating, comment, issueId } = req.body
  const numRating = Number(rating)

  if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
    return res.status(400).json({ success: false, message: "Rating must be an integer between 1 and 5." })
  }
  if (!comment || !String(comment).trim()) {
    return res.status(400).json({ success: false, message: "Feedback comment is required." })
  }

  const item = await Feedback.create({
    user: req.user._id,
    userName: req.user.name,
    issueId: issueId ? String(issueId).trim() : null,
    rating: numRating,
    comment: String(comment).trim(),
  })

  res.status(201).json({ success: true, data: item.toPublicJSON() })
})

// GET /api/v1/feedback — admin views all feedback
const getAllFeedback = asyncHandler(async (req, res) => {
  const items = await Feedback.find().sort({ createdAt: -1 })
  res.status(200).json({ success: true, data: items.map((f) => f.toPublicJSON()) })
})

module.exports = { getMyFeedback, createFeedback, getAllFeedback }
