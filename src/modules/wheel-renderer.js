// 轮盘渲染器：Canvas 2D 渲染，多段扇形基于概率权重计算角度
// - 平滑旋转动画（requestAnimationFrame），低延迟，避免布局抖动
// - 颜色根据品质生成，指针固定在顶部

const TAU = Math.PI * 2;

function qualityColor(quality) {
	switch (quality) {
		case '传说': return '#ffb86b';
		case '史诗': return '#bd93f9';
		case '稀有': return '#50fa7b';
		default: return '#8be9fd';
	}
}

export class WheelRenderer {
	constructor(bus, canvas) {
		this.bus = bus;
		this.canvas = canvas;
		this.ctx = canvas.getContext('2d');
		this.items = [];
		this.rotation = 0; // 当前旋转角（弧度）
		this.angularVelocity = 0; // 角速度
		this.isSpinning = false;
		this.lastTs = 0;

		this._bindBus();
		requestAnimationFrame(this._tick);
	}

	_bindBus() {
		this.bus.on('config:changed', (items) => {
			this.items = items || [];
			// 延迟到下一帧，确保布局完成，避免初次渲染字体被 CSS 缩放导致发虚/大小异常
			requestAnimationFrame(() => {
                this._drawStatic()
            });
		});
		this.bus.on('wheel:start', (targetIndex) => this._spinWithPreRoll(targetIndex));
		this.bus.on('wheel:stop', () => { this.isSpinning = false; this.angularVelocity = 0; });
		// 等待窗口 load 后再强制一次静态重绘，防止首屏尺寸为0带来的错误字号
		window.addEventListener('load', () => 
        {
            this._drawStatic();
        }
    );
	}

	_startSpinToIndex(index) {
		// 计算目标扇形的角度区间；绘制阶段使用 baseStart=-PI/2，因此这里保持一致
		const weights = this.items.map((it) => Math.max(0, it.weight || 0));
		const total = weights.reduce((s, w) => s + w, 0) || 1;
		const baseStart = -Math.PI / 2;
		let start = baseStart;
		for (let i = 0; i < this.items.length; i++) {
			const angle = TAU * (weights[i] / total);
			if (i === index) {
				const segStart = start;
				const segEnd = start + angle;
				const segMid = (segStart + segEnd) / 2; // 轮盘局部角度
				// 指针位于世界坐标的 -PI/2；满足 (rotation + segMid) = -PI/2
				const rounds = 1 + Math.floor(Math.random() * 2);
				const base = -Math.PI / 2 - segMid;
				// 选择一个大于当前 rotation 的目标，以保持正向旋转
				let targetRotation = base;
				const cur = this.rotation;
				while (targetRotation <= cur) targetRotation += TAU;
				targetRotation += TAU * rounds;
				this._animateTo(targetRotation);
				break;
			}
			start += angle;
		}
	}

	_spinWithPreRoll(index) {
		// 快速转动三圈，然后进入目标段对齐的缓出动画
		this.isSpinning = true;
		const preRounds = 3;
		const preDuration = 1000; // ms 快速
		const startRotation = this.rotation;
		const preTarget = startRotation + TAU * preRounds;
		const easeLinear = (t) => t;
		this._animateRotation(startRotation, preTarget, preDuration, easeLinear, () => {
			// 进入对齐阶段
			this._startSpinToIndex(index);
		});
	}

	_animateTo(targetRotation) {
		this.isSpinning = true;
		const duration = 1800 + Math.random() * 600; // 缓出时间
		const startRotation = this.rotation;
		const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
		this._animateRotation(startRotation, targetRotation, duration, easeOutCubic, () => {
			this.isSpinning = false;
			this.bus.emit('wheel:stopped');
		});
	}

	_animateRotation(from, to, duration, ease, onComplete) {
		const delta = to - from;
		const t0 = performance.now();
		const step = (now) => {
			const t = Math.min(1, (now - t0) / duration);
			const e = ease(t);
			this.rotation = from + delta * e;
			this._drawStatic();
			if (t < 1 && this.isSpinning) {
				requestAnimationFrame(step);
			} else if (this.isSpinning) {
				onComplete && onComplete();
			}
		};
		requestAnimationFrame(step);
	}

	_tick = (ts) => {
		this.lastTs = ts;
		if (!this.isSpinning && this.angularVelocity === 0) {
			// 静止时仅在外部触发时重绘
			return requestAnimationFrame(this._tick);
		}
		this.rotation += this.angularVelocity;
		this.angularVelocity *= 0.985; // 摩擦衰减
		if (Math.abs(this.angularVelocity) < 1e-4) this.angularVelocity = 0;
		this._drawStatic();
		requestAnimationFrame(this._tick);
	}

	_drawStatic() {
		const ctx = this.ctx;
		// 同步 backing store 分辨率以匹配 CSS 尺寸，保证移动端清晰
		const rect = this.canvas.getBoundingClientRect();
		const size = Math.max(200, Math.floor(Math.min(rect.width, rect.height || rect.width)));
		const dpr = Math.min(2, window.devicePixelRatio || 1);
		const needResize = this.canvas.width !== Math.round(size * dpr) || this.canvas.height !== Math.round(size * dpr);
		if (needResize) {
			this.canvas.width = Math.round(size * dpr);
			this.canvas.height = Math.round(size * dpr);
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		}
		const width = size;
		const height = size;
		const r = Math.min(width, height) * 0.5 - 8;
		ctx.clearRect(0, 0, width, height);
		ctx.save();
		ctx.translate(width / 2, height / 2);
		ctx.rotate(this.rotation);

		const weights = this.items.map((it) => Math.max(0, it.weight || 0));
		const total = weights.reduce((s, w) => s + w, 0) || 1;
		let start = -Math.PI / 2; // 让第一个扇形从指针方向开始绘制更直观

		for (let i = 0; i < this.items.length; i++) {
			const it = this.items[i];
			const w = weights[i];
			const angle = TAU * (w / total);
			const end = start + angle;
			// 扇形
			ctx.beginPath();
			ctx.moveTo(0, 0);
			ctx.arc(0, 0, r, start, end);
			ctx.closePath();
			ctx.fillStyle = qualityColor(it.quality);
			ctx.globalAlpha = 0.9;
			ctx.fill();
			ctx.globalAlpha = 1;
			ctx.strokeStyle = 'rgba(0,0,0,0.35)';
			ctx.lineWidth = 2;
			ctx.stroke();

			// 文本
			ctx.save();
			ctx.fillStyle = '#0a1027';
			ctx.rotate((start + end) / 2);
			ctx.textAlign = 'right';
			ctx.font = 'bold 14px system-ui, -apple-system, Segoe UI, Arial';
			ctx.fillText(`${it.name} x${it.count}`, r - 10, 4);
			ctx.restore();

			start = end;
		}

		ctx.restore();


		// 顶部指针（更明显，带描边与阴影）
		ctx.save();
		ctx.translate(width / 2, height / 2);
		ctx.shadowColor = 'rgba(0,0,0,0.6)';
		ctx.shadowBlur = 6;
		ctx.beginPath();
		ctx.moveTo(0, -r - 2);
		ctx.lineTo(-16, -r - 36);
		ctx.lineTo(16, -r - 36);
		ctx.closePath();
		ctx.fillStyle = '#ffd166';
		ctx.strokeStyle = '#8b5a2b';
		ctx.lineWidth = 2;
		ctx.fill();
		ctx.stroke();
		ctx.restore();
	}
}


