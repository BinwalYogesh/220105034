
export class Store {
    constructor() {
        this.map = new Map();
    }
    has(code) { return this.map.has(String(code).toLowerCase()); }
    get(code) { return this.map.get(String(code).toLowerCase()) || null; }
    save(rec) { this.map.set(String(rec.code).toLowerCase(), rec); }
}

export const store = new Store();
