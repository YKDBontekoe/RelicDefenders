// Load the production prediction module in the isolated Node test process.
// Stub only the DOM reads and preferences write from store initialization.
export async function loadPrediction() {
  const stubs = {
    matchMedia: () => ({ matches: false }),
    localStorage: { getItem: () => null, setItem() {} },
    document: {
      getElementById: () => null,
      documentElement: { classList: { toggle() {} }, style: { setProperty() {} } },
    },
  };
  const originals = Object.getOwnPropertyDescriptors(globalThis);
  try {
    for (const [key, value] of Object.entries(stubs))
      Object.defineProperty(globalThis, key, { value, configurable: true });
    const prediction = await import('../apps/client/play/prediction');
    const { profile, pocket, localPlayer } = await import('../apps/client/store');
    return { ...prediction, profile, pocket, localPlayer };
  } finally {
    for (const key of Object.keys(stubs)) {
      const descriptor = Object.getOwnPropertyDescriptor(originals, key);
      if (descriptor) Object.defineProperty(globalThis, key, descriptor.value);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
}
