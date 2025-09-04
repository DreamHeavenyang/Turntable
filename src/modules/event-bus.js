// 简单事件总线：用于解耦 UI、渲染与逻辑（事件驱动架构）
export class EventBus {
	constructor() {
		this._listeners = new Map();
	}

	on(event, handler) {
		if (!this._listeners.has(event)) this._listeners.set(event, new Set());
		this._listeners.get(event).add(handler);
		return () => this.off(event, handler);
	}

	off(event, handler) {
		const set = this._listeners.get(event);
		if (!set) return;
		set.delete(handler);
		if (set.size === 0) this._listeners.delete(event);
	}

	emit(event, payload) {
		const set = this._listeners.get(event);
		if (!set) return;
		for (const handler of [...set]) {
			try { handler(payload); } catch (err) {
				console.error(`[EventBus] handler error on ${event}:`, err);
			}
		}
	}
}


