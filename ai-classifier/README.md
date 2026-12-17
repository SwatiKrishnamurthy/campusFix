# CampusFix AI Classifier (TensorFlow.js)

Isolated JavaScript Deep Learning module using `@tensorflow/tfjs` and `@tensorflow-models/mobilenet` (MobileNetV2 transfer learning) for 4 campus maintenance image categories.

## Classes & CampusFix Category Mapping

| AI Class | CampusFix Category |
| :--- | :--- |
| `Electrical Damage` | `Electrical` |
| `Water Leakage` | `Plumbing` |
| `Wall Damage` | `Other` |
| `Garbage` | `Cleaning` |

*(Note: `Furniture` remains available in CampusFix for manual issue reporting.)*

## Runtime Architecture

- **Inference (`src/worker.js`, `src/classifier.js`)**: Runs in a Node.js `worker_threads` Worker off the Express main event loop, using `@tensorflow/tfjs-backend-wasm` (with `cpu` fallback). Applies a configurable confidence threshold (`AI_CONFIDENCE_THRESHOLD`, default `0.60`) and returns `isLowConfidence: true` + `suggestedCategory: null` when below threshold.
- **Training (`training/train.js`)**: Uses the TensorFlow.js `cpu` backend for full gradient/backpropagation support, performs a stratified 70% / 15% / 15% train / validation / test split, tracks validation loss for early stopping & best-checkpoint restoration, and reports Accuracy, Precision, Recall, F1-score, and the 4×4 Confusion Matrix on the held-out test set.
- **No fake models/predictions**: If `saved-model/model.json` and `saved-model/weights.bin` have not been produced by real training yet, `classifyImage()` returns `{ available: false }`.

## Training

1. Place labeled `.jpg`, `.jpeg`, `.png`, or `.webp` images inside each folder under `dataset/`:
   - `dataset/electrical_damage/` (`Electrical Damage`)
   - `dataset/water_leakage/` (`Water Leakage`)
   - `dataset/wall_damage/` (`Wall Damage`)
   - `dataset/garbage/` (`Garbage`)
2. Validate dataset quality and check for corrupt/duplicate files:
   ```bash
   npm run validate:dataset
   ```
3. Train the 4-class model:
   ```bash
   npm run train
   ```
4. Trained best-checkpoint weights (`model.json`, `weights.bin`, `metadata.json`) are saved to `saved-model/`.
