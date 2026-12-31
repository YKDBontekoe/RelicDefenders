# Report a missing motion sample directly

The [motion check](../../tests/browser.motion.ts) tried to print a percentile for an empty list on software WebGPU. The existing minimum of 13 frame pairs now applies before formatting. The sample window, duplicate limit and stride variation limit stay unchanged. A missing sample remains a failure.
