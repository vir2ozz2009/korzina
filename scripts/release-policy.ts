type Policy = {
  name?: string;
  can_admins_bypass?: boolean;
  deployment_branch_policy?: { protected_branches?: boolean; custom_branch_policies?: boolean };
  protection_rules?: Array<{ type?: string; reviewers?: Array<{ type?: string; reviewer?: { id?: number } }> }>;
};
type WorkflowRun = {
  id?: number;
  path?: string;
  event?: string;
  head_branch?: string;
  head_sha?: string;
  run_attempt?: number;
  display_title?: string;
};
export function assertReleaseRun(
  input: unknown,
  id: number,
  workflowSha: string,
  operation: string,
  sha: string,
  demoRun: string,
  targetSha = "",
): void {
  const run = input as WorkflowRun | null;
  if (
    !Number.isSafeInteger(id) ||
    id < 1 ||
    !/^[a-f0-9]{40}$/.test(workflowSha) ||
    run?.id !== id ||
    run.path !== ".github/workflows/stable-release.yml" ||
    run.event !== "workflow_dispatch" ||
    run.head_branch !== "main" ||
    run.head_sha !== workflowSha ||
    run.run_attempt !== 1 ||
    run.display_title !== `release:${operation}:${sha}:${demoRun}:${targetSha}`
  )
    throw new Error("Запуск выпуска не соответствует одобренной операции и её параметрам");
}
type Branch = { name?: string; type?: string };
export function assertReleasePolicy(input: unknown, inputBranches: unknown, reviewerId: number): void {
  const policy = input as Policy | null;
  const branches = inputBranches as Branch[];
  const rules = policy?.protection_rules?.filter((rule) => rule.type === "required_reviewers");
  if (
    !Number.isSafeInteger(reviewerId) ||
    reviewerId <= 0 ||
    policy?.name !== "stable-release" ||
    policy.can_admins_bypass !== false ||
    policy.deployment_branch_policy?.protected_branches !== false ||
    policy.deployment_branch_policy.custom_branch_policies !== true ||
    rules?.length !== 1 ||
    rules[0].reviewers?.length !== 1 ||
    rules[0].reviewers[0].type !== "User" ||
    rules[0].reviewers[0].reviewer?.id !== reviewerId ||
    !Array.isArray(branches) ||
    branches.length !== 1 ||
    branches[0].name !== "main" ||
    (branches[0].type !== undefined && branches[0].type !== "branch")
  )
    throw new Error("Среда stable-release не имеет требуемой защиты");
}
type Review = { state?: string; user?: { id?: number }; environments?: Array<{ name?: string }> };
export function assertApprovalReview(input: unknown, reviewerId: number): void {
  if (!Array.isArray(input) || !Number.isSafeInteger(reviewerId) || reviewerId < 1)
    throw new Error("Нет проверенного одобрения выпуска");
  const reviews = (input as Review[]).filter((review) =>
    review.environments?.some((env) => env.name === "stable-release"),
  );
  if (!reviews.length || reviews.some((review) => review.state !== "approved" || review.user?.id !== reviewerId))
    throw new Error("Нет проверенного одобрения выпуска");
}
