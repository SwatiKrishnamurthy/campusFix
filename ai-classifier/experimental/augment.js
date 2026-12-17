const sharp = require("sharp")
const tf = require("@tensorflow/tfjs")
const { INPUT_SIZE } = require("../src/config")

/**
 * Generates realistic training-only augmented [224, 224, 3] int32 RGB tensors
 * using sharp: horizontal flip, small rotation (±12°), zoom/crop, brightness,
 * and contrast variations. Never used on validation or test splits.
 */
async function createAugmentedTrainTensors(filePath, { numAugmented = 2 } = {}) {
  const tensors = []

  // 1. Original (unaugmented) training image
  const origRaw = await sharp(filePath)
    .rotate()
    .removeAlpha()
    .toColorspace("srgb")
    .resize(INPUT_SIZE, INPUT_SIZE, { fit: "cover" })
    .raw()
    .toBuffer()
  tensors.push(tf.tensor3d(new Uint8Array(origRaw), [INPUT_SIZE, INPUT_SIZE, 3], "int32"))

  // 2. Realistic augmented variants
  for (let i = 0; i < numAugmented; i += 1) {
    const flip = i % 2 === 0 || Math.random() < 0.5
    const angle = Number(((Math.random() * 2 - 1) * 12).toFixed(1)) // -12° to +12°
    const brightness = Number((0.88 + Math.random() * 0.24).toFixed(2)) // 0.88 - 1.12
    const contrast = Number((0.9 + Math.random() * 0.22).toFixed(2)) // 0.90 - 1.12
    const zoomScale = 1 + Math.random() * 0.15 // 1.00 - 1.15x zoom
    const enlarged = Math.round(INPUT_SIZE * zoomScale)
    const maxOffset = Math.max(0, enlarged - INPUT_SIZE)
    const left = maxOffset > 0 ? Math.floor(Math.random() * (maxOffset + 1)) : 0
    const top = maxOffset > 0 ? Math.floor(Math.random() * (maxOffset + 1)) : 0

    const resizedBuf = await sharp(filePath)
      .rotate()
      .removeAlpha()
      .toColorspace("srgb")
      .resize(enlarged, enlarged, { fit: "cover" })
      .toBuffer()

    let pipeline = sharp(resizedBuf).extract({ left, top, width: INPUT_SIZE, height: INPUT_SIZE })

    if (flip) {
      pipeline = pipeline.flop()
    }

    if (Math.abs(angle) >= 1) {
      pipeline = pipeline
        .rotate(angle, { background: { r: 128, g: 128, b: 128 } })
        .resize(INPUT_SIZE, INPUT_SIZE, { fit: "cover" })
    }

    pipeline = pipeline
      .modulate({ brightness })
      .linear(contrast, -(128 * contrast) + 128)

    const augRaw = await pipeline.raw().toBuffer()
    tensors.push(tf.tensor3d(new Uint8Array(augRaw), [INPUT_SIZE, INPUT_SIZE, 3], "int32"))
  }

  return tensors
}

module.exports = { createAugmentedTrainTensors }
