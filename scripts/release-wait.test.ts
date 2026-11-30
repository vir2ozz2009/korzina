import { expect, it } from "vitest";
import { waitForReleaseCheck } from "./release-wait";

it("waits for the approved version to propagate and fails when the deadline expires", async () => {
  let now = 0;
  let calls = 0;
  await waitForReleaseCheck(
    async () => {
      if (++calls < 3) throw new Error("old SHA");
    },
    20,
    () => now,
    async () => {
      now += 5;
    },
  );
  expect(calls).toBe(3);
  await expect(
    waitForReleaseCheck(
      async () => {
        throw new Error("old SHA");
      },
      10,
      () => now,
      async () => {
        now += 5;
      },
    ),
  ).rejects.toThrow("old SHA");
});
