const sharp = require("sharp")
const tf = require("@tensorflow/tfjs")
const { INPUT_SIZE } = require("./config")

/**
 * Decodes a JPG/PNG/WEBP Buffer (or file path) into a [224, 224, 3] RGB
 * tensor with pixel values in [0, 255] as expected by
 * @tensorflow-models/mobilenet's infer() method.
 *
 * Caller is responsible for disposing the returned tensor.
 */
async function imageToRgbTensor(input, { flipHorizontal = false } = {}) {
  let pipeline = sharp(input)
    .rotate() // respect EXIF orientation on phone photos
    .removeAlpha()
    .toColorspace("srgb")
    .resize(INPUT_SIZE, INPUT_SIZE, { fit: "cover" })

  if (flipHorizontal) {
    pipeline = pipeline.flop()
  }

  const rawBuffer = await pipeline.raw().toBuffer()
  return tf.tensor3d(new Uint8Array(rawBuffer), [INPUT_SIZE, INPUT_SIZE, 3], "int32")
}

module.exports = { imageToRgbTensor }
