import assert from "node:assert/strict";

// Explicit initial candidate; new modules and changed classifications default
// to fresh pages. Interactive, account, authentication and admin routes excluded.
const passiveCodes = new Set([
  "customer.invoices", "customer.statements", "customer.price-lists",
  "customer.stock-availability", "customer.order-tracking", "customer.delivery-tracking",
  "customer.regulatory-documents", "customer.downloads",
  "employee.customers", "employee.suppliers", "employee.purchasing",
  "employee.finance", "employee.quality", "employee.regulatory", "employee.crm", "employee.reports",
  "executive.sales-intelligence", "executive.customer-analytics", "executive.product-master",
  "executive.sourcing", "executive.warehouse", "executive.service-levels",
  "executive.finance", "executive.documents", "executive.traceability",
]);
const coldViewports = new Set(["desktop-1280", "desktop-1440", "mobile-390", "mobile-320"]);
type ModuleScope = Readonly<{
  code: string;
  area: string;
  writeCapability: string;
  releaseClassification: string;
  validationDataState: string;
}>;

export function pageReuseMode(env: Readonly<Record<string, string | undefined>>): "fresh" | "bounded" {
  const value = env["PORTAL_BROWSER_PAGE_REUSE"] ?? "fresh";
  assert.ok(value === "fresh" || value === "bounded", "Invalid Portal page reuse mode");
  return value;
}

export function canReuseModulePage(mode: "fresh" | "bounded", engine: string, viewport: string, area: string, module: ModuleScope): boolean {
  return mode === "bounded" && engine === "webkit" && !coldViewports.has(viewport) &&
    module.area === area && module.code.startsWith(`${area}.`) && passiveCodes.has(module.code) &&
    module.writeCapability === "none_read_only" && module.releaseClassification === "informational_only" &&
    module.validationDataState === "synthetic_non_confidential_only";
}

type SequenceOptions<T, P extends object> = Readonly<{
  eligible: (module: T) => boolean;
  open: () => Promise<P>;
  inspect: (page: P, module: T) => Promise<void>;
  clean: (page: P) => Promise<boolean>;
  close: (page: P) => Promise<void>;
}>;

// The caller creates a separate sequence per role/viewport context.
// A lease is bounded to three consecutive eligible read-only navigations.
// Dirty or noneligible pages are closed, not sanitised or silently reused.
export async function runModulePageSequence<T, P extends object>(modules: readonly T[], options: SequenceOptions<T, P>): Promise<void> {
  let lease: P | undefined;
  let uses = 0;
  async function release(): Promise<void> {
    const page = lease;
    lease = undefined;
    uses = 0;
    if (page !== undefined) await options.close(page);
  }
  try {
    for (const module of modules) {
      if (!options.eligible(module)) {
        await release();
        const page = await options.open();
        try {
          await options.inspect(page, module);
        } finally {
          await options.close(page);
        }
        continue;
      }
      if (lease !== undefined && (uses >= 3 || !(await options.clean(lease)))) await release();
      if (lease === undefined) lease = await options.open();
      await options.inspect(lease, module);
      uses += 1;
    }
  } finally {
    await release();
  }
}
