// UI 层：配置表编辑、导入导出、开始/停止、背包/历史渲染

function el(id) { return document.getElementById(id); }

export function setupUI({ bus, configStore, inventoryStore, lottery, wheel }) {
	const tbody = el('configTbody');
	const btnAdd = el('btnAddRow');
	const btnNormalize = el('btnNormalize');
	const btnSave = el('btnSaveConfig');
	const btnSpin = el('btnSpin');
	const btnStop = el('btnStop');
	const lastResult = el('lastResult');
	const configImport = el('configImport');
	const btnExportConfig = el('btnExportConfig');
	const invList = el('inventoryList');
	const historyList = el('historyList');
	const btnResetInventory = el('btnResetInventory');
	const btnExportInventory = el('btnExportInventory');
	const inventoryImport = el('inventoryImport');

	function renderConfigRows(items) {
		tbody.innerHTML = '';
		for (let i = 0; i < items.length; i++) {
			const it = items[i];
			const tr = document.createElement('tr');
			tr.innerHTML = `
				<td><input value="${it.name}" data-k="name"/></td>
				<td><input type="number" min="1" value="${it.count}" data-k="count"/></td>
				<td>
					<select data-k="quality">
						${['普通','稀有','史诗','传说'].map(q => `<option ${q===it.quality?'selected':''} value="${q}">${q}</option>`).join('')}
					</select>
				</td>
				<td><input type="number" step="0.0001" min="0" value="${it.weight}" data-k="weight"/></td>
				<td style="text-align:center"><input type="checkbox" ${it.isShard?'checked':''} data-k="isShard" title="是否碎片"/></td>
				<td><button class="btn danger" data-action="remove">删除</button></td>
			`;
			tr.dataset.index = String(i);
			tbody.appendChild(tr);
		}
	}

	function collectConfigRows() {
		const rows = [...tbody.querySelectorAll('tr')];
		return rows.map((tr) => {
			const get = (k) => tr.querySelector(`[data-k="${k}"]`);
			return {
				name: get('name').value.trim(),
				count: parseInt(get('count').value, 10) || 1,
				quality: get('quality').value,
				weight: parseFloat(get('weight').value) || 0,
				isShard: !!get('isShard')?.checked,
			};
		});
	}

	function renderInventory() {
		const snap = inventoryStore.getSnapshot();
		invList.innerHTML = '';
		Object.entries(snap.items).forEach(([key, it]) => {
			const li = document.createElement('li');
			const text = `${it.name} (${it.quality}) x${it.count}${it.isShard?' [碎片]':''}`;
			li.textContent = text;
			if (it.isShard && it.count >= 10) {
				const btn = document.createElement('button');
				btn.className = 'btn primary';
				btn.textContent = '兑换x1 (消耗10)';
				btn.addEventListener('click', () => {
					inventoryStore.redeem(key);
					renderInventory();
				});
				li.appendChild(document.createTextNode(' '));
				li.appendChild(btn);
			}
			invList.appendChild(li);
		});
		historyList.innerHTML = '';
		snap.history.forEach((h) => {
			const li = document.createElement('li');
			const date = new Date(h.ts);
			li.textContent = `${date.toLocaleString()} -> ${h.name} x${h.count} [${h.quality}]`;
			historyList.appendChild(li);
		});
	}

	// 初始渲染
	renderConfigRows(configStore.getItems());
	renderInventory();

	// 事件绑定：配置表编辑
	tbody.addEventListener('click', (e) => {
		if (e.target && e.target.matches('button[data-action="remove"]')) {
			const tr = e.target.closest('tr');
			tr.remove();
		}
	});

	btnAdd.addEventListener('click', () => {
		const tr = document.createElement('tr');
		tr.innerHTML = `
			<td><input value="新物品" data-k="name"/></td>
			<td><input type="number" min="1" value="1" data-k="count"/></td>
			<td>
				<select data-k="quality">
					${['普通','稀有','史诗','传说'].map(q => `<option value="${q}">${q}</option>`).join('')}
				</select>
			</td>
			<td><input type="number" step="0.0001" min="0" value="0" data-k="weight"/></td>
			<td style="text-align:center"><input type="checkbox" data-k="isShard" title="是否碎片"/></td>
			<td><button class="btn danger" data-action="remove">删除</button></td>
		`;
		tbody.appendChild(tr);
	});

	btnNormalize.addEventListener('click', () => {
		configStore.saveItems(collectConfigRows());
		const items = configStore.normalizeWeights();
		renderConfigRows(items);
		bus.emit('config:changed', items);
	});

	btnSave.addEventListener('click', () => {
		const items = configStore.saveItems(collectConfigRows());
		bus.emit('config:changed', items);
	});

	btnSpin.addEventListener('click', () => {
		try {
			const items = configStore.getItems();
			const result = lottery.spin(items);
			// 找到 index，用于转盘对齐动画
			const idx = items.findIndex((x) => x.name === result.name && x.quality === result.quality && x.count === result.count && !!x.isShard === !!result.isShard);
			bus.emit('wheel:start', idx >= 0 ? idx : 0);
			lastResult.textContent = '抽奖进行中...';
		} catch (err) {
			console.error(err);
			lastResult.textContent = '抽奖失败：' + err.message;
		}
	});

	btnStop.addEventListener('click', () => bus.emit('wheel:stop'));

	bus.on('wheel:stopped', () => {
		const win = lottery.getCurrent();
		if (!win) return;
		inventoryStore.addWin(win);
		renderInventory();
		lastResult.textContent = `获得：${win.name} x${win.count} [${win.quality}]`;
	});

	// 配置导入/导出
	btnExportConfig.addEventListener('click', () => {
		const data = configStore.exportToObject();
		const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
		const a = document.createElement('a');
		a.href = URL.createObjectURL(blob);
		a.download = 'lottery_config.json';
		a.click();
		URL.revokeObjectURL(a.href);
	});
	configImport.addEventListener('change', (e) => {
		const file = e.target.files?.[0];
		if (!file) return;
		const reader = new FileReader();
		reader.onload = () => {
			try {
				const obj = JSON.parse(reader.result);
				const items = configStore.importFromObject(obj);
				renderConfigRows(items);
				bus.emit('config:changed', items);
			} catch (err) {
				alert('导入失败：' + err.message);
			}
		};
		reader.readAsText(file, 'utf-8');
		configImport.value = '';
	});

	// 背包导入/导出/重置
	btnExportInventory.addEventListener('click', () => {
		const data = inventoryStore.exportToObject();
		const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
		const a = document.createElement('a');
		a.href = URL.createObjectURL(blob);
		a.download = 'inventory.json';
		a.click();
		URL.revokeObjectURL(a.href);
	});

	btnResetInventory.addEventListener('click', () => {
		if (confirm('确认清空背包与历史？')) {
			inventoryStore.reset();
			renderInventory();
		}
	});

	inventoryImport.addEventListener('change', (e) => {
		const file = e.target.files?.[0];
		if (!file) return;
		const reader = new FileReader();
		reader.onload = () => {
			try {
				const obj = JSON.parse(reader.result);
				inventoryStore.importFromObject(obj);
				renderInventory();
			} catch (err) {
				alert('背包导入失败：' + err.message);
			}
		};
		reader.readAsText(file, 'utf-8');
		inventoryImport.value = '';
	});
}


