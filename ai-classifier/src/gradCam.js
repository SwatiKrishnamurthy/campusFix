const sharp = require("sharp")
const tf = require("@tensorflow/tfjs")
const { INPUT_SIZE } = require("./config")

const MOBILENET_V2_CONV_NODE = "module_apply_default/MobilenetV2/Conv_1/Relu6"

/**
 * Maps a normalized intensity [0, 1] to an RGB jet-style colormap.
 */
function intensityToRgb(t) {
  const v = Math.max(0, Math.min(1, t))
  const r = Math.round(255 * Math.max(0, Math.min(1, 1.5 - Math.abs(4 * v - 3))))
  const g = Math.round(255 * Math.max(0, Math.min(1, 1.5 - Math.abs(4 * v - 2))))
  const b = Math.round(255 * Math.max(0, Math.min(1, 1.5 - Math.abs(4 * v - 1))))
  return [r, g, b]
}

/**
 * Generates a genuine gradient-based Grad-CAM explanation for a [224, 224, 3]
 * RGB tensor using actual gradients of the target class score with respect to
 * MobileNetV2's final spatial convolutional feature map (`Conv_1/Relu6`).
 */
async function generateGradCam({ rgbTensor, imageBuffer, mobilenetModel, headModel, targetClassIndex, targetClassName }) {
  if (!mobilenetModel?.model || typeof mobilenetModel.model.execute !== "function") {
    return {
      available: false,
      reason: "MobileNetV2 GraphModel intermediate layer execution is unavailable.",
    }
  }

  let preprocessed = null
  let convFeatures = null
  let camResized = null
  let grads = null

  try {
    preprocessed = tf.tidy(() =>
      tf.cast(rgbTensor, "float32").div(127.5).sub(1).expandDims(0)
    )

    convFeatures = mobilenetModel.model.execute(preprocessed, MOBILENET_V2_CONV_NODE)
    if (!convFeatures || convFeatures.shape.length !== 4) {
      return {
        available: false,
        reason: "Could not extract 4D convolutional feature map for Grad-CAM.",
      }
    }

    const gradFn = tf.grad((convTensor) => {
      const pooled = tf.mean(convTensor, [1, 2])
      const probs = headModel.apply(pooled, { training: false })
      return tf.squeeze(tf.slice(probs, [0, targetClassIndex], [1, 1]))
    })

    grads = gradFn(convFeatures)

    camResized = tf.tidy(() => {
      const weights = tf.mean(grads, [1, 2]).expandDims(1).expandDims(1)
      const weighted = tf.sum(tf.mul(convFeatures, weights), -1)
      const reluCam = tf.relu(weighted)
      const minVal = tf.min(reluCam)
      const maxVal = tf.max(reluCam)
      const range = tf.sub(maxVal, minVal)
      const normalized = tf.divNoNan(tf.sub(reluCam, minVal), tf.maximum(range, 1e-8))
      return tf.image.resizeBilinear(normalized.expandDims(-1), [INPUT_SIZE, INPUT_SIZE]).squeeze()
    })

    const heatmapValues = await camResized.data()
    const totalPixels = INPUT_SIZE * INPUT_SIZE

    const baseRgb = await sharp(imageBuffer)
      .rotate()
      .removeAlpha()
      .toColorspace("srgb")
      .resize(INPUT_SIZE, INPUT_SIZE, { fit: "cover" })
      .raw()
      .toBuffer()

    const heatmapRgba = Buffer.alloc(totalPixels * 4)
    const overlayRgb = Buffer.alloc(totalPixels * 3)

    for (let i = 0; i < totalPixels; i += 1) {
      const t = heatmapValues[i]
      const [hr, hg, hb] = intensityToRgb(t)
      const alpha = Math.round(40 + 185 * t)

      const rgbaIdx = i * 4
      heatmapRgba[rgbaIdx] = hr
      heatmapRgba[rgbaIdx + 1] = hg
      heatmapRgba[rgbaIdx + 2] = hb
      heatmapRgba[rgbaIdx + 3] = alpha

      const rgbIdx = i * 3
      const blend = 0.15 + 0.55 * t
      overlayRgb[rgbIdx] = Math.round(baseRgb[rgbIdx] * (1 - blend) + hr * blend)
      overlayRgb[rgbIdx + 1] = Math.round(baseRgb[rgbIdx + 1] * (1 - blend) + hg * blend)
      overlayRgb[rgbIdx + 2] = Math.round(baseRgb[rgbIdx + 2] * (1 - blend) + hb * blend)
    }

    const [heatmapPng, overlayPng] = await Promise.all([
      sharp(heatmapRgba, { raw: { width: INPUT_SIZE, height: INPUT_SIZE, channels: 4 } })
        .png()
        .toBuffer(),
      sharp(overlayRgb, { raw: { width: INPUT_SIZE, height: INPUT_SIZE, channels: 3 } })
        .png()
        .toBuffer(),
    ])

    return {
      available: true,
      method: "Grad-CAM (MobileNetV2 Conv_1/Relu6 gradients)",
      targetLayer: MOBILENET_V2_CONV_NODE,
      featureMapShape: convFeatures.shape.slice(1),
      targetClass: targetClassName,
      heatmapDataUrl: `data:image/png;base64,${heatmapPng.toString("base64")}`,
      overlayDataUrl: `data:image/png;base64,${overlayPng.toString("base64")}`,
    }
  } catch (err) {
    return {
      available: false,
      reason: `Grad-CAM generation failed: ${err?.message || "Unknown gradient error."}`,
    }
  } finally {
    if (preprocessed) preprocessed.dispose()
    if (convFeatures) convFeatures.dispose()
    if (grads) grads.dispose()
    if (camResized) camResized.dispose()
  }
}

module.exports = {
  MOBILENET_V2_CONV_NODE,
  generateGradCam,
}
