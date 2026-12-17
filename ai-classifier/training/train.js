const fs = require("node:fs/promises")
const path = require("node:path")
const tf = require("@tensorflow/tfjs")
const mobilenet = require("@tensorflow-models/mobilenet")

const {
  AI_CLASSES,
  DATASET_FOLDERS,
  CATEGORY_MAP,
  EMBEDDING_DIM,
  DATASET_DIR,
  SAVED_MODEL_DIR,
} = require("../src/config")
const { METADATA_FILE, createFileSystemIOHandler } = require("../src/ioHandler")
const { imageToRgbTensor } = require("../src/imagePreprocess")
const { validateDataset } = require("./validateDataset")

const EPOCHS = Number(process.env.AI_TRAIN_EPOCHS || 30)
const BATCH_SIZE = Number(process.env.AI_TRAIN_BATCH_SIZE || 16)
const LEARNING_RATE = Number(process.env.AI_TRAIN_LR || 0.0005)
const EARLY_STOPPING_PATIENCE = Number(process.env.AI_EARLY_STOP_PATIENCE || 5)
const MAX_CLASS_WEIGHT = Number(process.env.AI_MAX_CLASS_WEIGHT || 4.5)
const TRAIN_RATIO = 0.7
const VAL_RATIO = 0.15

/**
 * Computes balanced inverse-frequency class weights from training labels only,
 * capped at `maxWeight` to avoid unstable gradient spikes on small minority classes.
 */
function computeCappedClassWeights(trainLabelIndices, numClasses = AI_CLASSES.length, maxWeight = MAX_CLASS_WEIGHT) {
  const counts = Array(numClasses).fill(0)
  for (const idx of trainLabelIndices) {
    if (idx >= 0 && idx < numClasses) counts[idx] += 1
  }
  const total = counts.reduce((sum, n) => sum + n, 0)
  const weights = {}
  for (let i = 0; i < numClasses; i += 1) {
    if (counts[i] === 0) {
      weights[i] = 1
    } else {
      const balanced = total / (numClasses * counts[i])
      weights[i] = Number(Math.min(maxWeight, balanced).toFixed(4))
    }
  }
  return weights
}

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

async function readValidatedClassImages(baseDir) {
  const report = await validateDataset(baseDir)
  if (report.exactDuplicates.length > 0 || report.confirmedNearDuplicates.length > 0) {
    console.log(
      `Excluded ${report.exactDuplicates.length} exact and ${report.confirmedNearDuplicates.length} confirmed near-duplicate image(s) before splitting to prevent train/val/test leakage.`
    )
  }
  if (report.unreviewedNearDuplicates.length > 0) {
    console.log(
      `Note: ${report.unreviewedNearDuplicates.length} unreviewed dHash candidate pair(s) were retained; run \`npm run validate:dataset\` to review them.`
    )
  }
  if (report.invalidFiles.length > 0 || report.unsupportedFiles.length > 0) {
    console.log(
      `Skipped ${report.invalidFiles.length} invalid and ${report.unsupportedFiles.length} unsupported file(s).`
    )
  }
  return report.samplesByClass
}

/**
 * Performs a stratified Train / Validation / Test split (70% / 15% / 15% default)
 * across each class so all 4 classes are represented in every split.
 */
function splitTrainValTest(samplesByClass, { trainRatio = TRAIN_RATIO, valRatio = VAL_RATIO } = {}) {
  const trainSamples = []
  const valSamples = []
  const testSamples = []

  for (const { files } of samplesByClass) {
    const shuffled = shuffleInPlace([...files])
    const total = shuffled.length

    if (total === 0) continue

    if (total < 3) {
      trainSamples.push(...shuffled)
      continue
    }

    const valCount = Math.max(1, Math.round(total * valRatio))
    const testCount = Math.max(1, Math.round(total * (1 - trainRatio - valRatio)))
    const trainCount = Math.max(1, total - valCount - testCount)

    const actualTrain = shuffled.slice(0, trainCount)
    const remaining = shuffled.slice(trainCount)
    const splitPoint = Math.max(1, Math.floor(remaining.length / 2))

    trainSamples.push(...actualTrain)
    valSamples.push(...remaining.slice(0, splitPoint))
    testSamples.push(...remaining.slice(splitPoint))
  }

  return {
    trainSamples: shuffleInPlace(trainSamples),
    valSamples: shuffleInPlace(valSamples),
    testSamples: shuffleInPlace(testSamples),
  }
}

async function extractEmbeddings(mobilenetModel, samples, { augmentFlip = false } = {}) {
  const featureVectors = []
  const labelIndices = []

  for (const sample of samples) {
    const variants = augmentFlip ? [false, true] : [false]
    for (const flipHorizontal of variants) {
      const rgbTensor = await imageToRgbTensor(sample.filePath, { flipHorizontal })
      const embeddingTensor = mobilenetModel.infer(rgbTensor, true)
      const data = await embeddingTensor.data()
      featureVectors.push(Float32Array.from(data))
      labelIndices.push(sample.classIndex)
      embeddingTensor.dispose()
      rgbTensor.dispose()
    }
  }

  const numSamples = featureVectors.length
  const flatFeatures = new Float32Array(numSamples * EMBEDDING_DIM)
  for (let i = 0; i < numSamples; i += 1) {
    flatFeatures.set(featureVectors[i], i * EMBEDDING_DIM)
  }

  const xs = tf.tensor2d(flatFeatures, [numSamples, EMBEDDING_DIM])
  const labelTensor = tf.tensor1d(labelIndices, "int32")
  const ys = tf.oneHot(labelTensor, AI_CLASSES.length)
  labelTensor.dispose()

  return { xs, ys, labelIndices, count: numSamples }
}

function buildClassifierHead() {
  const model = tf.sequential()
  model.add(
    tf.layers.dense({
      inputShape: [EMBEDDING_DIM],
      units: 128,
      activation: "relu",
      kernelRegularizer: tf.regularizers.l2({ l2: 1e-4 }),
    })
  )
  model.add(tf.layers.dropout({ rate: 0.3 }))
  model.add(
    tf.layers.dense({
      units: AI_CLASSES.length,
      activation: "softmax",
    })
  )

  model.compile({
    optimizer: tf.train.adam(LEARNING_RATE),
    loss: "categoricalCrossentropy",
    metrics: ["accuracy"],
  })

  return model
}

/**
 * Computes confusion matrix, accuracy, and per-class/macro/weighted
 * precision, recall, and F1-score from integer label arrays.
 */
function computeClassificationMetrics(yTrue, yPred, classes = AI_CLASSES) {
  const numClasses = classes.length
  const confusionMatrix = Array.from({ length: numClasses }, () => Array(numClasses).fill(0))

  let correct = 0
  for (let i = 0; i < yTrue.length; i += 1) {
    const t = yTrue[i]
    const p = yPred[i]
    if (t >= 0 && t < numClasses && p >= 0 && p < numClasses) {
      confusionMatrix[t][p] += 1
      if (t === p) correct += 1
    }
  }

  const total = yTrue.length
  const accuracy = total > 0 ? Number((correct / total).toFixed(4)) : 0

  const perClass = classes.map((className, idx) => {
    const tp = confusionMatrix[idx][idx]
    let fp = 0
    let fn = 0
    for (let k = 0; k < numClasses; k += 1) {
      if (k !== idx) {
        fp += confusionMatrix[k][idx]
        fn += confusionMatrix[idx][k]
      }
    }

    const support = tp + fn
    const precision = tp + fp > 0 ? tp / (tp + fp) : 0
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0
    const f1Score = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0

    return {
      className,
      support,
      precision: Number(precision.toFixed(4)),
      recall: Number(recall.toFixed(4)),
      f1Score: Number(f1Score.toFixed(4)),
    }
  })

  const activeClasses = perClass.filter((c) => c.support > 0)
  const macroDivisor = activeClasses.length || 1
  const macroPrecision = Number((activeClasses.reduce((s, c) => s + c.precision, 0) / macroDivisor).toFixed(4))
  const macroRecall = Number((activeClasses.reduce((s, c) => s + c.recall, 0) / macroDivisor).toFixed(4))
  const macroF1 = Number((activeClasses.reduce((s, c) => s + c.f1Score, 0) / macroDivisor).toFixed(4))

  const weightedDivisor = total || 1
  const weightedPrecision = Number(
    (perClass.reduce((s, c) => s + c.precision * c.support, 0) / weightedDivisor).toFixed(4)
  )
  const weightedRecall = Number(
    (perClass.reduce((s, c) => s + c.recall * c.support, 0) / weightedDivisor).toFixed(4)
  )
  const weightedF1 = Number(
    (perClass.reduce((s, c) => s + c.f1Score * c.support, 0) / weightedDivisor).toFixed(4)
  )

  return {
    totalSamples: total,
    accuracy,
    macroAvg: { precision: macroPrecision, recall: macroRecall, f1Score: macroF1 },
    weightedAvg: { precision: weightedPrecision, recall: weightedRecall, f1Score: weightedF1 },
    perClass,
    confusionMatrix,
  }
}

function disposeWeightSnapshots(weights) {
  if (!weights) return
  for (const w of weights) w.dispose()
}

function printEvaluationReport(metrics) {
  console.log("\n=== Held-Out Test Set Evaluation ===")
  console.log(`Samples: ${metrics.totalSamples} | Accuracy: ${(metrics.accuracy * 100).toFixed(2)}%`)
  console.log(
    `Macro Avg    — Precision: ${metrics.macroAvg.precision} | Recall: ${metrics.macroAvg.recall} | F1: ${metrics.macroAvg.f1Score}`
  )
  console.log(
    `Weighted Avg — Precision: ${metrics.weightedAvg.precision} | Recall: ${metrics.weightedAvg.recall} | F1: ${metrics.weightedAvg.f1Score}`
  )
  console.log("\nPer-Class Metrics:")
  for (const row of metrics.perClass) {
    console.log(
      `  ${row.className.padEnd(18)} support=${String(row.support).padStart(3)} P=${row.precision.toFixed(
        4
      )} R=${row.recall.toFixed(4)} F1=${row.f1Score.toFixed(4)}`
    )
  }

  console.log("\nConfusion Matrix (rows = actual, cols = predicted):")
  console.log(`  Classes: ${AI_CLASSES.map((c, i) => `[${i}] ${c}`).join(", ")}`)
  metrics.confusionMatrix.forEach((row, idx) => {
    console.log(`  [${idx}] ${row.map((n) => String(n).padStart(4)).join(" ")}`)
  })
}

async function train() {
  // Use pure-JS CPU backend for full forward + backward training ops.
  await tf.setBackend("cpu")
  await tf.ready()
  console.log(`Training backend: ${tf.getBackend()}`)

  const samplesByClass = await readValidatedClassImages(DATASET_DIR)
  console.log("Dataset summary (valid & deduplicated):")
  for (const item of samplesByClass) {
    console.log(`  - ${DATASET_FOLDERS[item.className]} (${item.className}): ${item.files.length} image(s)`)
  }

  const missingClasses = samplesByClass
    .filter((c) => c.files.length === 0)
    .map((c) => `${DATASET_FOLDERS[c.className]} (${c.className})`)
  if (missingClasses.length > 0) {
    console.error(
      `\nCannot train: the following class folders have 0 images under ${DATASET_DIR}:\n  - ${missingClasses.join(
        "\n  - "
      )}\nAdd labeled JPG/PNG/WEBP images to each folder and run \`npm run train\` again.`
    )
    process.exit(1)
  }

  const { trainSamples, valSamples, testSamples } = splitTrainValTest(samplesByClass)
  console.log(
    `\nSplit counts — Train: ${trainSamples.length} | Validation: ${valSamples.length} | Test: ${testSamples.length}`
  )

  console.log("Loading MobileNetV2 (v2, alpha 1.0) feature extractor...")
  const mobilenetModel = await mobilenet.load({ version: 2, alpha: 1.0 })

  console.log("Extracting embeddings (horizontal flip augmentation applied to training split only)...")
  const trainData = await extractEmbeddings(mobilenetModel, trainSamples, { augmentFlip: true })
  const valData = valSamples.length > 0 ? await extractEmbeddings(mobilenetModel, valSamples) : null
  const testData = testSamples.length > 0 ? await extractEmbeddings(mobilenetModel, testSamples) : null

  const classWeights = computeCappedClassWeights(trainData.labelIndices, AI_CLASSES.length, MAX_CLASS_WEIGHT)
  console.log(`\nCapped training class weights (max=${MAX_CLASS_WEIGHT}, computed from training split only):`)
  AI_CLASSES.forEach((cls, idx) => {
    console.log(`  - [${idx}] ${cls.padEnd(18)} weight=${classWeights[idx]}`)
  })

  const headModel = buildClassifierHead()
  console.log(
    `\nTraining 4-class transfer-learning head (maxEpochs=${EPOCHS}, earlyStoppingPatience=${EARLY_STOPPING_PATIENCE})...`
  )

  let bestMonitorLoss = Infinity
  let bestEpoch = 0
  let bestTrainAccuracy = null
  let bestValAccuracy = null
  let bestWeights = null
  let patienceCount = 0
  let stoppedEarly = false

  const fitOptions = {
    epochs: EPOCHS,
    batchSize: BATCH_SIZE,
    shuffle: true,
    classWeight: classWeights,
    callbacks: {
      onEpochEnd: (epoch, logs) => {
        const trainAcc = logs.acc ?? logs.accuracy ?? 0
        const valAcc = logs.val_acc ?? logs.val_accuracy
        const monitorLoss = valData ? logs.val_loss : logs.loss
        const valPart =
          valAcc !== undefined ? ` | val_loss=${logs.val_loss.toFixed(4)} val_acc=${valAcc.toFixed(4)}` : ""

        let marker = ""
        if (monitorLoss < bestMonitorLoss - 1e-4) {
          bestMonitorLoss = monitorLoss
          bestEpoch = epoch + 1
          bestTrainAccuracy = Number(trainAcc.toFixed(4))
          bestValAccuracy = valAcc !== undefined ? Number(valAcc.toFixed(4)) : null
          disposeWeightSnapshots(bestWeights)
          bestWeights = headModel.getWeights().map((w) => w.clone())
          patienceCount = 0
          marker = " [best]"
        } else {
          patienceCount += 1
          if (patienceCount >= EARLY_STOPPING_PATIENCE) {
            stoppedEarly = true
            headModel.stopTraining = true
            marker = " [early-stop]"
          }
        }

        console.log(
          `Epoch ${String(epoch + 1).padStart(2, "0")}/${EPOCHS} — loss=${logs.loss.toFixed(
            4
          )} acc=${trainAcc.toFixed(4)}${valPart}${marker}`
        )
      },
    },
  }

  if (valData) {
    fitOptions.validationData = [valData.xs, valData.ys]
  }

  await headModel.fit(trainData.xs, trainData.ys, fitOptions)

  if (bestWeights) {
    headModel.setWeights(bestWeights)
    disposeWeightSnapshots(bestWeights)
    bestWeights = null
    console.log(`\nRestored best model checkpoint from epoch ${bestEpoch} (monitored loss=${bestMonitorLoss.toFixed(4)}).`)
  }

  let testMetrics = null
  if (testData) {
    const predsTensor = headModel.predict(testData.xs)
    const predIndicesTensor = predsTensor.argMax(1)
    const yPred = Array.from(await predIndicesTensor.data())
    predsTensor.dispose()
    predIndicesTensor.dispose()

    testMetrics = computeClassificationMetrics(testData.labelIndices, yPred, AI_CLASSES)
    printEvaluationReport(testMetrics)
  } else {
    console.log("\nSkipping held-out test evaluation (dataset too small to form a test split; >=3 images/class needed).")
  }

  await headModel.save(createFileSystemIOHandler(SAVED_MODEL_DIR))

  const metadata = {
    classes: AI_CLASSES,
    categoryMap: CATEGORY_MAP,
    backbone: "mobilenet_v2_1.0_224",
    embeddingDim: EMBEDDING_DIM,
    maxEpochs: EPOCHS,
    bestEpoch,
    stoppedEarly,
    batchSize: BATCH_SIZE,
    learningRate: LEARNING_RATE,
    earlyStoppingPatience: EARLY_STOPPING_PATIENCE,
    maxClassWeight: MAX_CLASS_WEIGHT,
    classWeights,
    trainSamples: trainData.count,
    valSamples: valData ? valData.count : 0,
    testSamples: testData ? testData.count : 0,
    bestTrainAccuracy,
    bestValAccuracy,
    bestMonitoredLoss: Number(bestMonitorLoss.toFixed(4)),
    testMetrics,
    trainedAt: new Date().toISOString(),
  }

  await fs.writeFile(path.join(SAVED_MODEL_DIR, METADATA_FILE), JSON.stringify(metadata, null, 2), "utf8")

  trainData.xs.dispose()
  trainData.ys.dispose()
  if (valData) {
    valData.xs.dispose()
    valData.ys.dispose()
  }
  if (testData) {
    testData.xs.dispose()
    testData.ys.dispose()
  }

  console.log(`\nSaved best 4-class checkpoint and metadata to ${SAVED_MODEL_DIR}`)
}

if (require.main === module) {
  train().catch((err) => {
    console.error("Training failed:", err)
    process.exit(1)
  })
}

module.exports = {
  splitTrainValTest,
  computeCappedClassWeights,
  computeClassificationMetrics,
  buildClassifierHead,
}
