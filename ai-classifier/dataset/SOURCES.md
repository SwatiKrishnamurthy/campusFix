# CampusFix AI Classifier — Dataset Sources & Attribution

This file records the verified dataset sources, export versions, creators, licenses, and filtering rules used to populate `ai-classifier/dataset/`.

---

## 1. `electrical_damage/`

- **Source Dataset:** `electrical hazard`
- **Source URL:** https://universe.roboflow.com/damagewire/electrical-hazard
- **Creator:** `damagewire` (Roboflow Universe user)
- **Export Version:** `v2` (`2024-04-24 8:29pm`, exported `July 24, 2024`, COCO format)
- **License:** **CC BY 4.0** (https://creativecommons.org/licenses/by/4.0/)
- **Modifications / Filtering Applied:**
  - Deduplicated across `valid`, `test`, and `train` splits by `.rf.` base filename prefix to remove Roboflow's 3× augmented duplicates.
  - Imported **250** unique source images covering all three approved electrical labels (`burned socket`, `damage wire`, `overloaded socket`).
  - Original source filenames and COCO bounding-box annotations are preserved in [electrical_damage_annotations.json](file:///c:/Users/swati/OneDrive/Desktop/CampusFix/campusFix-main/ai-classifier/dataset/electrical_damage_annotations.json).

---

## 2. `wall_damage/` & `water_leakage/` (partial)

- **Source Dataset:** `detr_crack_dataset`
- **Source URL:** https://universe.roboflow.com/objectdetection-qxiqx/detr_crack_dataset
- **Creator:** `objectdetection-qxiqx` (Roboflow Universe user)
- **Export Version:** `v1` (`2024-01-09 9:29am`, exported `January 9, 2024`, COCO format)
- **License:** **CC BY 4.0** (https://creativecommons.org/licenses/by/4.0/)
- **Modifications / Filtering Applied:**
  - Excluded `mold`, unannotated images, and mixed `water_seepage + wall` images; deduplicated by `.rf.` base filename prefix.
  - Imported **250** exclusive wall-damage images (`crack`, `stairstep_crack`, `peeling_paint`) into `wall_damage/`.
  - Imported **27** exclusive `water_seepage` images into `water_leakage/`.
  - Preserved filtered COCO annotations in [wall_damage_annotations.json](file:///c:/Users/swati/OneDrive/Desktop/CampusFix/campusFix-main/ai-classifier/dataset/wall_damage_annotations.json) and [water_leakage_annotations.json](file:///c:/Users/swati/OneDrive/Desktop/CampusFix/campusFix-main/ai-classifier/dataset/water_leakage_annotations.json).

---

## 3. `garbage/`

- **Source Dataset:** `Waste Classification & Detection`
- **Source URL:** https://universe.roboflow.com/khushi-rai/waste-classification-detection
- **Creator:** `khushi-rai` (Roboflow Universe user)
- **Export Version:** `v1` (`2024-12-01 8:37pm`, exported `December 1, 2024`, folder format)
- **License:** **Public Domain**
- **Modifications / Filtering Applied:**
  - Excluded `369` white-background studio/product shots, deduplicated by `.rf.` base filename prefix, and visually verified **245** genuine waste/litter images (`49` organic waste, `53` crushed cans & outdoor littered bottles/containers, `143` mixed real-world litter) while excluding fresh food, unopened grocery products, memes, and watermarked stock images.
  - Saved with short filenames (`gc_0001.jpg` – `gc_0245.jpg`); original ZIP paths are preserved in [garbage_annotations.json](file:///c:/Users/swati/OneDrive/Desktop/CampusFix/campusFix-main/ai-classifier/dataset/garbage_annotations.json).
