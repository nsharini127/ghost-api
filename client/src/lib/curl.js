// Single-line GET curl command; embedded single quotes become '\''.
export function buildCurl(url) {
  return `curl '${String(url).replace(/'/g, "'\\''")}'`;
}
