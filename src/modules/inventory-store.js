// 背包与历史：保存抽奖结果（本地持久化）、聚合数量

function safeParse(json, fallback) {
	try { return JSON.parse(json); } catch { return fallback; }
}

export class InventoryStore {
	constructor(storageKey) {
		this.storageKey = storageKey;
		this._state = { items: {}, history: [] };
		this._load();
	}

	_load() {
		const raw = localStorage.getItem(this.storageKey);
		if (!raw) return;
		const data = safeParse(raw, null);
		if (data && typeof data === 'object') this._state = data;
	}

	_persist() {
		try { localStorage.setItem(this.storageKey, JSON.stringify(this._state)); }
		catch (err) { console.error('[InventoryStore] persist failed', err); }
	}

	getSnapshot() { return JSON.parse(JSON.stringify(this._state)); }

	addWin(item) {
		const key = `${item.name}|${item.quality}`;
		const count = Math.max(1, Math.floor(item.count || 1));
		if (!this._state.items[key]) this._state.items[key] = { name: item.name, quality: item.quality, count: 0, isShard: !!item.isShard };
		this._state.items[key].isShard = !!item.isShard;
		this._state.items[key].count += count;
		this._state.history.unshift({ ...item, ts: Date.now() });
		this._state.history = this._state.history.slice(0, 2000);
		this._persist();
		return this.getSnapshot();
	}

	redeem(key) {
		const entry = this._state.items[key];
		if (!entry || !entry.isShard || entry.count < 10) return this.getSnapshot();
		entry.count -= 10;
		if (entry.count <= 0) delete this._state.items[key];
		this._state.history.unshift({ name: `兑换(${entry.name})`, quality: entry.quality, count: 1, isShard: false, ts: Date.now() });
		this._persist();
		return this.getSnapshot();
	}

	reset() {
		this._state = { items: {}, history: [] };
		this._persist();
	}

	exportToObject() { return this.getSnapshot(); }

	importFromObject(obj) {
		if (!obj || typeof obj !== 'object') return this.getSnapshot();
		this._state = obj;
		this._persist();
		return this.getSnapshot();
	}
}


