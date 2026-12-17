const path = require("node:path")

const AI_CLASSES = [
  "Electrical Damage",
  "Water Leakage",
  "Wall Damage",
  "Garbage",
]

const DATASET_FOLDERS = {
  "Electrical Damage": "electrical_damage",
  "Water Leakage": "water_leakage",
  "Wall Damage": "wall_damage",
  Garbage: "garbage",
}

const CATEGORY_MAP = {
  "Electrical Damage": "Electrical",
  "Water Leakage": "Plumbing",
  "Wall Damage": "Other",
  Garbage: "Cleaning",
}

const INPUT_SIZE = 224
const EMBEDDING_DIM = 1280
const SUPPORTED_IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"])
const DHASH_MAX_DISTANCE = 4

const parsedThreshold = Number(process.env.AI_CONFIDENCE_THRESHOLD)
const CONFIDENCE_THRESHOLD =
  Number.isFinite(parsedThreshold) && parsedThreshold >= 0 && parsedThreshold <= 1 ? parsedThreshold : 0.6

const ROOT_DIR = path.resolve(__dirname, "..")
const DATASET_DIR = path.join(ROOT_DIR, "dataset")
const SAVED_MODEL_DIR = path.join(ROOT_DIR, "saved-model")

const DEFAULT_INFERENCE_TIMEOUT_MS = 45000

module.exports = {
  AI_CLASSES,
  DATASET_FOLDERS,
  CATEGORY_MAP,
  INPUT_SIZE,
  EMBEDDING_DIM,
  SUPPORTED_IMAGE_EXTENSIONS,
  DHASH_MAX_DISTANCE,
  CONFIDENCE_THRESHOLD,
  ROOT_DIR,
  DATASET_DIR,
  SAVED_MODEL_DIR,
  DEFAULT_INFERENCE_TIMEOUT_MS,
}
