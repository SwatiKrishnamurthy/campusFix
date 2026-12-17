const path = require("node:path")
const { Worker } = require("node:worker_threads")
const { AI_CLASSES, CATEGORY_MAP, DEFAULT_INFERENCE_TIMEOUT_MS } = require("./config")
const { getModelStatus } = require("./classifier")

const WORKER_PATH = path.join(__dirname, "worker.js")

let workerInstance = null
let requestCounter = 0
const pendingRequests = new Map()

function resetWorker(err) {
  for (const [, entry] of pendingRequests) {
    clearTimeout(entry.timer)
    entry.reject(err || new Error("AI worker terminated unexpectedly."))
  }
  pendingRequests.clear()
  workerInstance = null
}

function getWorker() {
  if (workerInstance) return workerInstance

  const worker = new Worker(WORKER_PATH)
  worker.on("message", (msg) => {
    const entry = pendingRequests.get(msg.id)
    if (!entry) return
    clearTimeout(entry.timer)
    pendingRequests.delete(msg.id)

    if (msg.ok) {
      entry.resolve(msg.data)
    } else {
      entry.reject(new Error(msg.error || "AI worker request failed."))
    }
  })

  worker.on("error", (err) => {
    resetWorker(err)
  })

  worker.on("exit", (code) => {
    if (code !== 0) {
      resetWorker(new Error(`AI worker exited with code ${code}.`))
    } else {
      workerInstance = null
    }
  })

  // Allow the Node.js process to exit cleanly if the worker is idle.
  worker.unref()
  workerInstance = worker
  return worker
}

function sendToWorker(type, payload, timeoutMs = DEFAULT_INFERENCE_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const worker = getWorker()
    const id = ++requestCounter

    const timer = setTimeout(() => {
      pendingRequests.delete(id)
      reject(new Error(`AI classification timed out after ${timeoutMs}ms.`))
    }, timeoutMs)

    pendingRequests.set(id, { resolve, reject, timer })
    worker.postMessage({ id, type, payload })
  })
}

/**
 * Runs 4-class image classification in a non-blocking Worker thread.
 * Returns { available: false, reason } if no trained model exists yet.
 */
async function classifyImage(imageBuffer, { timeoutMs = DEFAULT_INFERENCE_TIMEOUT_MS } = {}) {
  if (!Buffer.isBuffer(imageBuffer) || imageBuffer.length === 0) {
    throw new Error("classifyImage expects a non-empty Buffer.")
  }

  return sendToWorker("classify", { buffer: imageBuffer }, timeoutMs)
}

/**
 * Fast non-blocking check for whether a trained model exists on disk.
 */
async function getStatus() {
  return getModelStatus()
}

module.exports = {
  AI_CLASSES,
  CATEGORY_MAP,
  classifyImage,
  getStatus,
}
