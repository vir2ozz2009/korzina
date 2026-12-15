import { z } from "zod";

// Run before the adapter's contracts are created. Even Zod's caught eval probe
// violates the demo CSP and must remain a defect in the effects check.
z.config({ jitless: true });
