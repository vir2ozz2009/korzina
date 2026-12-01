type Run = {
  id?: number;
  head_sha?: string;
  head_branch?: string;
  event?: string;
  status?: string;
  conclusion?: string;
  path?: string;
};
type Job = { name?: string; status?: string; conclusion?: string };

export function assertDemoEvidence(sha: string, id: number, input: unknown, inputJobs: unknown): void {
  const run = input as Run | null;
  const jobs = inputJobs as Job[];
  if (
    !/^[a-f0-9]{40}$/.test(sha) ||
    !Number.isSafeInteger(id) ||
    id <= 0 ||
    run?.id !== id ||
    run.head_sha !== sha ||
    run.head_branch !== "main" ||
    (run.event !== "push" && run.event !== "workflow_dispatch") ||
    run.status !== "completed" ||
    run.conclusion !== "success" ||
    run.path !== ".github/workflows/demo-smoke.yml" ||
    !Array.isArray(jobs) ||
    !jobs.some((job) => job.name === "scope" && job.conclusion === "success") ||
    !jobs.some((job) => job.name === "ready" && job.conclusion === "success") ||
    !jobs.some((job) => job.name?.startsWith("browser (release,") && job.conclusion === "success") ||
    (run.event === "workflow_dispatch" &&
      !jobs.some((job) => job.name?.startsWith("browser (purchase,") && job.conclusion === "success")) ||
    jobs.some((job) => job.status !== "completed" || job.conclusion !== "success")
  )
    throw new Error("Нет успешного подтверждения demo для указанной ревизии");
}
