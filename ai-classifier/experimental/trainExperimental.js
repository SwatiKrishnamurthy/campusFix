require("node:dns").setDefaultResultOrder("ipv4first")
const fs = require("node:fs/promises")
const path = require("node:path")
const tf = require("@tensorflow/tfjs")
require("@tensorflow/tfjs-backend-wasm")
const mobilenet = require("@tensorflow-models/mobilenet")

const { AI_CLASSES, CATEGORY_MAP, EMBEDDING_DIM, DATASET_DIR, SAVED_MODEL_DIR } = require("../src/config")
const { imageToRgbTensor } = require("../src/imagePreprocess")
const { createFileSystemIOHandler, METADATA_FILE } = require("../src/ioHandler")
const { validateDataset } = require("../training/validateDataset")
const { createAugmentedTrainTensors } = require("./augment")

const EXP_DIR = __dirname
const EXP_SAVED_MODEL_DIR = path.join(EXP_DIR, "saved-model")
const EXP_REPORT_PATH = path.join(EXP_DIR, "evaluation-report.json")

const EPOCHS = 30
const BATCH_SIZE = 16
const LEARNING_RATE = 0.0004
const EARLY_STOPPING_PATIENCE = 5
const MAX_CLASS_WEIGHT = 4.5
const TRAIN_RATIO = 0.7
const VAL_RATIO = 0.15

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

function splitTrainValTest(samplesByClass) {
  const trainSamples = []
  const valSamples = []
  const testSamples = []

  for (const { files } of samplesByClass) {
    const shuffled = shuffleInPlace([...files])
    const total = shuffled.length
    if (total === 0) continue

    const valCount = Math.max(1, Math.round(total * VAL_RATIO))
    const testCount = Math.max(1, Math.round(total * (1 - TRAIN_RATIO - VAL_RATIO)))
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

function computeCappedClassWeights(trainLabelIndices) {
  const numClasses = AI_CLASSES.length
  const counts = Array(numClasses).fill(0)
  for (const idx of trainLabelIndices) counts[idx] += 1
  const total = counts.reduce((s, n) => s + n, 0)
  const weights = {}
  for (let i = 0; i < numClasses; i += 1) {
    weights[i] = counts[i] === 0 ? 1 : Number(Math.min(MAX_CLASS_WEIGHT, total / (numClasses * counts[i])).toFixed(4))
  }
  return weights
}

async function extractDatasetEmbeddings(mobilenetModel, samples, { isTrain = false } = {}) {
  const featureVectors = []
  const labelIndices = []

  for (const sample of samples) {
    if (isTrain) {
      // Oversample minority Water Leakage class gently via realistic augmentations
      const numAugmented = sample.className === "Water Leakage" ? 4 : 2
      const tensors = await createAugmentedTrainTensors(sample.filePath, { numAugmented })
      for (const rgbTensor of tensors) {
        const emb = mobilenetModel.infer(rgbTensor, true)
        featureVectors.push(Float32Array.from(await emb.data()))
        labelIndices.push(sample.classIndex)
        emb.dispose()
        rgbTensor.dispose()
      }
    } else {
      const rgbTensor = await imageToRgbTensor(sample.filePath)
      const emb = mobilenetModel.infer(rgbTensor, true)
      featureVectors.push(Float32Array.from(await emb.data()))
      labelIndices.push(sample.classIndex)
      emb.dispose()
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

function buildHead() {
  const model = tf.sequential()
  model.add(
    tf.layers.dense({
      inputShape: [EMBEDDING_DIM],
      units: 128,
      activation: "relu",
      kernelRegularizer: tf.regularizers.l2({ l2: 1e-4 }),
    })
  )
  model.add(tf.layers.dropout({ rate: 0.35 }))
  model.add(tf.layers.dense({ units: AI_CLASSES.length, activation: "softmax" }))
  model.compile({
    optimizer: tf.train.adam(LEARNING_RATE),
    loss: "categoricalCrossentropy",
    metrics: ["accuracy"],
  })
  return model
}

function computeMetrics(yTrue, yPred, testSamples) {
  const numClasses = AI_CLASSES.length
  const cm = Array.from({ length: numClasses }, () => Array(numClasses).fill(0))
  const errors = []

  for (let i = 0; i < yTrue.length; i += 1) {
    cm[yTrue[i]][yPred[i]] += 1
    if (yTrue[i] !== yPred[i]) {
      errors.push({
        file: path.basename(testSamples[i].filePath),
        trueClass: AI_CLASSES[yTrue[i]],
        predictedClass: AI_CLASSES[yPred[i]],
      })
    }
  }

  const total = yTrue.length
  const correct = yTrue.reduce((acc, t, i) => acc + (t === yPred[i] ? 1 : 0), 0)
  const perClass = []

  for (let c = 0; c < numClasses; c += 1) {
    const tp = cm[c][c]
    let fp = 0
    let fn = 0
    for (let i = 0; i < numClasses; i += 1) {
      if (i !== c) {
        fp += cm[i][c]
        fn += cm[c][i]
      }
    }
    const support = tp + fn
    const precision = tp + fp === 0 ? 0 : tp / (tp + fp)
    const recall = support === 0 ? 0 : tp / support
    const f1Score = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall)
    perClass.push({
      className: AI_CLASSES[c],
      support,
      precision: Number(precision.toFixed(4)),
      recall: Number(recall.toFixed(4)),
      f1Score: Number(f1Score.toFixed(4)),
    })
  }

  const macroAvg = {
    precision: Number((perClass.reduce((s, r) => s + r.precision, 0) / numClasses).toFixed(4)),
    recall: Number((perClass.reduce((s, r) => s + r.recall, 0) / numClasses).toFixed(4)),
    f1Score: Number((perClass.reduce((s, r) => s + r.f1Score, 0) / numClasses).toFixed(4)),
  }
  const weightedAvg = {
    precision: Number((perClass.reduce((s, r) => s + r.precision * r.support, 0) / total).toFixed(4)),
    recall: Number((perClass.reduce((s, r) => s + r.recall * r.support, 0) / total).toFixed(4)),
    f1Score: Number((perClass.reduce((s, r) => s + r.f1Score * r.support, 0) / total).toFixed(4)),
  }

  return {
    totalSamples: total,
    accuracy: Number((correct / total).toFixed(4)),
    macroAvg,
    weightedAvg,
    perClass,
    confusionMatrix: cm,
    misclassifications: errors,
  }
}

async function run() {
  try {
    await tf.setBackend("wasm")
  } catch {
    await tf.setBackend("cpu")
  }
  await tf.ready()

  const report = await validateDataset(DATASET_DIR)
  const { trainSamples, valSamples, testSamples } = splitTrainValTest(report.samplesByClass)

  console.log(`Split (raw): train=${trainSamples.length}, val=${valSamples.length}, test=${testSamples.length}`)
  const mobilenetModel = await mobilenet.load({ version: 2, alpha: 1.0 })

  console.log("Extracting augmented training embeddings and unaugmented val/test embeddings...")
  const trainSet = await extractDatasetEmbeddings(mobilenetModel, trainSamples, { isTrain: true })
  const valSet = await extractDatasetEmbeddings(mobilenetModel, valSamples, { isTrain: false })
  const testSet = await extractDatasetEmbeddings(mobilenetModel, testSamples, { isTrain: false })

  const classWeights = computeCappedClassWeights(trainSet.labelIndices)
  console.log(`Train tensors (after augmentation): ${trainSet.count}, Class weights:`, classWeights)

  const head = buildHead()
  const history = []
  let bestValLoss = Infinity
  let bestEpoch = 0
  let bestWeights = null
  let epochsWithoutImprove = 0
  let stoppedEarly = false

  for (let epoch = 1; epoch <= EPOCHS; epoch += 1) {
    const res = await head.fit(trainSet.xs, trainSet.ys, {
      epochs: 1,
      batchSize: BATCH_SIZE,
      validationData: [valSet.xs, valSet.ys],
      classWeight: classWeights,
      shuffle: true,
      verbose: 0,
    })

    const trainLoss = Number(res.history.loss[0].toFixed(4))
    const trainAcc = Number(res.history.acc[0].toFixed(4))
    const valLoss = Number(res.history.val_loss[0].toFixed(4))
    const valAcc = Number(res.history.val_acc[0].toFixed(4))
    history.push({ epoch, trainLoss, trainAcc, valLoss, valAcc })

    if (valLoss < bestValLoss - 1e-4) {
      bestValLoss = valLoss
      bestEpoch = epoch
      epochsWithoutImprove = 0
      if (bestWeights) bestWeights.forEach((w) => w.dispose())
      bestWeights = head.getWeights().map((w) => w.clone())
    } else {
      epochsWithoutImprove += 1
      if (epochsWithoutImprove >= EARLY_STOPPING_PATIENCE) {
        stoppedEarly = true
        break
      }
    }
  }

  if (bestWeights) {
    head.setWeights(bestWeights)
    bestWeights.forEach((w) => w.dispose())
  }

  const predTensor = head.predict(testSet.xs)
  const predArgmax = predTensor.argMax(-1)
  const yPred = Array.from(await predArgmax.data())
  predTensor.dispose()
  predArgmax.dispose()

  const testMetrics = computeMetrics(testSet.labelIndices, yPred, testSamples)

  await fs.mkdir(EXP_SAVED_MODEL_DIR, { recursive: true })
  await head.save(createFileSystemIOHandler(EXP_SAVED_MODEL_DIR))

  const baselineMeta = JSON.parse(await fs.readFile(path.join(SAVED_MODEL_DIR, METADATA_FILE), "utf8"))

  const evaluationReport = {
    experiment: "Training-Only Advanced Augmentation (Flip, ±12° Rotation, Zoom/Crop, Brightness, Contrast) + Minority Oversampling",
    productionModelUntouched: true,
    datasetNote: "Water Leakage has only 27 total images (4 validation, 4 test), limiting statistical confidence on that class.",
    splitCounts: {
      rawTrain: trainSamples.length,
      augmentedTrain: trainSet.count,
      val: valSet.count,
      test: testSet.count,
    },
    classWeights,
    trainingSummary: {
      maxEpochs: EPOCHS,
      epochsCompleted: history.length,
      bestEpoch,
      stoppedEarly,
      bestValLoss,
      bestValAccuracy: history[bestEpoch - 1]?.valAcc ?? null,
    },
    history,
    testMetrics,
    baselineComparison: {
      baselineAccuracy: baselineMeta.testMetrics.accuracy,
      baselineMacroF1: baselineMeta.testMetrics.macroAvg.f1Score,
      baselineWeightedF1: baselineMeta.testMetrics.weightedAvg.f1Score,
      experimentalAccuracy: testMetrics.accuracy,
      experimentalMacroF1: testMetrics.macroAvg.f1Score,
      experimentalWeightedF1: testMetrics.weightedAvg.f1Score,
      accuracyDelta: Number((testMetrics.accuracy - baselineMeta.testMetrics.accuracy).toFixed(4)),
    },
    generatedAt: new Date().toISOString(),
  }

  await fs.writeFile(EXP_REPORT_PATH, JSON.stringify(evaluationReport, null, 2), "utf8")
  console.log("Experimental evaluation saved to:", EXP_REPORT_PATH)
  console.log("Experimental Test Accuracy:", testMetrics.accuracy, "| Baseline:", baselineMeta.testMetrics.accuracy)

  trainSet.xs.dispose()
  trainSet.ys.dispose()
  valSet.xs.dispose()
  valSet.ys.dispose()
  testSet.xs.dispose()
  testSet.ys.dispose()
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
