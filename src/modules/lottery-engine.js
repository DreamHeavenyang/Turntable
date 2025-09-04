// 抽奖引擎：按权重进行加权随机，兼顾数值稳定性与可扩展性
// - 输入：[{ name, count, quality, weight }]
// - 输出：获奖项（深拷贝），并派发事件

export class LotteryEngine {
	constructor(bus) {
		this.bus = bus;
		this._current = null; // 当前一次抽奖的结果
	}

	spin(items) {
		// 过滤权重 <= 0 的项
		const valid = (items || []).filter((it) => (it.weight || 0) > 0);
		if (valid.length === 0) {
			throw new Error('没有可用的奖项（所有权重为0）');
		}
		const total = valid.reduce((s, it) => s + it.weight, 0);
		let r = Math.random() * total;
		let selected = valid[valid.length - 1];
		for (const it of valid) {
			if (r < it.weight) { selected = it; break; }
			r -= it.weight;
		}
		this._current = JSON.parse(JSON.stringify(selected));
		this.bus.emit('lottery:result', this._current);
		return this._current;
	}

	getCurrent() { return this._current ? { ...this._current } : null; }
}


