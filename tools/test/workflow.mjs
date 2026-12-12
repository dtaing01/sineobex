// Reads .github/workflows/ci.yml as the tools' tests need it, without a YAML parser: the workflow's
// own layout (two spaces a job, four its keys) is what they hold.

/**
 * The workflow's jobs: each one's ID, the check names it reports (a matrix job's once for each of
 * its values, `strategy.job-total` their count), the jobs it needs, and its text.
 */
export function ciJobs(yaml) {
  const jobs = yaml.slice(yaml.indexOf('\njobs:\n'));
  return jobs
    .split(/\n(?= {2}[a-z][a-z0-9-]*:\n)/)
    .slice(1)
    .map((block) => {
      const id = block.split('\n')[0].trim().replace(/:$/, '');
      const name = /^ {4}name: (.+)$/m.exec(block)?.[1];
      if (!name) throw new Error(`job ${id} has no name`);
      const needs = /^ {4}needs: (?:\[(.+)\]|(.+))$/m.exec(block);
      const matrix = /\$\{\{ matrix\.(\w+) \}\}/.exec(name);
      let names = [name];
      if (matrix) {
        const values = matrixValues(block, matrix[1]);
        if (!values) throw new Error(`job ${id} has no ${matrix[1]} list`);
        names = values.map((v) =>
          name.replace(matrix[0], v).replace('${{ strategy.job-total }}', String(values.length)),
        );
      }
      // A name left with an expression is one these tests can't say a check reports.
      const unread = names.find((n) => n.includes('${{'));
      if (unread) throw new Error(`job ${id} reports a name these tests can't read: ${unread}`);
      return { id, names, needs: needs ? (needs[1] ?? needs[2]).split(',').map((n) => n.trim()) : [], block };
    });
}

/** A matrix key's values, as the job lists them on one line (`shard: [1, 2, 3, 4]`). */
export function matrixValues(block, key) {
  const values = new RegExp(`^ +${key}: \\[(.+)\\]$`, 'm').exec(block)?.[1];
  return values?.split(',').map((v) => v.trim().replace(/^'|'$/g, ''));
}

/** The variable a job's step binds to an expression (`SHARD: ${{ matrix.shard }}`), if one does. */
export function boundTo(block, expression) {
  const escaped = expression.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^ +(\\w+): \\$\\{\\{ ${escaped} \\}\\}$`, 'm').exec(block)?.[1];
}

/** Whether a job lets itself fail without failing what needs it (`continue-on-error`). */
const mayFail = (job) => /^ {4}continue-on-error:/m.test(job.block);

/**
 * The jobs a job stands for in branch protection, among the workflow's [jobs]: those it needs whose
 * result it checks, binding it to a variable that must be `success`, run whatever their result.
 * Skipped, as it would be after a failure without `always()`, a check counts as passed; so does
 * one whose job or checking step may fail (`continue-on-error`), or whose step runs only on a
 * condition (review finding RB-1). A job that may fail reads as passed to the jobs that need it,
 * so no job stands for one.
 */
export function standsFor(job, jobs) {
  if (!/^ {4}if: \$\{\{ always\(\) \}\}$/m.test(job.block) || mayFail(job)) return [];
  const steps = job.block.split(/\n(?= {6}- )/);
  return job.needs.filter((id) => {
    const needed = jobs.find((j) => j.id === id);
    const bound = boundTo(job.block, `needs.${id}.result`);
    if (!needed || mayFail(needed) || bound === undefined) return false;
    const checks = new RegExp(`^ +test "\\$${bound}" = success$`, 'm');
    const step = steps.find((s) => checks.test(s));
    return step !== undefined && !/^ {6}- (if|continue-on-error):|^ {8}(if|continue-on-error):/m.test(step);
  });
}
