import assert from "node:assert/strict";

export type BrowserOperation = "page-open" | "page-close" | "navigation" | "layout" | "screenshot" | "axe" | "customer-navigation" | "authentication" | "interactions";
type Sample = { calls: number; failures: number; totalMs: number; maxMs: number };

export function createOperationProfile(clock = () => performance.now()) {
  const samples = new Map<BrowserOperation, Sample>();
  async function measure<T>(operation: BrowserOperation, run: () => Promise<T>): Promise<T> {
    const start = clock();
    let failed = false;
    try {
      return await run();
    } catch (error) {
      failed = true;
      throw error;
    } finally {
      const duration = Math.max(0, clock() - start);
      const sample = samples.get(operation) ?? { calls: 0, failures: 0, totalMs: 0, maxMs: 0 };
      sample.calls += 1;
      sample.failures += Number(failed);
      sample.totalMs += duration;
      sample.maxMs = Math.max(sample.maxMs, duration);
      samples.set(operation, sample);
    }
  }
  function summary() {
    // Fixed operation labels and aggregate numbers only. No routes, URLs,
    // credentials, DOM content, error strings or screenshot data.
    return [...samples.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([operation, sample]) => ({
      operation, calls: sample.calls, failures: sample.failures,
      totalMs: Math.round(sample.totalMs), maxMs: Math.round(sample.maxMs),
    }));
  }
  return { measure, summary };
}

type NavigationLink = Readonly<{ href: string | null; current: string | null }>;
type Destination = Readonly<{ route: string; current: string | null }>;

export function verifyNavigationSnapshot(links: readonly NavigationLink[], expected: readonly Destination[], label: string): void {
  assert.equal(links.length, expected.length, label + ": primary destinations missing");
  for (const destination of expected) {
    const matches = links.filter((link) => link.href === destination.route);
    assert.equal(matches.length, 1, label + ": missing or duplicate " + destination.route);
    assert.equal(matches[0]?.current, destination.current, label + ": aria-current " + destination.route);
  }
}
