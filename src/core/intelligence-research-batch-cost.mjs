/** Independent, offline should-cost research calculation. No prices, source data, authority or tenant admission implied. */
export function calculateResearchBatchCost(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('input required');
  const { currency, components, acceptedUnits } = input;
  if (typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency)) throw new TypeError('explicit currency code required');
  if (!Number.isSafeInteger(acceptedUnits) || acceptedUnits < 1) throw new RangeError('positive accepted units required');
  if (!Array.isArray(components) || components.length < 1 || components.length > 1000) throw new RangeError('bounded component list required');
  const seen = new Set(); let total = 0n;
  const breakdown = Array.from(components, row => {
    if (!row || typeof row.id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(row.id) || seen.has(row.id)) throw new TypeError('unique component ID required');
    if (row.currency !== currency || !Number.isSafeInteger(row.amountMinor) || row.amountMinor < 0) throw new RangeError('nonnegative integer amount in same currency required');
    seen.add(row.id); total += BigInt(row.amountMinor);
    return Object.freeze({id:row.id,amountMinor:row.amountMinor});
  });
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('total exceeds safe integer range');
  const units = BigInt(acceptedUnits);
  return Object.freeze({currency, acceptedUnits, totalMinor:Number(total), unitCostMinorRounded:Number((2n*total+units)/(2n*units)), rounding:'nearest minor unit, half up', exactUnitCostRatio:Object.freeze({numeratorMinor:Number(total),denominatorUnits:acceptedUnits}), breakdown:Object.freeze(breakdown), researchOnly:true, productionAccepted:false, decisionAuthority:false});
}
