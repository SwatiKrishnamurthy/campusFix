const crypto = require("node:crypto")
const fs = require("node:fs/promises")
const path = require("node:path")
const sharp = require("sharp")

const {
  AI_CLASSES,
  DATASET_FOLDERS,
  SUPPORTED_IMAGE_EXTENSIONS,
  DHASH_MAX_DISTANCE,
  DATASET_DIR,
} = require("../src/config")

const IGNORED_FILES = new Set([".gitkeep", ".ds_store", "thumbs.db"])
const DEFAULT_REVIEW_PATH = path.join(__dirname, "duplicateReview.json")

function makePairKey(relA, relB) {
  return [relA, relB].sort().join("||")
}

async function loadDuplicateReview(reviewPath = DEFAULT_REVIEW_PATH) {
  const confirmedDuplicates = new Set()
  const confirmedNonDuplicates = new Set()

  if (!reviewPath) {
    return { confirmedDuplicates, confirmedNonDuplicates }
  }

  try {
    const raw = await fs.readFile(reviewPath, "utf8")
    const parsed = JSON.parse(raw)
    for (const pair of parsed.confirmedDuplicates || []) {
      if (Array.isArray(pair) && pair.length === 2) {
        confirmedDuplicates.add(makePairKey(pair[0], pair[1]))
      }
    }
    for (const pair of parsed.confirmedNonDuplicates || []) {
      if (Array.isArray(pair) && pair.length === 2) {
        confirmedNonDuplicates.add(makePairKey(pair[0], pair[1]))
      }
    }
  } catch {
    // Missing or unreadable review file: treat all dHash hits as unreviewed.
  }

  return { confirmedDuplicates, confirmedNonDuplicates }
}

/**
 * Computes a 64-bit perceptual difference hash (dHash) from a 9x8 grayscale
 * image buffer using sharp.
 */
async function computeDHash(filePath) {
  const { data } = await sharp(filePath)
    .rotate()
    .grayscale()
    .resize(9, 8, { fit: "fill" })
    .raw()
    .toBuffer({ resolveWithObject: true })

  let hash = 0n
  let bit = 0n
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const left = data[row * 9 + col]
      const right = data[row * 9 + col + 1]
      if (left > right) {
        hash |= 1n << bit
      }
      bit += 1n
    }
  }
  return hash
}

function hammingDistance(hashA, hashB) {
  let xor = hashA ^ hashB
  let distance = 0
  while (xor > 0n) {
    distance += Number(xor & 1n)
    xor >>= 1n
  }
  return distance
}

/**
 * Validates dataset folders, image readability (via sharp), exact SHA-256
 * duplicates, and perceptual dHash near-duplicates using the human-verified
 * duplicateReview.json decisions:
 * - Confirmed duplicates: retain one image and exclude the other before splitting.
 * - Confirmed non-duplicates: retain both images.
 * - Unreviewed dHash candidates: report for manual inspection without excluding.
 */
async function validateDataset(
  datasetDir = DATASET_DIR,
  { dHashThreshold = DHASH_MAX_DISTANCE, reviewPath = DEFAULT_REVIEW_PATH } = {}
) {
  const { confirmedDuplicates, confirmedNonDuplicates } = await loadDuplicateReview(reviewPath)

  const missingFolders = []
  const unsupportedFiles = []
  const invalidFiles = []
  const exactDuplicates = []
  const confirmedNearDuplicates = []
  const confirmedNonDuplicatePairs = []
  const unreviewedNearDuplicates = []

  const seenSha256 = new Map()
  const keptHashes = []
  const samplesByClass = []

  for (let classIndex = 0; classIndex < AI_CLASSES.length; classIndex += 1) {
    const className = AI_CLASSES[classIndex]
    const folderName = DATASET_FOLDERS[className]
    const classDir = path.join(datasetDir, folderName)

    let entries = []
    try {
      entries = await fs.readdir(classDir, { withFileTypes: true })
    } catch {
      missingFolders.push(folderName)
      samplesByClass.push({ className, folderName, rawCount: 0, files: [] })
      continue
    }

    const fileEntries = entries
      .filter((e) => e.isFile() && !IGNORED_FILES.has(e.name.toLowerCase()))
      .sort((a, b) => a.name.localeCompare(b.name))
    const validUniqueFiles = []

    for (const entry of fileEntries) {
      const filePath = path.join(classDir, entry.name)
      const relPath = `${folderName}/${entry.name}`
      const ext = path.extname(entry.name).toLowerCase()

      if (!SUPPORTED_IMAGE_EXTENSIONS.has(ext)) {
        unsupportedFiles.push({ folderName, file: entry.name, reason: `Unsupported extension: ${ext || "(none)"}` })
        continue
      }

      let rawBytes
      try {
        rawBytes = await fs.readFile(filePath)
        if (rawBytes.length === 0) {
          invalidFiles.push({ folderName, file: entry.name, reason: "Empty (0-byte) file." })
          continue
        }
        await sharp(rawBytes).metadata()
        await sharp(rawBytes).raw().toBuffer()
      } catch (err) {
        invalidFiles.push({
          folderName,
          file: entry.name,
          reason: err?.message || "Corrupt or unreadable image.",
        })
        continue
      }

      const sha256 = crypto.createHash("sha256").update(rawBytes).digest("hex")
      if (seenSha256.has(sha256)) {
        const original = seenSha256.get(sha256)
        exactDuplicates.push({
          duplicate: relPath,
          original: `${original.folderName}/${original.file}`,
          crossClass: original.folderName !== folderName,
        })
        continue
      }

      const dhash = await computeDHash(rawBytes)
      let excludeAsConfirmedDuplicate = false

      for (const existing of keptHashes) {
        const dist = hammingDistance(dhash, existing.dhash)
        if (dist > dHashThreshold) continue

        const existingRel = `${existing.folderName}/${existing.file}`
        const pairKey = makePairKey(relPath, existingRel)
        const crossClass = existing.folderName !== folderName

        if (confirmedDuplicates.has(pairKey)) {
          confirmedNearDuplicates.push({
            excluded: relPath,
            retained: existingRel,
            distance: dist,
            crossClass,
          })
          excludeAsConfirmedDuplicate = true
          break
        }

        if (confirmedNonDuplicates.has(pairKey)) {
          confirmedNonDuplicatePairs.push({
            imageA: existingRel,
            imageB: relPath,
            distance: dist,
            crossClass,
          })
          continue
        }

        unreviewedNearDuplicates.push({
          imageA: existingRel,
          imageB: relPath,
          distance: dist,
          crossClass,
        })
      }

      if (excludeAsConfirmedDuplicate) {
        continue
      }

      seenSha256.set(sha256, { folderName, file: entry.name })
      keptHashes.push({ folderName, file: entry.name, dhash })
      validUniqueFiles.push({ filePath, classIndex, className, folderName })
    }

    samplesByClass.push({
      className,
      folderName,
      rawCount: fileEntries.length,
      files: validUniqueFiles,
    })
  }

  const counts = samplesByClass.map((c) => c.files.length)
  const totalRetained = counts.reduce((sum, n) => sum + n, 0)
  const minCount = counts.length > 0 ? Math.min(...counts) : 0
  const maxCount = counts.length > 0 ? Math.max(...counts) : 0
  const imbalanceRatio = minCount > 0 ? Number((maxCount / minCount).toFixed(2)) : maxCount > 0 ? Infinity : 0

  return {
    datasetDir,
    missingFolders,
    samplesByClass,
    totalValidUnique: totalRetained,
    unsupportedFiles,
    invalidFiles,
    exactDuplicates,
    confirmedNearDuplicates,
    confirmedNonDuplicatePairs,
    unreviewedNearDuplicates,
    imbalance: {
      minCount,
      maxCount,
      imbalanceRatio,
      isSeverelyImbalanced: minCount === 0 ? maxCount > 0 : imbalanceRatio > 2.0,
      belowRecommendedTarget: samplesByClass.filter((c) => c.files.length < 200).map((c) => c.folderName),
    },
  }
}

function printValidationReport(report) {
  console.log("=== CampusFix Dataset Validation Report ===")
  console.log(`Dataset directory: ${report.datasetDir}`)

  if (report.missingFolders.length > 0) {
    console.log(`Missing folders: ${report.missingFolders.join(", ")}`)
  }

  console.log("\nClass counts (retained for training):")
  for (const item of report.samplesByClass) {
    const excluded = item.rawCount - item.files.length
    console.log(
      `  - ${item.folderName.padEnd(20)} (${item.className}): ${item.files.length} retained / ${item.rawCount} total (excluded: ${excluded})`
    )
  }

  console.log(`\nTotal retained images:             ${report.totalValidUnique}`)
  console.log(`Unsupported files:                 ${report.unsupportedFiles.length}`)
  console.log(`Invalid/corrupt files:             ${report.invalidFiles.length}`)
  console.log(`Exact SHA-256 duplicates excluded: ${report.exactDuplicates.length}`)
  console.log(`Confirmed duplicates excluded:     ${report.confirmedNearDuplicates.length}`)
  console.log(`Confirmed non-duplicates retained: ${report.confirmedNonDuplicatePairs.length}`)
  console.log(`Unreviewed dHash candidates:       ${report.unreviewedNearDuplicates.length}`)

  if (report.unsupportedFiles.length > 0) {
    console.log("\nUnsupported files:")
    for (const f of report.unsupportedFiles) console.log(`  - ${f.folderName}/${f.file}: ${f.reason}`)
  }
  if (report.invalidFiles.length > 0) {
    console.log("\nInvalid/corrupt files:")
    for (const f of report.invalidFiles) console.log(`  - ${f.folderName}/${f.file}: ${f.reason}`)
  }
  if (report.exactDuplicates.length > 0) {
    console.log("\nExact SHA-256 duplicates (excluded):")
    for (const d of report.exactDuplicates) {
      console.log(`  - ${d.duplicate} == ${d.original}${d.crossClass ? " [CROSS-CLASS]" : ""}`)
    }
  }
  if (report.confirmedNearDuplicates.length > 0) {
    console.log("\nConfirmed duplicates (excluded):")
    for (const d of report.confirmedNearDuplicates) {
      console.log(`  - excluded ${d.excluded} (kept ${d.retained}, dist=${d.distance})${d.crossClass ? " [CROSS-CLASS]" : ""}`)
    }
  }
  if (report.confirmedNonDuplicatePairs.length > 0) {
    console.log("\nConfirmed non-duplicates (both retained):")
    for (const d of report.confirmedNonDuplicatePairs) {
      console.log(`  - ${d.imageA} != ${d.imageB} (dist=${d.distance})${d.crossClass ? " [CROSS-CLASS]" : ""}`)
    }
  }
  if (report.unreviewedNearDuplicates.length > 0) {
    console.log("\nUnreviewed dHash candidates (retained — manual review recommended):")
    for (const d of report.unreviewedNearDuplicates) {
      console.log(`  - ${d.imageA} ~= ${d.imageB} (dist=${d.distance})${d.crossClass ? " [CROSS-CLASS]" : ""}`)
    }
  }

  console.log("\nClass balance summary:")
  console.log(
    `  min=${report.imbalance.minCount}, max=${report.imbalance.maxCount}, ratio=${report.imbalance.imbalanceRatio}, severelyImbalanced=${report.imbalance.isSeverelyImbalanced}`
  )
  if (report.imbalance.belowRecommendedTarget.length > 0) {
    console.log(`  Below 200-image target: ${report.imbalance.belowRecommendedTarget.join(", ")}`)
  }
}

if (require.main === module) {
  validateDataset()
    .then((report) => {
      printValidationReport(report)
    })
    .catch((err) => {
      console.error("Dataset validation failed:", err)
      process.exit(1)
    })
}

module.exports = {
  makePairKey,
  loadDuplicateReview,
  computeDHash,
  hammingDistance,
  validateDataset,
  printValidationReport,
}
