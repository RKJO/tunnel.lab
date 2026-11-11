#!/usr/bin/env bash
# SAM 3D Body for body3d.py, all in body3d/ (ignored by git): Meta's code at fixed commits, a CPU venv and the
# weights, checked against the hashes of Meta's own files. About 4 GB. Run once from anywhere:
#   tools/pose-from-video/body3d-setup.sh
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p body3d && cd body3d

fetch() { # repo commit dir
  [ -d "$3/.git" ] || git clone -q "https://github.com/$1.git" "$3"
  git -C "$3" fetch -q --depth 1 origin "$2" && git -C "$3" checkout -q "$2"
}
fetch facebookresearch/sam-3d-body b5c765a0d89d789985e186d396315e7590887b94 src
# The model builds its backbone through torch.hub; body3d.py points TORCH_HOME here, so this copy is the one used.
fetch facebookresearch/dinov3 6876159a11b4df116f30f667f8c9888617df0751 torch/hub/facebookresearch_dinov3_main

[ -x venv/bin/python ] || uv venv -q --python python3.12 venv
export VIRTUAL_ENV=$PWD/venv
uv pip install -q --index-url https://download.pytorch.org/whl/cpu --extra-index-url https://pypi.org/simple \
  --index-strategy unsafe-best-match torch==2.15.0 torchvision==0.29.2
uv pip install -q pytorch-lightning opencv-python yacs einops timm roma omegaconf braceexpand termcolor

# Meta's repo (facebook/sam-3d-body-dinov3) needs an approved account; a public copy is fetched instead and must
# hash as Meta's files do: the weights' hashes are what Meta's LFS pointers hold (git blobs 245c3498… and
# 6e67294a…), the config's is of the file whose git blob equals Meta's.
mkdir -p ckpt/assets
COPY=https://huggingface.co/jetjodh/sam-3d-body-dinov3/resolve/main
while read -r sha file; do
  [ -f "ckpt/$file" ] || curl -sSfL -o "ckpt/$file" "$COPY/$file"
  echo "$sha  ckpt/$file" | sha256sum -c --quiet || { rm -f "ckpt/$file"; echo "ckpt/$file is not Meta's file, removed" >&2; exit 1; }
done <<'EOF'
b5a2f9d305dd02626b967aa2e86021fba07065df66ce7a7e00ffb9664f150abf model.ckpt
352e271a6c42729c68554ceaea0c955e866970160c31e35506d782dc0f7377bc assets/mhr_model.pt
1012fc3f39cb5e90e3f8fbadf7bded31604bfafdce0321d17a7c1a2d3f08b88d model_config.yaml
EOF
echo "body3d ready"
