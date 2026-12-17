const mongoose = require("mongoose")

const feedbackSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    userName: { type: String, required: true },
    issueId: { type: String, default: null },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: [true, "Feedback comment is required."], trim: true, maxlength: 500 },
  },
  { timestamps: true }
)

feedbackSchema.index({ user: 1, createdAt: -1 })

feedbackSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: this._id.toString(),
    userId: this.user.toString(),
    userName: this.userName,
    issueId: this.issueId,
    rating: this.rating,
    comment: this.comment,
    createdAt: this.createdAt,
  }
}

module.exports = mongoose.model("Feedback", feedbackSchema)
