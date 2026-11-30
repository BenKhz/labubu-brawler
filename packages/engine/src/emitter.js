/** Minimal event emitter. */
export class Emitter {
  constructor() {
    this.handlers = {};
  }

  on(type, fn) {
    (this.handlers[type] ||= []).push(fn);
    return () => this.off(type, fn);
  }

  off(type, fn) {
    const list = this.handlers[type];
    if (list) this.handlers[type] = list.filter((f) => f !== fn);
  }

  emit(type, detail) {
    for (const fn of this.handlers[type] || []) fn(detail, type);
    for (const fn of this.handlers['*'] || []) fn(detail, type);
  }
}
