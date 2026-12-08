import { createHash } from "node:crypto";
import { parseReportingPeriod } from "../../packages/medicines-intelligence/src/resource-discovery.ts";

/**
 * UK four-nation official-source metadata health checks.
 * This is NOT medical data ingestion, a regulatory API, a source licence, or customer access.
 * Every URL is a literal, code-reviewed public publisher location; no discovered URL is fetched.
 */
export const FOUR_NATION_SOURCES = Object.freeze([
  Object.freeze({
    sourceId: "nhsbsa.epd", nation: "England", jurisdiction: "GB-ENG",
    kind: "ckan", expectedPeriodPrecision: "month",
    url: "https://opendata.nhsbsa.net/api/3/action/package_show?id=english-prescribing-dataset-epd-with-snomed-code",
    packageName: "english-prescribing-dataset-epd-with-snomed-code",
  }),
  Object.freeze({
    sourceId: "phs.prescribed-dispensed", nation: "Scotland", jurisdiction: "GB-SCT",
    kind: "ckan", expectedPeriodPrecision: "quarter",
    url: "https://www.opendata.nhs.scot/api/3/action/package_show?id=prescribed-dispensed",
    packageName: "prescribed-dispensed",
  }),
  Object.freeze({
    sourceId: "nwssp.practice-pharmacy-flow", nation: "Wales", jurisdiction: "GB-WLS",
    kind: "publisher_page", expectedPeriodPrecision: null,
    url: "https://nwssp.nhs.wales/ourservices/primary-care-services/general-information/data-and-publications/pharmacy-practice-dispensing-data/",
    packageName: null,
  }),
  Object.freeze({
    sourceId: "bso.dispensing-contractor", nation: "Northern Ireland", jurisdiction: "GB-NIR",
    kind: "ckan", expectedPeriodPrecision: "month",
    url: "https://admin.opendatani.gov.uk/api/3/action/package_show?id=dispensing-by-contractor",
    packageName: "dispensing-by-contractor",
  }),
]);

export const UK_MEDICINE_PRESENTATION_SOURCES = Object.freeze([
  Object.freeze({
    sourceId: "phs.prescriptions-community", nation: "Scotland", jurisdiction: "GB-SCT",
    kind: "ckan", expectedPeriodPrecision: "month",
    url: "https://www.opendata.nhs.scot/api/3/action/package_show?id=prescriptions-in-the-community",
    packageName: "prescriptions-in-the-community",
  }),
  Object.freeze({
    sourceId: "nwssp.gp-prescribing", nation: "Wales", jurisdiction: "GB-WLS",
    kind: "publisher_page", expectedPeriodPrecision: null,
    url: "https://nwssp.nhs.wales/ourservices/primary-care-services/general-information/data-and-publications/prescribing-data-extracts/general-practice-prescribing-data-extract/",
    packageName: null,
  }),
  Object.freeze({
    sourceId: "bso.gp-prescribing", nation: "Northern Ireland", jurisdiction: "GB-NIR",
    kind: "ckan", expectedPeriodPrecision: "month",
    url: "https://admin.opendatani.gov.uk/api/3/action/package_show?id=gp-prescribing-data",
    packageName: "gp-prescribing-data",
  }),
]);

export const UK_WALES_EXTENDED_PUBLISHER_PAGES = Object.freeze([
  Object.freeze({sourceId:"nwssp.hospital-prescribing",nation:"Wales",jurisdiction:"GB-WLS",kind:"publisher_page",expectedPeriodPrecision:null,url:"https://nwssp.nhs.wales/ourservices/primary-care-services/general-information/data-and-publications/prescribing-data-extracts/hospital-prescribing-data-extract/",packageName:null}),
  Object.freeze({sourceId:"nwssp.dental-prescribing",nation:"Wales",jurisdiction:"GB-WLS",kind:"publisher_page",expectedPeriodPrecision:null,url:"https://nwssp.nhs.wales/ourservices/primary-care-services/general-information/data-and-publications/prescribing-data-extracts/dental-prescribing-data-extract/",packageName:null}),
  Object.freeze({sourceId:"nwssp.independent-pharmacist-prescribing",nation:"Wales",jurisdiction:"GB-WLS",kind:"publisher_page",expectedPeriodPrecision:null,url:"https://nwssp.nhs.wales/ourservices/primary-care-services/general-information/data-and-publications/prescribing-data-extracts/independent-prescribing-pharmacist/",packageName:null}),
  Object.freeze({sourceId:"nwssp.gp-dispensing",nation:"Wales",jurisdiction:"GB-WLS",kind:"publisher_page",expectedPeriodPrecision:null,url:"https://nwssp.nhs.wales/ourservices/primary-care-services/general-information/data-and-publications/dispensing-data-extracts2/general-practice-dispensing-data-extract/",packageName:null}),
  Object.freeze({sourceId:"nwssp.english-dispensing",nation:"Wales",jurisdiction:"GB-WLS",kind:"publisher_page",expectedPeriodPrecision:null,url:"https://nwssp.nhs.wales/ourservices/primary-care-services/general-information/data-and-publications/dispensing-data-extracts2/english-dispensing-data-extract/",packageName:null}),
]);

// Historical publisher package is separate from the current EPD source identity.
export const UK_HISTORICAL_CKAN_SOURCES = Object.freeze([
  Object.freeze({sourceId:"nhsbsa.epd-legacy",nation:"England",jurisdiction:"GB-ENG",kind:"ckan",expectedPeriodPrecision:"month",url:"https://opendata.nhsbsa.net/api/3/action/package_show?id=english-prescribing-data-epd",packageName:"english-prescribing-data-epd"}),
  Object.freeze({sourceId:"nhsbsa.scmd-legacy",nation:"England",jurisdiction:"GB-ENG",kind:"ckan",expectedPeriodPrecision:"month",url:"https://opendata.nhsbsa.net/api/3/action/package_show?id=secondary-care-medicines-data",packageName:"secondary-care-medicines-data"}),
  Object.freeze({sourceId:"nhsbsa.scmd-provisional",nation:"England",jurisdiction:"GB-ENG",kind:"ckan",expectedPeriodPrecision:"month",url:"https://opendata.nhsbsa.net/api/3/action/package_show?id=secondary-care-medicines-data-indicative-price",packageName:"secondary-care-medicines-data-indicative-price"}),
]);

const MAX_METADATA_BYTES = 2 * 1024 * 1024;
const MAX_RESOURCES = 256;
const resourceIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
function deny(reason) { throw new Error("UK official-source metadata probe failed closed: " + reason); }

async function boundedOfficialGet(url, fetchImplementation) {
  const response = await fetchImplementation(url, {
    method: "GET", redirect: "error",
    headers: { Accept: "application/json, text/html;q=0.5" },
    signal: AbortSignal.timeout(12000),
  });
  if (!response || response.status !== 200 || !response.ok || response.redirected)
    deny("unexpected publisher HTTP response");
  if (!response.body) deny("missing response body");
  return response;
}
function receiptBase(source, checkedAt) {
  return {
    contract: "novapharm.uk.four-nation.publisher-metadata.v1",
    nation: source.nation,
    jurisdiction: source.jurisdiction,
    sourceId: source.sourceId,
    checkedAt,
    sourceRightsIndependentlyApproved: false,
    rawMedicineRowsRead: 0,
    medicineDataAdmitted: false,
    customerCountryLive: false,
    canPublish: false,
  };
}

export async function probeUkNationPublisherMetadata(sourceId, {
  fetchImplementation = fetch,
  now = () => new Date(),
  includeInventory = false,
} = {}) {
  const source = [...FOUR_NATION_SOURCES, ...UK_MEDICINE_PRESENTATION_SOURCES, ...UK_WALES_EXTENDED_PUBLISHER_PAGES, ...UK_HISTORICAL_CKAN_SOURCES].find(entry => entry.sourceId === sourceId);
  if (!source) deny("unrecognised source");
  if (typeof includeInventory !== "boolean" || typeof fetchImplementation !== "function" || typeof now !== "function") deny("invalid dependencies");
  const date = now();
  if (!(date instanceof Date) || !Number.isFinite(date.valueOf())) deny("invalid observation time");
  const response = await boundedOfficialGet(source.url, fetchImplementation);
  const contentType = String(response.headers.get("content-type") ?? "").toLowerCase();

  // Wales's official NWSSP service is a webpage/workbook publisher, not a known CKAN API.
  // Confirm page reachability only; do not parse page HTML, discover links or fetch workbooks.
  if (source.kind === "publisher_page") {
    if (!contentType.includes("text/html")) deny("expected publisher page HTML");
    await response.body.cancel().catch(() => {});
    return Object.freeze({
      ...receiptBase(source, date.toISOString()),
      metadataStatus: "official_page_reachable_no_machine_readable_feed_accepted",
      latestReportingPeriod: null, datedResources: 0,
      publisherRowsRead: 0,
    });
  }

  if (!contentType.includes("application/json")) deny("expected CKAN JSON");
  const length = response.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_METADATA_BYTES))
    deny("declared metadata too large");
  const reader = response.body.getReader();
  let bytes = 0;
  const chunks = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > MAX_METADATA_BYTES) {
      await reader.cancel().catch(() => {});
      deny("streamed metadata too large");
    }
    chunks.push(Buffer.from(value));
  }
  const raw = Buffer.concat(chunks);
  let envelope;
  try { envelope = JSON.parse(raw.toString("utf8")); }
  catch { deny("unparseable JSON"); }
  if (envelope?.success !== true || envelope?.result?.name !== source.packageName)
    deny("wrong official dataset identity");
  const resources = envelope.result.resources;
  if (!Array.isArray(resources) || resources.length > MAX_RESOURCES) deny("invalid resource count");
  const found = resources.flatMap(resource => {
    if (!resource || typeof resource !== "object" || resource.state === "deleted") return [];
    const format = String(resource.format ?? "").toUpperCase();
    if (!["CSV", "ZIP", "XLSX", "XLS"].includes(format)) return [];
    if (!resourceIdPattern.test(String(resource.id ?? ""))) return [];
    const name = String(resource.name ?? "");
    const title = String(resource.title ?? "");
    const period = parseReportingPeriod(name + " " + title);
    if (!period || period.precision !== source.expectedPeriodPrecision) return [];
    const fingerprint = createHash("sha256").update(JSON.stringify([
      resource.id, name, title, format, resource.url ?? null, resource.zip_url ?? null,
      resource.size ?? null, resource.sha256 ?? resource.hash ?? null,
      resource.last_modified ?? null, resource.metadata_modified ?? null,
      resource.schema ?? null
    ])).digest("hex");
    return [{ id: resource.id, period: period.key, sortKey: period.sortKey, fingerprint }];
  }).sort((a,b) => a.sortKey - b.sortKey || a.id.localeCompare(b.id));
  if (!found.length) deny("no correctly dated publisher resources");
  if (includeInventory && new Set(found.map(x=>x.id.toLowerCase())).size !== found.length) deny("duplicate resource identity");
  return Object.freeze({
    ...receiptBase(source, date.toISOString()),
    metadataStatus: "official_ckan_metadata_validated",
    latestReportingPeriod: found.at(-1).period,
    latestResourceId: found.at(-1).id,
    datedResources: found.length,
    ...(includeInventory ? { earliestReportingPeriod: found[0].period,
      unclassifiedResourceCount: resources.length - found.length,
      resourceInventory: Object.freeze(found.map(x=>Object.freeze({id:x.id.toLowerCase(),period:x.period,fingerprint:x.fingerprint}))) } : {}),
    publisherMetadataSha256: createHash("sha256").update(raw).digest("hex"),
    publisherRowsRead: 0,
  });
}

export async function probeAllFourUkPublishers(options = {}) {
  const results = [];
  // Sequential and bounded by the four pinned official destinations.
  for (const source of FOUR_NATION_SOURCES) {
    results.push(await probeUkNationPublisherMetadata(source.sourceId, options));
  }
  if (results.length !== 4 || new Set(results.map(x => x.nation)).size !== 4)
    deny("four-nation coverage invariant");
  return Object.freeze(results);
}

export async function probeThreeUkMedicinePresentationPublishers(options = {}) {
  const results = [];
  for(const source of UK_MEDICINE_PRESENTATION_SOURCES)
    results.push(await probeUkNationPublisherMetadata(source.sourceId, options));
  if(results.length!==3 || new Set(results.map(x=>x.nation)).size!==3)
    deny("three devolved medicine-presentation coverage invariant");
  return Object.freeze(results);
}

/** Five separate Welsh data families: reachability ONLY, not a verified data feed. */
export async function probeFiveWelshPublicationPages(options = {}) {
  const results = [];
  for (const source of UK_WALES_EXTENDED_PUBLISHER_PAGES)
    results.push(await probeUkNationPublisherMetadata(source.sourceId, options));
  if (results.length !== 5 ||
      results.some(x => x.jurisdiction !== "GB-WLS" || x.rawMedicineRowsRead !== 0 ||
        x.medicineDataAdmitted !== false || x.sourceRightsIndependentlyApproved !== false ||
        x.canPublish !== false || x.latestReportingPeriod !== null || x.publisherRowsRead !== 0))
    deny("Welsh page-only candidate invariant");
  return Object.freeze(results);
}

// Compare successful metadata receipts only. Absence is a review candidate, NOT
// evidence of withdrawal. A failed request never becomes an empty snapshot.
// Metadata fingerprints are not publisher file checksums or admission authority.
export function planUkHistoricalReleaseDelta(previous, current) {
  function validate(receipt) {
    if (receipt?.contract !== "novapharm.uk.four-nation.publisher-metadata.v1" ||
        receipt.metadataStatus !== "official_ckan_metadata_validated" ||
        receipt.canPublish !== false || receipt.rawMedicineRowsRead !== 0 ||
        !Array.isArray(receipt.resourceInventory) || !receipt.resourceInventory.length ||
        receipt.resourceInventory.length > MAX_RESOURCES ||
        receipt.datedResources !== receipt.resourceInventory.length) deny("invalid inventory receipt");
    const source = [...FOUR_NATION_SOURCES,...UK_MEDICINE_PRESENTATION_SOURCES,...UK_HISTORICAL_CKAN_SOURCES].find(s=>s.sourceId===receipt.sourceId && s.kind==="ckan");
    if (!source || receipt.jurisdiction !== source.jurisdiction) deny("unknown inventory source");
    const map = new Map();
    for(const row of receipt.resourceInventory) {
      if(!row || typeof row.id!=="string" || !resourceIdPattern.test(row.id) ||
        typeof row.fingerprint!=="string" || !/^[a-f0-9]{64}$/.test(row.fingerprint) ||
        typeof row.period!=="string" || (source.expectedPeriodPrecision==="month"
          ? !/^(?:19|20)\d{2}-(?:0[1-9]|1[0-2])$/.test(row.period)
          : !/^(?:19|20)\d{2}-Q[1-4]$/.test(row.period))) deny("invalid inventory resource");
      const id=row.id.toLowerCase();
      if(map.has(id)) deny("duplicate inventory resource");
      map.set(id,Object.freeze({id,period:row.period,fingerprint:row.fingerprint}));
    }
    return map;
  }
  const next=validate(current);
  if(previous!==null && (previous?.sourceId!==current.sourceId || previous?.jurisdiction!==current.jurisdiction)) deny("inventory source mismatch");
  const prior=previous===null?new Map():validate(previous);
  if(previous!==null && (!Number.isFinite(Date.parse(previous.checkedAt)) ||
     !Number.isFinite(Date.parse(current.checkedAt)) || Date.parse(current.checkedAt)<=Date.parse(previous.checkedAt))) deny("non-increasing inventory observation time");
  const newResources=[], revisedResources=[], absentReview=[], unchanged=[];
  for(const [id,row] of next) {
    const old=prior.get(id);
    if(!old) newResources.push(row);
    else if(old.fingerprint!==row.fingerprint || old.period!==row.period) revisedResources.push(row);
    else unchanged.push(row);
  }
  for(const [id,row] of prior) if(!next.has(id)) absentReview.push(row);
  return Object.freeze({sourceId:current.sourceId, newResources:Object.freeze(newResources),
    revisedResources:Object.freeze(revisedResources), absentReview:Object.freeze(absentReview),
    unchanged:Object.freeze(unchanged), canIngest:false, canPublish:false, admittedMedicineRows:0});
}
