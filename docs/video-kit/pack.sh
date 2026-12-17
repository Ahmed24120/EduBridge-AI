#!/usr/bin/env bash
# Builds docs/video-kit/EduBridge-video-kit.zip (everything the video tool needs, nothing else).
set -euo pipefail
cd "$(dirname "$0")"
node build-kit.mjs
rm -f EduBridge-video-kit.zip
zip -rq EduBridge-video-kit.zip README.md PROMPT-EN.md PROMPT-AR.md STORYBOARD.md HOW-IT-WORKS.md shots.json images subtitles assets
echo "Built $(pwd)/EduBridge-video-kit.zip ($(du -h EduBridge-video-kit.zip | cut -f1), $(ls images | wc -l | tr -d ' ') pictures)"
