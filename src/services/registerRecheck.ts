/** Previously retired register entries can return under their original ID
 * once product evidence is available. Never merge into a field-created row. */
export interface Recheck {
  before?: string;
  keys: string[];
  siteKey: string;
}
type Identity = {
  id: string;
  name: string;
  addr?: string | null;
  tel?: string | null;
  link?: string | null;
  src?: string | null;
};

export function hasOtherMatch(id: string, check: Recheck, records: Identity[]): boolean {
  return records.some(row => {
    if (row.id === id) return false;
    return [row.name, row.tel, row.addr].some(value => {
      const key = value?.toLowerCase().replace(/[^a-z0-9]/g, "");
      return key && check.keys.some(alias => key.includes(alias));
    }) || [row.link, row.src].some(url => url?.toLowerCase().replace(/[^a-z0-9]/g, "").includes(check.siteKey));
  });
}
