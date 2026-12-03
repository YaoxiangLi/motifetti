// Register only adapters with verified capabilities. Probe file contents before import.
export class FormatRegistry {
  #adapters = new Map();
  register(adapter) {
    if (!adapter.id || this.#adapters.has(adapter.id)) throw new Error('Expected a unique format identifier.');
    this.#adapters.set(adapter.id, adapter);
  }
  async detect(file) {
    for (const adapter of this.#adapters.values()) {
      if (adapter.import && (await adapter.probe(file))) return adapter;
    }
    return null;
  }
  exporters() {
    return [...this.#adapters.values()].filter(adapter => typeof adapter.export === 'function');
  }
}
