require("node:dns").setDefaultResultOrder("ipv4first")
const fs = require("node:fs/promises")
const path = require("node:path")
const tf = require("@tensorflow/tfjs")
require("@tensorflow/tfjs-backend-wasm")
const mobilenet = require("@tensorflow-models/mobilenet")

const { AI_CLASSES, CATEGORY_MAP, CONFIDENCE_THRESHOLD, SAVED_MODEL_DIR } = require("./config")
const { METADATA_FILE, hasSavedModel, createFileSystemIOHandler } = require("./ioHandler")
const { imageToRgbTensor } = require("./imagePreprocess")
const { generateGradCam } = require("./gradCam")

let backendReady = false
let mobilenetModel = null
let headModel = null
let loadedMetadata = null

async function initInferenceBackend() {
  if (backendReady) return tf.getBackend()

  try {
    await tf.setBackend("wasm")
    await tf.ready()
  } catch {
    await tf.setBackend("cpu")
    await tf.ready()
  }

  backendReady = true
  return tf.getBackend()
}

async function getModelStatus() {
  const modelExists = await hasSavedModel(SAVED_MODEL_DIR)
  if (!modelExists) {
    return {
      available: false,
      modelDir: SAVED_MODEL_DIR,
      confidenceThreshold: CONFIDENCE_THRESHOLD,
      reason: "Trained 4-class model not found in ai-classifier/saved-model. Run training first.",
    }
  }

  let metadata = null
  try {
    const raw = await fs.readFile(path.join(SAVED_MODEL_DIR, METADATA_FILE), "utf8")
    metadata = JSON.parse(raw)
  } catch {
    metadata = null
  }

  return {
    available: true,
    modelDir: SAVED_MODEL_DIR,
    confidenceThreshold: CONFIDENCE_THRESHOLD,
    classes: metadata?.classes || AI_CLASSES,
    trainedAt: metadata?.trainedAt || null,
    bestValAccuracy: metadata?.bestValAccuracy ?? null,
    testAccuracy: metadata?.testMetrics?.accuracy ?? null,
  }
}

async function ensureModelsLoaded() {
  const modelExists = await hasSavedModel(SAVED_MODEL_DIR)
  if (!modelExists) {
    return {
      available: false,
      reason: "Trained 4-class model not found in ai-classifier/saved-model. Run training first.",
    }
  }

  try {
    await initInferenceBackend()

    if (!loadedMetadata) {
      try {
        const raw = await fs.readFile(path.join(SAVED_MODEL_DIR, METADATA_FILE), "utf8")
        loadedMetadata = JSON.parse(raw)
      } catch {
        loadedMetadata = { classes: AI_CLASSES }
      }
    }

    if (!mobilenetModel) {
      mobilenetModel = await mobilenet.load({ version: 2, alpha: 1.0 })
    }

    if (!headModel) {
      headModel = await tf.loadLayersModel(createFileSystemIOHandler(SAVED_MODEL_DIR))
    }

    return { available: true }
  } catch (err) {
    mobilenetModel = null
    headModel = null
    loadedMetadata = null
    return {
      available: false,
      reason: `Failed to load AI model: ${err?.message || "Unknown model-loading error."}`,
    }
  }
}

function resolveThreshold(override) {
  if (typeof override === "number" && Number.isFinite(override) && override >= 0 && override <= 1) {
    return override
  }
  return CONFIDENCE_THRESHOLD
}

/**
 * Classifies an image Buffer using the trained 4-class MobileNetV2 transfer-
 * learning head. Handles unavailable models, invalid images, and low-
 * confidence predictions safely without fabricating scores.
 */
async function classifyBuffer(imageBuffer, { confidenceThreshold } = {}) {
  if (!Buffer.isBuffer(imageBuffer) || imageBuffer.length === 0) {
    return {
      available: false,
      invalidImage: true,
      reason: "A non-empty image Buffer is required for classification.",
    }
  }

  const loadState = await ensureModelsLoaded()
  if (!loadState.available) {
    return {
      available: false,
      reason: loadState.reason,
    }
  }

  let rgbTensor = null
  try {
    rgbTensor = await imageToRgbTensor(imageBuffer)
  } catch (err) {
    return {
      available: false,
      invalidImage: true,
      reason: `Invalid or unreadable image: ${err?.message || "Unsupported image format."}`,
    }
  }

  const threshold = resolveThreshold(confidenceThreshold)
  const classes = loadedMetadata?.classes || AI_CLASSES

  let probsTensor = null
  try {
    probsTensor = tf.tidy(() => {
      const embedding = mobilenetModel.infer(rgbTensor, true)
      return headModel.predict(embedding)
    })

    const probabilities = Array.from(await probsTensor.data())
    const predictions = classes
      .map((className, index) => ({
        className,
        mappedCategory: CATEGORY_MAP[className] || "Other",
        confidence: Number((probabilities[index] ?? 0).toFixed(4)),
      }))
      .sort((a, b) => b.confidence - a.confidence)

    const top = predictions[0]
    const topClassIndex = Math.max(0, classes.indexOf(top.className))
    const isLowConfidence = top.confidence < threshold

    const gradCam = await generateGradCam({
      rgbTensor,
      imageBuffer,
      mobilenetModel,
      headModel,
      targetClassIndex: topClassIndex,
      targetClassName: top.className,
    })

    return {
      available: true,
      backend: tf.getBackend(),
      predictedClass: top.className,
      mappedCategory: top.mappedCategory,
      suggestedCategory: isLowConfidence ? null : top.mappedCategory,
      confidence: top.confidence,
      confidenceThreshold: threshold,
      isLowConfidence,
      message: isLowConfidence
        ? `Low confidence (${Math.round(top.confidence * 100)}%). Please select the category manually.`
        : null,
      predictions,
      gradCam,
    }
  } catch (err) {
    return {
      available: false,
      reason: `Inference failed: ${err?.message || "Unknown inference error."}`,
    }
  } finally {
    if (rgbTensor) rgbTensor.dispose()
    if (probsTensor) probsTensor.dispose()
  }
}

module.exports = {
  getModelStatus,
  classifyBuffer,
}
