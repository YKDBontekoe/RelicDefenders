# Keep the selected hero after a siege

The [field handoff](../../packages/sim/frontier/sieges.ts) created a new party member with the first hero's private costs before switching to the old slot index. An Engineer could leave battle with a Vanguard's placement values and the wrong weapon. After a reconnect an edited deck could even change the selected class.

Restore the selected hero and each matching weapon slot by hero ID. Use the first available hero if the old one is gone, and refresh private costs, reloads and movement from the current deck. Keep the frozen build until the siege ends. The [keep tests](../../tests/sim.frontier-garrison.test.ts) exercise a paid wave and a return after defeat with reordered and removed heroes.
