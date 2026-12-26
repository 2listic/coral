/** A file's alias or path describes its role. Only port_id identifies its wires. */
export function instanceFileName(entry) {
  return entry.id ?? entry.path
}
