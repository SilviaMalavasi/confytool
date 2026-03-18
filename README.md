# confytool — scan unused ComfyUI models

`scan_unused_models.js` is a small Node.js script that helps you find **model files in your ComfyUI `models/` folder that are not referenced by your workflows**.

It scans:
- a **workflows directory** (recursively), reading files as text
- a **models directory** (recursively), listing every file

Then it checks whether each model file’s:
- filename (e.g. `myModel.safetensors`)
- basename (e.g. `myModel`)
- relative path under `models/` (e.g. `checkpoints/myModel.safetensors`)

…appears anywhere inside the workflow files. Anything not found is reported as “unused”.

## Requirements
- Node.js installed
- A local ComfyUI folder with:
  - workflows on disk (usually JSON)
  - models stored under `ComfyUI/models`

## Setup

### Option A (recommended): keep the script in a `tools/` folder inside ComfyUI
1. Create a `tools` folder in your ComfyUI directory:
   ```sh
   mkdir -p ComfyUI/tools
   ```

2. Copy `scan_unused_models.js` (from this repo) into:
   ```
   ComfyUI/tools/scan_unused_models.js
   ```

### Option B: run it from anywhere
You can also keep the script wherever you want, as long as you pass correct paths to `--workflows` and `--models`.

## Usage

Run from your ComfyUI directory (example paths):

```sh
node tools/scan_unused_models.js \
  --workflows=ComfyUI/user/default/workflows \
  --models=ComfyUI/models \
  --out=tools/scan_report_default_workflows.json
```

### CLI arguments
- `--workflows=<workflowsDir>`
  - Path to the folder containing workflows (scanned recursively)
  - Default: `user`

- `--models=<modelsDir>`
  - Path to the ComfyUI `models/` folder (scanned recursively)
  - Default: `models`

- `--out=<outPath>`
  - Output path for the JSON report
  - Default: `scan_unused_models_report.json`

## Outputs

The script writes **two** files:

### 1) JSON report (at `--out`)
The JSON report contains:

- `generatedAt`: ISO timestamp
- `workflowsDir`, `modelsDir`: scanned folders (relative to where you ran the script)
- `workflows`: map of `workflowFile -> [referenced model rel paths]`
- `uniqueModels`: unique model rel paths referenced at least once
- `allModels`: list of all model files found on disk, including `usedBy` (which workflows referenced them)
- `unusedModels`: list of model files found on disk but not referenced

### 2) Text summary (always written next to the JSON)
A human-readable summary file is also generated:

- `scan_unused_models_report.txt`

It includes totals plus:
- per-workflow referenced models
- a list of unique referenced models
- all models with “used by …” or “unused”
- unused models list

## Important notes / limitations
- This is a **string search** approach: it does not parse ComfyUI workflow structure.
- A model may appear “unused” if:
  - the workflow folder you scanned doesn’t include all your workflows
  - the model is referenced dynamically or via a name that doesn’t match the filename/basename/path
- Always double-check before deleting or moving files.

## Example workflow folders
Depending on your setup, workflows may be under paths like:
- `ComfyUI/user/default/workflows`
- `ComfyUI/user/<your-user>/workflows`

If you keep workflows in multiple places, run the script multiple times (or point `--workflows` at a folder that contains them all).