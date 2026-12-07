// Per-run, in-memory acceleration only. No persistent cache or changed coverage.
// Both arguments are exact 64-bit perceptual hashes decoded once from the inventory.
export function withinTwoBits(left,right){
  let difference = left ^ right;
  for (let bit = 0; bit < 2 && difference !== 0n; bit += 1) difference &= difference - 1n;
  return difference === 0n;
}

// The corpus is a fixed snapshot; each distinct canonical path has identical usage facts.
export function memoizeCanonicalUsage(scan){
  const cache = new Map();
  return (canonicalPath) => {
    if (!cache.has(canonicalPath)) cache.set(canonicalPath, scan(canonicalPath));
    return cache.get(canonicalPath);
  };
}

// A full, case-sensitive canonical path can only occur in a source that
// contains its literal directory prefix. Retain source order and every match;
// this is a prefilter, not a replacement for exact occurrence counting.
export function createDirectorySourceLookup(corpus) {
  const byPrefix = new Map();
  return (canonicalPath) => {
    const prefix = canonicalPath.slice(0, canonicalPath.lastIndexOf("/") + 1);
    if (!prefix) return corpus;
    if (!byPrefix.has(prefix)) {
      byPrefix.set(prefix, corpus.filter(source => source.content.includes(prefix)));
    }
    return byPrefix.get(prefix);
  };
}
