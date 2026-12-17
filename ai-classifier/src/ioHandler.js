const fs = require("node:fs/promises")
const path = require("node:path")

const MODEL_JSON_FILE = "model.json"
const WEIGHTS_BIN_FILE = "weights.bin"
const METADATA_FILE = "metadata.json"

/**
 * Checks whether a real trained model exists on disk.
 */
async function hasSavedModel(dirPath) {
  try {
    await fs.access(path.join(dirPath, MODEL_JSON_FILE))
    await fs.access(path.join(dirPath, WEIGHTS_BIN_FILE))
    return true
  } catch {
    return false
  }
}

/**
 * Pure-JS TensorFlow.js IOHandler using node:fs/promises so models can be
 * saved and loaded locally without @tensorflow/tfjs-node.
 */
function createFileSystemIOHandler(dirPath) {
  return {
    async save(modelArtifacts) {
      await fs.mkdir(dirPath, { recursive: true })

      const weightsBuffer = Buffer.from(modelArtifacts.weightData)
      await fs.writeFile(path.join(dirPath, WEIGHTS_BIN_FILE), weightsBuffer)

      const modelJSON = {
        modelTopology: modelArtifacts.modelTopology,
        format: modelArtifacts.format,
        generatedBy: modelArtifacts.generatedBy,
        convertedBy: modelArtifacts.convertedBy,
        weightsManifest: [
          {
            paths: [WEIGHTS_BIN_FILE],
            weights: modelArtifacts.weightSpecs,
          },
        ],
      }

      await fs.writeFile(path.join(dirPath, MODEL_JSON_FILE), JSON.stringify(modelJSON, null, 2), "utf8")

      return {
        modelArtifactsInfo: {
          dateSaved: new Date(),
          modelTopologyType: "JSON",
          weightDataBytes: weightsBuffer.byteLength,
        },
      }
    },

    async load() {
      const rawJSON = await fs.readFile(path.join(dirPath, MODEL_JSON_FILE), "utf8")
      const modelJSON = JSON.parse(rawJSON)
      const weightsFile = modelJSON.weightsManifest?.[0]?.paths?.[0] || WEIGHTS_BIN_FILE
      const weightsBuffer = await fs.readFile(path.join(dirPath, weightsFile))
      const weightData = weightsBuffer.buffer.slice(
        weightsBuffer.byteOffset,
        weightsBuffer.byteOffset + weightsBuffer.byteLength
      )

      return {
        modelTopology: modelJSON.modelTopology,
        format: modelJSON.format,
        generatedBy: modelJSON.generatedBy,
        convertedBy: modelJSON.convertedBy,
        weightSpecs: modelJSON.weightsManifest?.[0]?.weights || [],
        weightData,
      }
    },
  }
}

module.exports = {
  MODEL_JSON_FILE,
  WEIGHTS_BIN_FILE,
  METADATA_FILE,
  hasSavedModel,
  createFileSystemIOHandler,
}
