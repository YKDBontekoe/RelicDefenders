# Exercise a building order with a controller

The [Open World controller scenario](../../tests/browser.fieldpad.ts) uses the [same simulated pad](../../tests/controller.fixture.ts) as the Headquarters and mission suite. It checks the first movement of focus on the mounted map, both directions in the siege selector, canceling, undoing the second wall and switching back to keyboard to check the balance.

`npm run test:fieldpad` passed in desktop Chrome with software WebGPU. Physical controllers remain a separate check.
