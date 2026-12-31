# Inspecting the Marketplace across screen sizes

The [community fixture](../../tests/progress.community.test.ts) checks panel dimensions in the browser and saves full-size screenshots for inspection. Storing 5120 × 1440 images as compressed PNGs sometimes took longer than the browser action limit. The regular shots now use JPEG at quality 95, like the phone checks. This trades exact pixel reproduction for smaller diagnostic files. Failure captures still use PNG. No timing limits, layout checks or viewport sizes changed.

The local two-browser check reached the 1280, 1920, 2560 and 5120 pixel captures with the same stock. Use `npm run test:integration -- --database` to repeat the checks with disposable local data.
