export async function waitForReleaseCheck(
  check: () => Promise<void>,
  timeout: number,
  clock: () => number = Date.now,
  wait: () => Promise<void> = () => new Promise((resolve) => setTimeout(resolve, 5000)),
): Promise<void> {
  const deadline = clock() + timeout;
  for (;;) {
    try {
      await check();
      return;
    } catch (error) {
      if (clock() >= deadline) throw error;
    }
    await wait();
  }
}
