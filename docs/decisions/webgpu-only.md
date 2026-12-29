# Use WebGPU for every 3D view

**Status** · In use

## Decision

Use one WebGPU rendering path for desktop, phone and tablet. The [client entry point](../../apps/client/main.tsx) checks the secure context, adapter and device before enabling play. A browser without a usable device receives an explanation and a retry action.

## Why

The title, camp, hero preview, Scout and combat all use the same [view interface](../../apps/client/render/core/api.ts). A player can inspect a defense in the Codex and then see it fire in a mission. Sharing the [render pipeline](../../apps/client/render/core/pipeline.ts) lets both views use the same geometry, animation and shader behavior. A second backend would need separate verification of those views, including depth, visibility and projected controls.

## Consequences

The game requires HTTPS or a secure local context and a WebGPU browser. On constrained devices, reduce resolution or effects within WebGPU. If 4× multisampling fails at creation, the client retries with one sample. That retry still needs a working device.

For a change to this boundary, review the [rendering guide](../Rendering.md), exercise [graphics settings](../../tests/browser.graphics.ts) and [mobile layouts](../../tests/browser.mobile.ts), and inspect the unsupported-device screen. Identify software-adapter runs separately from measurements on physical hardware.
