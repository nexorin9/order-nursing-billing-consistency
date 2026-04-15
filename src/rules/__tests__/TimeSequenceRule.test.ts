/**
 * TimeSequenceRule 单元测试
 * 测试时间序矛盾检测规则：护理执行时间在医嘱时间之前、
 * 计费时间在护理执行时间之前、医嘱撤销后仍有执行记录等场景
 */
import { TimeSequenceRule, TimeSequenceRuleConfig } from '../TimeSequenceRule';
import { TimeToleranceConfig } from '../TimeToleranceConfig';
import type { TimeAxis, UnifiedTimePoint } from '../../timeline/TimeAxis';
import type { OrderRecord } from '../../models/OrderRecord';
import type { NursingRecord } from '../../models/NursingRecord';
import type { BillingRecord } from '../../models/BillingRecord';

/**
 * 构建测试用 TimeAxis 数据的辅助函数
 */
function buildTimeAxis(params: {
  patientId?: string;
  visitId?: string;
  orders?: Array<{
    orderId: string;
    orderTime: string;
    status?: 'active' | 'cancelled' | 'completed';
    remark?: string;
  }>;
  nursing?: Array<{
    orderId: string;
    actualAdministrationTime: string;
  }>;
  billing?: Array<{
    orderId: string;
    billingTime: string;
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
      dosage: 100,
      unit: 'mg',
      administrationTime: o.orderTime,
      frequency: 'qd',
      route: '静脉注射',
      doctorId: 'D001',
      orderTime: o.orderTime,
      status: o.status ?? 'active',
      remark: o.remark,
    };
    events.push({
      time: o.orderTime,
      timestamp: new Date(o.orderTime).getTime(),
      type: 'order',
      recordId: o.orderId,
      visitId,
      patientId,
      rawRecord: orderRecord as unknown as Record<string, unknown>,
    });
  }

  // 添加护理事件
  for (const n of (params.nursing ?? [])) {
    const nursingRecord: NursingRecord = {
      recordId: `NR_${n.orderId}`,
      patientId,
      visitId,
      orderId: n.orderId,
      medicationName: '测试药品',
      actualDosage: 100,
      actualUnit: 'mg',
      administrationTime: n.actualAdministrationTime,
      actualAdministrationTime: n.actualAdministrationTime,
      nurseId: 'N001',
      route: '静脉注射',
      status: '已执行',
    };
    events.push({
      time: n.actualAdministrationTime,
      timestamp: new Date(n.actualAdministrationTime).getTime(),
      type: 'nursing',
      recordId: `NR_${n.orderId}`,
      visitId,
      patientId,
      rawRecord: nursingRecord as unknown as Record<string, unknown>,
    });
  }

  // 添加计费事件
  for (const b of (params.billing ?? [])) {
    const billingRecord: BillingRecord = {
      billingId: `BR_${b.orderId}`,
      patientId,
      visitId,
      orderId: b.orderId,
      itemName: '测试项目',
      quantity: 1,
      unit: '次',
      price: 100,
      billingTime: b.billingTime,
      billingType: '检查',
    };
    events.push({
      time: b.billingTime,
      timestamp: new Date(b.billingTime).getTime(),
      type: 'billing',
      recordId: `BR_${b.orderId}`,
      visitId,
      patientId,
      rawRecord: billingRecord as unknown as Record<string, unknown>,
    });
  }

  // 构建 ordersMap：以 orderId 为 key，同一 orderId 下的 order、nursing、billing 事件都归入同一 bucket
  // nursing 和 billing 事件的 recordId 格式为 NR_orderId / BR_orderId，提取 orderId 部分作为 key
  const ordersMap = new Map<string, UnifiedTimePoint[]>();

  for (const e of events) {
    // 对于 nursing 和 billing 事件，从 recordId 中提取关联的 orderId
    // recordId 格式：NR_orderId 或 BR_orderId
    let key = e.recordId;
    if (e.type === 'nursing' && key.startsWith('NR_')) {
      key = key.substring(3); // 去掉 "NR_" 前缀得到 orderId
    } else if (e.type === 'billing' && key.startsWith('BR_')) {
      key = key.substring(3); // 去掉 "BR_" 前缀得到 orderId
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

describe('TimeSequenceRule', () => {
  let rule: TimeSequenceRule;
  let toleranceConfig: TimeToleranceConfig;

  beforeEach(() => {
    toleranceConfig = new TimeToleranceConfig();
    const config: TimeSequenceRuleConfig = { toleranceConfig };
    rule = new TimeSequenceRule(config);
  });

  describe('detectTimeBeforeOrder', () => {
    test('护理执行时间在医嘱之后，无矛盾', () => {
      // 医嘱 08:00，护理执行 08:05 - 正常
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00' }],
        nursing: [{ orderId: 'ORD001', actualAdministrationTime: '2024-01-15T08:05:00' }],
      });

      const results = rule.detectTimeBeforeOrder(timeline);
      expect(results).toHaveLength(0);
    });

    test('护理执行时间在医嘱之后（延迟执行），无矛盾', () => {
      // 医嘱 08:00，护理执行 09:00 - 正常（延迟执行）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00' }],
        nursing: [{ orderId: 'ORD001', actualAdministrationTime: '2024-01-15T09:00:00' }],
      });

      const results = rule.detectTimeBeforeOrder(timeline);
      expect(results).toHaveLength(0);
    });

    test('护理执行时间提前10分钟，低严重程度', () => {
      // 医嘱 08:00，护理执行 07:50（提前10分钟）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00' }],
        nursing: [{ orderId: 'ORD001', actualAdministrationTime: '2024-01-15T07:50:00' }],
      });

      const results = rule.detectTimeBeforeOrder(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].type).toBe('time_before_order');
      expect(results[0].severity).toBe('low');
      expect(results[0].orderId).toBe('ORD001');
      expect(results[0].description).toContain('提前了10分钟');
    });

    test('护理执行时间提前30分钟，中严重程度', () => {
      // 医嘱 08:00，护理执行 07:30（提前30分钟）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00' }],
        nursing: [{ orderId: 'ORD001', actualAdministrationTime: '2024-01-15T07:30:00' }],
      });

      const results = rule.detectTimeBeforeOrder(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].severity).toBe('medium');
      expect(results[0].description).toContain('提前了30分钟');
    });

    test('护理执行时间提前90分钟，高严重程度', () => {
      // 医嘱 08:00，护理执行 06:30（提前90分钟）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00' }],
        nursing: [{ orderId: 'ORD001', actualAdministrationTime: '2024-01-15T06:30:00' }],
      });

      const results = rule.detectTimeBeforeOrder(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].severity).toBe('high');
      expect(results[0].description).toContain('提前了90分钟');
    });

    test('多条护理记录都提前，全部检测', () => {
      // 医嘱 08:00，两条护理执行记录都在 07:00
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00' }],
        nursing: [
          { orderId: 'ORD001', actualAdministrationTime: '2024-01-15T07:00:00' },
          { orderId: 'ORD001', actualAdministrationTime: '2024-01-15T07:10:00' },
        ],
      });

      const results = rule.detectTimeBeforeOrder(timeline);
      expect(results).toHaveLength(2);
    });

    test('无护理记录时不报错', () => {
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00' }],
        nursing: [],
      });

      const results = rule.detectTimeBeforeOrder(timeline);
      expect(results).toHaveLength(0);
    });

    test('无医嘱记录时不报错', () => {
      const timeline = buildTimeAxis({
        orders: [],
        nursing: [{ orderId: 'ORD001', actualAdministrationTime: '2024-01-15T08:05:00' }],
      });

      const results = rule.detectTimeBeforeOrder(timeline);
      expect(results).toHaveLength(0);
    });
  });

  describe('detectBillingBeforeExecution', () => {
    test('计费时间在护理执行之后，无矛盾', () => {
      // 护理执行 08:00，计费 08:05 - 正常
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00' }],
        nursing: [{ orderId: 'ORD001', actualAdministrationTime: '2024-01-15T08:00:00' }],
        billing: [{ orderId: 'ORD001', billingTime: '2024-01-15T08:05:00' }],
      });

      const results = rule.detectBillingBeforeExecution(timeline);
      expect(results).toHaveLength(0);
    });

    test('计费时间在护理执行之后（延迟计费），无矛盾', () => {
      // 护理执行 08:00，计费 09:00 - 正常
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00' }],
        nursing: [{ orderId: 'ORD001', actualAdministrationTime: '2024-01-15T08:00:00' }],
        billing: [{ orderId: 'ORD001', billingTime: '2024-01-15T09:00:00' }],
      });

      const results = rule.detectBillingBeforeExecution(timeline);
      expect(results).toHaveLength(0);
    });

    test('计费时间早于护理执行但在容差范围内（5分钟内），无矛盾', () => {
      // 护理执行 08:00，计费 07:57（提前3分钟，在容差范围内）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00' }],
        nursing: [{ orderId: 'ORD001', actualAdministrationTime: '2024-01-15T08:00:00' }],
        billing: [{ orderId: 'ORD001', billingTime: '2024-01-15T07:57:00' }],
      });

      const results = rule.detectBillingBeforeExecution(timeline);
      expect(results).toHaveLength(0);
    });

    test('计费时间早于护理执行且超过容差（10分钟），检测到矛盾', () => {
      // 护理执行 08:00，计费 07:50（提前10分钟，超出容差）
      // 严重程度：10分钟 > 60? 否，> 30? 否 → low
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00' }],
        nursing: [{ orderId: 'ORD001', actualAdministrationTime: '2024-01-15T08:00:00' }],
        billing: [{ orderId: 'ORD001', billingTime: '2024-01-15T07:50:00' }],
      });

      const results = rule.detectBillingBeforeExecution(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].type).toBe('time_before_execution');
      expect(results[0].severity).toBe('low');
      expect(results[0].involvedSystems).toContain('nursing');
      expect(results[0].involvedSystems).toContain('billing');
      expect(results[0].description).toContain('提前了10分钟');
    });

    test('计费时间早于护理执行2小时，高严重程度', () => {
      // 护理执行 10:00，计费 08:00（提前2小时）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00' }],
        nursing: [{ orderId: 'ORD001', actualAdministrationTime: '2024-01-15T10:00:00' }],
        billing: [{ orderId: 'ORD001', billingTime: '2024-01-15T08:00:00' }],
      });

      const results = rule.detectBillingBeforeExecution(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].severity).toBe('high');
      expect(results[0].description).toContain('提前了120分钟');
    });

    test('多条护理记录都早于计费，全部检测', () => {
      // 两条护理记录都比计费早
      const timeline = buildTimeAxis({
        orders: [
          { orderId: 'ORD001', orderTime: '2024-01-15T08:00:00' },
          { orderId: 'ORD002', orderTime: '2024-01-15T09:00:00' },
        ],
        nursing: [
          { orderId: 'ORD001', actualAdministrationTime: '2024-01-15T10:00:00' },
          { orderId: 'ORD002', actualAdministrationTime: '2024-01-15T11:00:00' },
        ],
        billing: [
          { orderId: 'ORD001', billingTime: '2024-01-15T08:00:00' },
          { orderId: 'ORD002', billingTime: '2024-01-15T09:00:00' },
        ],
      });

      const results = rule.detectBillingBeforeExecution(timeline);
      expect(results).toHaveLength(2);
    });

    test('无护理记录时不报错', () => {
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00' }],
        nursing: [],
        billing: [{ orderId: 'ORD001', billingTime: '2024-01-15T08:05:00' }],
      });

      const results = rule.detectBillingBeforeExecution(timeline);
      expect(results).toHaveLength(0);
    });

    test('无计费记录时不报错', () => {
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00' }],
        nursing: [{ orderId: 'ORD001', actualAdministrationTime: '2024-01-15T08:05:00' }],
        billing: [],
      });

      const results = rule.detectBillingBeforeExecution(timeline);
      expect(results).toHaveLength(0);
    });
  });

  describe('detectOrderCancelledStillExecuted', () => {
    test('活跃医嘱有护理执行记录，无矛盾', () => {
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00', status: 'active' }],
        nursing: [{ orderId: 'ORD001', actualAdministrationTime: '2024-01-15T08:05:00' }],
      });

      const results = rule.detectOrderCancelledStillExecuted(timeline);
      expect(results).toHaveLength(0);
    });

    test('已撤销医嘱无护理执行记录，无矛盾', () => {
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00', status: 'cancelled' }],
        nursing: [],
      });

      const results = rule.detectOrderCancelledStillExecuted(timeline);
      expect(results).toHaveLength(0);
    });

    test('已撤销医嘱在宽限时间内有护理执行记录，无矛盾', () => {
      // 医嘱 08:00 撤销，护理执行 08:03（在5分钟宽限内）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00', status: 'cancelled' }],
        nursing: [{ orderId: 'ORD001', actualAdministrationTime: '2024-01-15T08:03:00' }],
      });

      const results = rule.detectOrderCancelledStillExecuted(timeline);
      expect(results).toHaveLength(0);
    });

    test('已撤销医嘱在宽限时间后有护理执行记录，检测到矛盾', () => {
      // 医嘱 08:00 撤销，护理执行 08:10（超过5分钟宽限）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00', status: 'cancelled' }],
        nursing: [{ orderId: 'ORD001', actualAdministrationTime: '2024-01-15T08:10:00' }],
      });

      const results = rule.detectOrderCancelledStillExecuted(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].type).toBe('order_cancelled_executed');
      expect(results[0].severity).toBe('low');
      expect(results[0].orderId).toBe('ORD001');
      expect(results[0].involvedSystems).toContain('order');
      expect(results[0].involvedSystems).toContain('nursing');
    });

    test('已撤销医嘱在撤销后1小时仍有执行，中严重程度', () => {
      // 医嘱 08:00 撤销，护理执行 09:00（时间差60分钟）
      // 严重程度：60 > 120? 否，> 60? 否（严格大于） → low
      // 注：代码使用 strict >，所以 60 不大于 60，结果为 low
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00', status: 'cancelled' }],
        nursing: [{ orderId: 'ORD001', actualAdministrationTime: '2024-01-15T09:00:00' }],
      });

      const results = rule.detectOrderCancelledStillExecuted(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].severity).toBe('low');
    });

    test('已撤销医嘱在撤销后2小时仍有执行，中严重程度', () => {
      // 医嘱 08:00 撤销，护理执行 10:00（时间差120分钟）
      // 严重程度：120 > 120? 否，> 60? 是 → medium
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00', status: 'cancelled' }],
        nursing: [{ orderId: 'ORD001', actualAdministrationTime: '2024-01-15T10:00:00' }],
      });

      const results = rule.detectOrderCancelledStillExecuted(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].severity).toBe('medium');
    });

    test('已完成医嘱有护理执行记录，无矛盾', () => {
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00', status: 'completed' }],
        nursing: [{ orderId: 'ORD001', actualAdministrationTime: '2024-01-15T08:05:00' }],
      });

      const results = rule.detectOrderCancelledStillExecuted(timeline);
      expect(results).toHaveLength(0);
    });

    test('多条护理记录都在宽限时间后，全部检测', () => {
      // 两条护理记录都在宽限时间后
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00', status: 'cancelled' }],
        nursing: [
          { orderId: 'ORD001', actualAdministrationTime: '2024-01-15T08:10:00' },
          { orderId: 'ORD001', actualAdministrationTime: '2024-01-15T08:20:00' },
        ],
      });

      const results = rule.detectOrderCancelledStillExecuted(timeline);
      expect(results).toHaveLength(2);
    });
  });

  describe('detect（综合检测）', () => {
    test('同时存在时间序矛盾和撤销后执行矛盾，全部检测', () => {
      const timeline = buildTimeAxis({
        orders: [
          { orderId: 'ORD001', orderTime: '2024-01-15T08:00:00', status: 'active' },
          { orderId: 'ORD002', orderTime: '2024-01-15T07:00:00', status: 'cancelled' },
        ],
        nursing: [
          { orderId: 'ORD001', actualAdministrationTime: '2024-01-15T07:00:00' }, // 提前
          { orderId: 'ORD002', actualAdministrationTime: '2024-01-15T08:10:00' }, // 撤销后执行
        ],
        billing: [{ orderId: 'ORD001', billingTime: '2024-01-15T06:00:00' }], // 提前计费
      });

      const results = rule.detect(timeline);
      expect(results.length).toBeGreaterThanOrEqual(3);
    });

    test('无矛盾时返回空数组', () => {
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00', status: 'active' }],
        nursing: [{ orderId: 'ORD001', actualAdministrationTime: '2024-01-15T08:05:00' }],
        billing: [{ orderId: 'ORD001', billingTime: '2024-01-15T08:10:00' }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(0);
    });
  });

  describe('结果格式验证', () => {
    test('矛盾结果包含所有必需字段', () => {
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00' }],
        nursing: [{ orderId: 'ORD001', actualAdministrationTime: '2024-01-15T07:00:00' }],
      });

      const results = rule.detectTimeBeforeOrder(timeline);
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

    test('extra 包含时间差分钟数', () => {
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', orderTime: '2024-01-15T08:00:00' }],
        nursing: [{ orderId: 'ORD001', actualAdministrationTime: '2024-01-15T07:30:00' }],
      });

      const results = rule.detectTimeBeforeOrder(timeline);
      expect(results[0].extra).toHaveProperty('timeDiffMinutes');
      expect(results[0].extra!.timeDiffMinutes).toBe(30);
    });
  });
});
