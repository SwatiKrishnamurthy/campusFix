const { parentPort } = require("node:worker_threads")
const { classifyBuffer, getModelStatus } = require("./classifier")

if (!parentPort) {
  throw new Error("worker.js must be executed inside a Node.js worker_threads Worker.")
}

parentPort.on("message", async (message) => {
  const { id, type, payload } = message || {}

  try {
    if (type === "status") {
      const status = await getModelStatus()
      parentPort.postMessage({ id, ok: true, data: status })
      return
    }

    if (type === "classify") {
      const buffer = Buffer.from(payload.buffer)
      const result = await classifyBuffer(buffer)
      parentPort.postMessage({ id, ok: true, data: result })
      return
    }

    parentPort.postMessage({ id, ok: false, error: `Unknown worker message type: ${type}` })
  } catch (err) {
    parentPort.postMessage({
      id,
      ok: false,
      error: err?.message || "Inference worker failed.",
    })
  }
})
