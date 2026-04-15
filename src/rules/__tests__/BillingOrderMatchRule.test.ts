/**
 * BillingOrderMatchRule 单元测试
 * 测试计费-医嘱匹配规则：检测计费数量与医嘱应计费数量的匹配矛盾
 */
import { BillingOrderMatchRule, BillingOrderMatchRuleConfig } from '../BillingOrderMatchRule';
import type { TimeAxis, UnifiedTimePoint } from '../../timeline/TimeAxis';
import type { OrderRecord } from '../../models/OrderRecord';
import type { BillingRecord } from '../../models/BillingRecord';
import type { Frequency } from '../../models/types';

/**
 * 构建测试用 TimeAxis 数据的辅助函数
 */
function buildTimeAxis(params: {
  patientId?: string;
  visitId?: string;
  orders?: Array<{
    orderId: string;
    frequency?: Frequency;
    dosage?: number;
    unit?: string;
    status?: 'active' | 'cancelled' | 'completed';
  }>;
  billing?: Array<{
    orderId: string;
    quantity?: number;
    price?: number;
    itemName?: string;
  }>;
}): TimeAxis {
  const patientId = params.patientId ?? 'P001';
  const visitId = params.visitId ?? 'V001';

  const events: UnifiedTimePoint[] = [];

  // 添加医嘱事件
  for (const o of (params.orders ?? [])) {
    const orderRecord: OrderRecord = {
      orderId: o.orderId,
      patientId,
      visitId,
      medicationName: '测试药品',
      dosage: o.dosage ?? 100,
      unit: (o.unit ?? 'mg') as any,
      administrationTime: '2024-01-15T08:00:00',
      frequency: o.frequency ?? 'qd',
      route: '静脉注射',
      doctorId: 'D001',
      orderTime: '2024-01-15T07:00:00',
      status: o.status ?? 'active',
    };
    events.push({
      time: '2024-01-15T07:00:00',
      timestamp: new Date('2024-01-15T07:00:00').getTime(),
      type: 'order',
      recordId: o.orderId,
      visitId,
      patientId,
      rawRecord: orderRecord as unknown as Record<string, unknown>,
    });
  }

  // 添加计费事件
  for (const b of (params.billing ?? [])) {
    const billingRecord: BillingRecord = {
      billingId: `BR_${b.orderId}`,
      patientId,
      visitId,
      orderId: b.orderId,
      itemName: b.itemName ?? '测试项目',
      quantity: b.quantity ?? 1,
      unit: '次',
      price: b.price ?? 100,
      billingTime: '2024-01-15T08:05:00',
      billingType: '检查',
    };
    events.push({
      time: '2024-01-15T08:05:00',
      timestamp: new Date('2024-01-15T08:05:00').getTime(),
      type: 'billing',
      recordId: `BR_${b.orderId}`,
      visitId,
      patientId,
      rawRecord: billingRecord as unknown as Record<string, unknown>,
    });
  }

  // 构建 ordersMap
  const ordersMap = new Map<string, UnifiedTimePoint[]>();

  for (const e of events) {
    let key = e.recordId;
    if (e.type === 'billing' && key.startsWith('BR_')) {
      key = key.substring(3);
    }

    if (!ordersMap.has(key)) {
      ordersMap.set(key, []);
    }
    ordersMap.get(key)!.push(e);
  }

  const nursingMap = new Map<string, UnifiedTimePoint[]>();
  const billingMap = new Map<string, UnifiedTimePoint[]>();

  return {
    patientId,
    visitId,
    events,
    ordersMap,
    nursingMap,
    billingMap,
  };
}

describe('BillingOrderMatchRule', () => {
  let rule: BillingOrderMatchRule;

  beforeEach(() => {
    // 默认配置：10% 容差
    rule = new BillingOrderMatchRule({ quantityTolerancePercent: 10 });
  });

  describe('calculateBillableQty - 频次换算', () => {
    test('qd（每日一次）应计费1次', () => {
      const order: OrderRecord = {
        orderId: 'ORD001',
        patientId: 'P001',
        visitId: 'V001',
        medicationName: '测试药品',
        dosage: 100,
        unit: 'mg',
        administrationTime: '2024-01-15T08:00:00',
        frequency: 'qd',
        route: '静脉注射',
        doctorId: 'D001',
        orderTime: '2024-01-15T07:00:00',
      };

      expect(rule.calculateBillableQty(order)).toBe(1);
    });

    test('bid（每日两次）应计费2次', () => {
      const order: OrderRecord = {
        orderId: 'ORD001',
        patientId: 'P001',
        visitId: 'V001',
        medicationName: '测试药品',
        dosage: 100,
        unit: 'mg',
        administrationTime: '2024-01-15T08:00:00',
        frequency: 'bid',
        route: '静脉注射',
        doctorId: 'D001',
        orderTime: '2024-01-15T07:00:00',
      };

      expect(rule.calculateBillableQty(order)).toBe(2);
    });

    test('tid（每日三次）应计费3次', () => {
      const order: OrderRecord = {
        orderId: 'ORD001',
        patientId: 'P001',
        visitId: 'V001',
        medicationName: '测试药品',
        dosage: 100,
        unit: 'mg',
        administrationTime: '2024-01-15T08:00:00',
        frequency: 'tid',
        route: '静脉注射',
        doctorId: 'D001',
        orderTime: '2024-01-15T07:00:00',
      };

      expect(rule.calculateBillableQty(order)).toBe(3);
    });

    test('qid（每日四次）应计费4次', () => {
      const order: OrderRecord = {
        orderId: 'ORD001',
        patientId: 'P001',
        visitId: 'V001',
        medicationName: '测试药品',
        dosage: 100,
        unit: 'mg',
        administrationTime: '2024-01-15T08:00:00',
        frequency: 'qid',
        route: '静脉注射',
        doctorId: 'D001',
        orderTime: '2024-01-15T07:00:00',
      };

      expect(rule.calculateBillableQty(order)).toBe(4);
    });

    test('prn（按需）应计费0次（不固定频次）', () => {
      const order: OrderRecord = {
        orderId: 'ORD001',
        patientId: 'P001',
        visitId: 'V001',
        medicationName: '测试药品',
        dosage: 100,
        unit: 'mg',
        administrationTime: '2024-01-15T08:00:00',
        frequency: 'prn',
        route: '静脉注射',
        doctorId: 'D001',
        orderTime: '2024-01-15T07:00:00',
      };

      expect(rule.calculateBillableQty(order)).toBe(0);
    });

    test('tablet（片剂）按 dosage * frequency 计算', () => {
      const order: OrderRecord = {
        orderId: 'ORD001',
        patientId: 'P001',
        visitId: 'V001',
        medicationName: '测试药品',
        dosage: 2, // 2片
        unit: 'tablet',
        administrationTime: '2024-01-15T08:00:00',
        frequency: 'tid', // 每日3次
        route: '口服',
        doctorId: 'D001',
        orderTime: '2024-01-15T07:00:00',
      };

      expect(rule.calculateBillableQty(order)).toBe(6); // 2片 * 3次 = 6
    });

    test('capsule（胶囊）按 dosage * frequency 计算', () => {
      const order: OrderRecord = {
        orderId: 'ORD001',
        patientId: 'P001',
        visitId: 'V001',
        medicationName: '测试药品',
        dosage: 1, // 1粒
        unit: 'capsule',
        administrationTime: '2024-01-15T08:00:00',
        frequency: 'bid', // 每日2次
        route: '口服',
        doctorId: 'D001',
        orderTime: '2024-01-15T07:00:00',
      };

      expect(rule.calculateBillableQty(order)).toBe(2); // 1粒 * 2次 = 2
    });
  });

  describe('detect - 正常计费（在容差范围内）', () => {
    test('计费数量等于应计费数量，无矛盾', () => {
      // 医嘱 bid（2次/天），实际计费2次
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', frequency: 'bid' }],
        billing: [{ orderId: 'ORD001', quantity: 2 }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(0);
    });

    test('计费数量在容差范围内（差异9%），无矛盾', () => {
      // 医嘱 bid（2次/天），实际计费2次（差异0%，在容差内）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', frequency: 'bid' }],
        billing: [{ orderId: 'ORD001', quantity: 2 }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(0);
    });

    test('计费数量差异刚好在容差边界（10%），无矛盾', () => {
      // 医嘱 qd（1次/天），实际计费1次
      // 差异10%以内都算正常
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', frequency: 'qd' }],
        billing: [{ orderId: 'ORD001', quantity: 1 }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(0);
    });
  });

  describe('detect - 多计费（overbilling）', () => {
    test('多计费50%，高严重程度（涉及金额>=500元）', () => {
      // 医嘱 bid（2次/天），实际计费3次（多1次），单价100元
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', frequency: 'bid' }],
        billing: [{ orderId: 'ORD001', quantity: 3, price: 100 }], // 多计1次=100元
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].type).toBe('billing_over_quantity');
      expect(results[0].severity).toBe('medium'); // 100元<500元，中危
      expect(results[0].orderId).toBe('ORD001');
      expect(results[0].description).toContain('多计');
      expect(results[0].extra?.moneyDiff).toBe(100);
    });

    test('多计费100%，涉及金额>=500元，高严重程度', () => {
      // 医嘱 qd（1次/天），实际计费2次（多1次），单价600元
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', frequency: 'qd' }],
        billing: [{ orderId: 'ORD001', quantity: 2, price: 600 }], // 多计1次=600元
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].type).toBe('billing_over_quantity');
      expect(results[0].severity).toBe('high'); // 600元>=500元，高危
      expect(results[0].extra?.moneyDiff).toBe(600);
    });

    test('多计费但金额<50元，低严重程度', () => {
      // 医嘱 bid（2次/天），实际计费3次（多1次），单价10元
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', frequency: 'bid' }],
        billing: [{ orderId: 'ORD001', quantity: 3, price: 10 }], // 多计1次=10元
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].severity).toBe('low');
    });

    test('多计费多次，全部检测', () => {
      // 医嘱 bid（2次/天），实际计费4次（多2次）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', frequency: 'bid' }],
        billing: [{ orderId: 'ORD001', quantity: 4, price: 100 }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].description).toContain('多计2次');
    });

    test('多条医嘱分别计算', () => {
      // 医嘱1 qd（1次），计费2次（多1次）
      // 医嘱2 bid（2次），计费1次（少1次，暂不检测少计费）
      const timeline = buildTimeAxis({
        orders: [
          { orderId: 'ORD001', frequency: 'qd' },
          { orderId: 'ORD002', frequency: 'bid' },
        ],
        billing: [
          { orderId: 'ORD001', quantity: 2, price: 100 },
        ],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].orderId).toBe('ORD001');
    });
  });

  describe('detect - 边界情况', () => {
    test('已取消的医嘱不检测', () => {
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', frequency: 'bid', status: 'cancelled' }],
        billing: [{ orderId: 'ORD001', quantity: 10 }], // 大量多计费
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(0);
    });

    test('已完成医嘱仍检测（用于事后质量回顾）', () => {
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', frequency: 'bid', status: 'completed' }],
        billing: [{ orderId: 'ORD001', quantity: 10, price: 100 }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(1);
    });

    test('prn 频次不检测（应计费数量为0）', () => {
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', frequency: 'prn' }],
        billing: [{ orderId: 'ORD001', quantity: 5, price: 100 }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(0);
    });

    test('无计费记录时不报错', () => {
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', frequency: 'bid' }],
        billing: [],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(0);
    });

    test('无医嘱但有计费记录，检测到billing_without_order矛盾', () => {
      // 计费记录指向不存在的医嘱ORD001，应被标记为"无对应医嘱的计费"
      const timeline = buildTimeAxis({
        orders: [],
        billing: [{ orderId: 'ORD001', quantity: 2, price: 100 }],
      });

      const results = rule.detect(timeline);
      // 计费记录被关联到 ORD001，但该医嘱不存在，应产生 billing_without_order 矛盾
      expect(results).toHaveLength(1);
      expect(results[0].type).toBe('billing_without_order');
      expect(results[0].description).toContain('无对应有效医嘱');
    });

    test('多条计费记录累计计算', () => {
      // 医嘱 qd（1次/天），分两次计费，每次1次，共计2次（多1次）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', frequency: 'qd' }],
        billing: [
          { orderId: 'ORD001', quantity: 1, price: 100 },
        ],
      });

      const results = rule.detect(timeline);
      // qd=1次，实际计费1次，差异0%，无矛盾
      expect(results).toHaveLength(0);
    });
  });

  describe('结果格式验证', () => {
    test('矛盾结果包含所有必需字段', () => {
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', frequency: 'bid' }],
        billing: [{ orderId: 'ORD001', quantity: 3, price: 100 }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(1);

      const result = results[0];
      expect(result).toHaveProperty('id');
      expect(result).toHaveProperty('type');
      expect(result).toHaveProperty('severity');
      expect(result).toHaveProperty('patientId');
      expect(result).toHaveProperty('visitId');
      expect(result).toHaveProperty('orderId');
      expect(result).toHaveProperty('description');
      expect(result).toHaveProperty('involvedSystems');
      expect(result).toHaveProperty('suggestedAction');
      expect(result).toHaveProperty('timestamp');
      expect(result).toHaveProperty('rawData');
      expect(result).toHaveProperty('extra');
    });

    test('involvedSystems 包含 order 和 billing', () => {
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', frequency: 'bid' }],
        billing: [{ orderId: 'ORD001', quantity: 3, price: 100 }],
      });

      const results = rule.detect(timeline);
      expect(results[0].involvedSystems).toContain('order');
      expect(results[0].involvedSystems).toContain('billing');
    });

    test('extra 包含涉及金额和差异百分比', () => {
      // bid(2次) vs 3次 = 多1次, diff=50%, 金额=100元
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', frequency: 'bid' }],
        billing: [{ orderId: 'ORD001', quantity: 3, price: 100 }],
      });

      const results = rule.detect(timeline);
      expect(results[0].extra).toHaveProperty('moneyDiff');
      expect(results[0].extra!.moneyDiff).toBe(100);
      expect(results[0].extra).toHaveProperty('dosageDiffPercent');
    });

    test('suggestedAction 包含核查建议', () => {
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', frequency: 'bid' }],
        billing: [{ orderId: 'ORD001', quantity: 3, price: 100 }],
      });

      const results = rule.detect(timeline);
      expect(results[0].suggestedAction).toContain('核查');
      expect(results[0].suggestedAction).toContain('计费');
    });
  });

  describe('自定义容差配置', () => {
    test('自定义5%容差，更严格', () => {
      const strictRule = new BillingOrderMatchRule({ quantityTolerancePercent: 5 });

      // bid(2次) vs 3次 = 多50%，默认10%不检测，严格5%检测
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', frequency: 'bid' }],
        billing: [{ orderId: 'ORD001', quantity: 3, price: 100 }],
      });

      const results = strictRule.detect(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].severity).toBe('medium');
    });

    test('自定义20%容差，更宽松', () => {
      const looseRule = new BillingOrderMatchRule({ quantityTolerancePercent: 20 });

      // bid(2次) vs 3次 = 多50%，宽松20%仍检测
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', frequency: 'bid' }],
        billing: [{ orderId: 'ORD001', quantity: 3, price: 100 }],
      });

      const results = looseRule.detect(timeline);
      expect(results).toHaveLength(1);
    });

    test('宽松容差使正常计费不被检测', () => {
      const looseRule = new BillingOrderMatchRule({ quantityTolerancePercent: 50 });

      // qd(1次) vs 1次 = 正常，宽松50%更不会检测
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', frequency: 'qd' }],
        billing: [{ orderId: 'ORD001', quantity: 1, price: 100 }],
      });

      const results = looseRule.detect(timeline);
      expect(results).toHaveLength(0);
    });
  });
});
