import { EventBus } from './modules/event-bus.js';
import { ConfigStore } from './modules/config-store.js';
import { InventoryStore } from './modules/inventory-store.js';
import { LotteryEngine } from './modules/lottery-engine.js';
import { WheelRenderer } from './modules/wheel-renderer.js';
import { setupUI } from './modules/ui.js';

// 应用入口：初始化事件总线、数据存储、渲染器与UI
(async function bootstrap() {
	const bus = new EventBus();
	const configStore = new ConfigStore('lottery_config_v1');
	const inventoryStore = new InventoryStore('lottery_inventory_v1');

	// 初始化默认配置（如果本地没有）
	await configStore.initWithDefaults([
		{ name: '金币', count: 100, quality: '普通', weight: 40, isShard: false },
		{ name: '钻石', count: 10, quality: '稀有', weight: 20, isShard: false },
		{ name: '体力药水', count: 3, quality: '普通', weight: 25, isShard: false },
		{ name: 'SSR宝箱碎片', count: 1, quality: '史诗', weight: 10, isShard: true },
		{ name: 'SSR宝箱', count: 1, quality: '传说', weight: 5, isShard: false },
	]);

	const lottery = new LotteryEngine(bus);
	const wheel = new WheelRenderer(bus, document.getElementById('wheelCanvas'));

	setupUI({ bus, configStore, inventoryStore, lottery, wheel });

	// 首次渲染转盘
	const config = configStore.getItems();
	bus.emit('config:changed', config);
})();


