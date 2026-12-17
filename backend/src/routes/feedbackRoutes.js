const express = require("express")
const { getMyFeedback, createFeedback, getAllFeedback } = require("../controllers/feedbackController")
const { protect } = require("../middleware/authMiddleware")
const { authorize } = require("../middleware/authorizeMiddleware")

const router = express.Router()

router.use(protect)

router.get("/mine", authorize("student"), getMyFeedback)
router.post("/", authorize("student"), createFeedback)
router.get("/", authorize("admin"), getAllFeedback)

module.exports = router
