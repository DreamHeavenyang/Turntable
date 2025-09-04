// 配置存储：负责加载/校验/保存配置表，持久化到 localStorage
// 字段：name, count, quality, weight(概率权重), isShard(是否碎片)

function safeParse(json, fallback) {
	try { return JSON.parse(json); } catch { return fallback; }
}

export class ConfigStore {
	constructor(storageKey) {
		this.storageKey = storageKey;
		this._items = [];
	}

	async initWithDefaults(defaultItems) {
		const raw = localStorage.getItem(this.storageKey);
		if (raw) {
			this._items = this._validateList(safeParse(raw, []));
			return;
		}
		this._items = this._validateList(defaultItems);
		this._persist();
	}

	_validateList(list) {
		if (!Array.isArray(list)) return [];
		return list
			.map((x) => ({
				name: String(x.name ?? ''),
				count: Number.isFinite(+x.count) ? Math.max(1, Math.floor(+x.count)) : 1,
				quality: String(x.quality ?? '普通'),
				weight: Number.isFinite(+x.weight) ? Math.max(0, +x.weight) : 0,
				isShard: Boolean(x.isShard === true),
			}))
			.filter((x) => x.name.trim().length > 0 && x.weight >= 0);
	}

	_persist() {
		try { localStorage.setItem(this.storageKey, JSON.stringify(this._items)); }
		catch (err) { console.error('[ConfigStore] persist failed', err); }
	}

	getItems() { return [...this._items]; }

	saveItems(items) {
		this._items = this._validateList(items);
		this._persist();
		return this.getItems();
	}

	normalizeWeights() {
		const total = this._items.reduce((s, it) => s + (it.weight || 0), 0);
		if (total <= 0) return this.getItems();
		this._items = this._items.map((it) => ({ ...it, weight: +(it.weight / total * 100).toFixed(4) }));
		this._persist();
		return this.getItems();
	}

	importFromObject(obj) {
		this._items = this._validateList(obj?.items ?? obj);
		this._persist();
		return this.getItems();
	}

	exportToObject() { return { items: this.getItems(), version: 1 }; }
}


