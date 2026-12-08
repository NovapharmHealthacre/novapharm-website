import { probeAllFourUkPublishers, probeUkNationPublisherMetadata, FOUR_NATION_SOURCES, UK_MEDICINE_PRESENTATION_SOURCES, UK_HISTORICAL_CKAN_SOURCES } from "../src/core/uk-four-nation-source-metadata.mjs";
try {
  const args=process.argv.slice(2);
  if(args.length && (args.length!==1 || args[0]!=="--historical-inventory")) throw new Error("invalid invocation");
  if(args.length) {
    const receipts=[];
    for(const source of [...FOUR_NATION_SOURCES,...UK_MEDICINE_PRESENTATION_SOURCES,...UK_HISTORICAL_CKAN_SOURCES].filter(s=>s.kind==="ckan")) {
      receipts.push(await probeUkNationPublisherMetadata(source.sourceId,{includeInventory:true}));
    }
    // All requested probes must succeed before a snapshot is emitted.
    process.stdout.write(JSON.stringify(receipts,null,2)+"\n");
  } else {
    const receipts=await probeAllFourUkPublishers();
    process.stdout.write(JSON.stringify(receipts,null,2)+"\n");
  }
} catch {
  process.stderr.write("UK official publisher metadata check failed closed. No medicine data admitted.\n");
  process.exitCode=1;
}
