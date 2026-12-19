// A renderer may temporarily lose its capture surface. Retry the exact same
// evidence once it settles; never retry application assertions or hide a failure.
export async function captureStatusScreenshot(
  capture: () => Promise<unknown>,
  delay = (milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds)),
): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await capture();
      return;
    } catch (error) {
      if (attempt >= 3 || !(error instanceof Error) ||
        !/\bPage\.captureScreenshot\b[^\n]*Unable to capture screenshot/i.test(error.message)) throw error;
      await delay(attempt * 400);
    }
  }
}
