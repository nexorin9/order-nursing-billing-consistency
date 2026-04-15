/**
 * DosageMismatchRule 单元测试
 * 测试剂量差异检测规则：医嘱开具剂量与护理实际执行剂量的对比
 */
import { DosageMismatchRule, DosageMismatchRuleConfig } from '../DosageMismatchRule';
import type { TimeAxis, UnifiedTimePoint } from '../../timeline/TimeAxis';
import type { OrderRecord } from '../../models/OrderRecord';
import type { NursingRecord } from '../../models/NursingRecord';
import type { MedicationUnit } from '../../models/types';

/**
 * 构建测试用 TimeAxis 数据的辅助函数
 */
function buildTimeAxis(params: {
  patientId?: string;
  visitId?: string;
  orders?: Array<{
    orderId: string;
    dosage: number;
    unit: MedicationUnit;
    status?: 'active' | 'cancelled' | 'completed';
    remark?: string;
  }>;
  nursing?: Array<{
    orderId: string;
    actualDosage: number;
    actualUnit: MedicationUnit;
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
      dosage: o.dosage,
      unit: o.unit,
      administrationTime: '2024-01-15T08:00:00',
      frequency: 'qd',
      route: '静脉注射',
      doctorId: 'D001',
      orderTime: '2024-01-15T07:00:00',
      status: o.status ?? 'active',
      remark: o.remark,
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

  // 添加护理事件
  for (const n of (params.nursing ?? [])) {
    const nursingRecord: NursingRecord = {
      recordId: `NR_${n.orderId}`,
      patientId,
      visitId,
      orderId: n.orderId,
      medicationName: '测试药品',
      actualDosage: n.actualDosage,
      actualUnit: n.actualUnit,
      administrationTime: '2024-01-15T08:00:00',
      actualAdministrationTime: '2024-01-15T08:00:00',
      nurseId: 'N001',
      route: '静脉注射',
      status: '已执行',
    };
    events.push({
      time: '2024-01-15T08:00:00',
      timestamp: new Date('2024-01-15T08:00:00').getTime(),
      type: 'nursing',
      recordId: `NR_${n.orderId}`,
      visitId,
      patientId,
      rawRecord: nursingRecord as unknown as Record<string, unknown>,
    });
  }

  // 构建 ordersMap
  const ordersMap = new Map<string, UnifiedTimePoint[]>();
  const nursingMap = new Map<string, UnifiedTimePoint[]>();
  const billingMap = new Map<string, UnifiedTimePoint[]>();

  for (const e of events) {
    let key = e.recordId;
    if (e.type === 'nursing' && key.startsWith('NR_')) {
      key = key.substring(3);
    }

    if (!ordersMap.has(key)) {
      ordersMap.set(key, []);
    }
    ordersMap.get(key)!.push(e);
  }

  return {
    patientId,
    visitId,
    events,
    ordersMap,
    nursingMap,
    billingMap,
  };
}

describe('DosageMismatchRule', () => {
  let rule: DosageMismatchRule;

  beforeEach(() => {
    // 默认配置：10% 容差
    rule = new DosageMismatchRule({ dosageTolerancePercent: 10 });
  });

  describe('detect - 正常剂量（在容差范围内）', () => {
    test('剂量完全一致，无矛盾', () => {
      // 医嘱 100mg，护理执行 100mg
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 100, unit: 'mg' }],
        nursing: [{ orderId: 'ORD001', actualDosage: 100, actualUnit: 'mg' }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(0);
    });

    test('剂量差异在容差范围内（9%），无矛盾', () => {
      // 医嘱 100mg，护理执行 109mg（差异+9%）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 100, unit: 'mg' }],
        nursing: [{ orderId: 'ORD001', actualDosage: 109, actualUnit: 'mg' }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(0);
    });

    test('剂量差异刚好在容差边界（10%），无矛盾', () => {
      // 医嘱 100mg，护理执行 110mg（差异+10%，刚好在边界）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 100, unit: 'mg' }],
        nursing: [{ orderId: 'ORD001', actualDosage: 110, actualUnit: 'mg' }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(0);
    });

    test('不同单位但可换算后一致，无矛盾', () => {
      // 医嘱 0.1g，护理执行 100mg（归一化后都是 100mg）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 0.1, unit: 'g' }],
        nursing: [{ orderId: 'ORD001', actualDosage: 100, actualUnit: 'mg' }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(0);
    });
  });

  describe('detect - 超量给药（overdose）', () => {
    test('超量 15%，中严重程度', () => {
      // 医嘱 100mg，护理执行 115mg（差异+15%）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 100, unit: 'mg' }],
        nursing: [{ orderId: 'ORD001', actualDosage: 115, actualUnit: 'mg' }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].type).toBe('dosage_mismatch');
      expect(results[0].severity).toBe('medium');
      expect(results[0].orderId).toBe('ORD001');
      expect(results[0].description).toContain('超量');
      expect(results[0].description).toContain('15.0%');
    });

    test('超量 20%，中严重程度', () => {
      // 医嘱 100mg，护理执行 120mg（差异+20%）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 100, unit: 'mg' }],
        nursing: [{ orderId: 'ORD001', actualDosage: 120, actualUnit: 'mg' }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].severity).toBe('medium');
    });

    test('超量 30%，高严重程度', () => {
      // 医嘱 100mg，护理执行 130mg（差异+30%）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 100, unit: 'mg' }],
        nursing: [{ orderId: 'ORD001', actualDosage: 130, actualUnit: 'mg' }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].severity).toBe('high');
      expect(results[0].description).toContain('30.0%');
    });

    test('超量 50%，高严重程度', () => {
      // 医嘱 100mg，护理执行 150mg（差异+50%）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 100, unit: 'mg' }],
        nursing: [{ orderId: 'ORD001', actualDosage: 150, actualUnit: 'mg' }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].severity).toBe('high');
      expect(results[0].description).toContain('50.0%');
    });

    test('超量 12%，低严重程度（超过容差但未达到中危阈值）', () => {
      // 医嘱 100mg，护理执行 112mg（差异+12%）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 100, unit: 'mg' }],
        nursing: [{ orderId: 'ORD001', actualDosage: 112, actualUnit: 'mg' }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].severity).toBe('low');
    });

    test('不同单位超量检测：g vs mg 换算后超量', () => {
      // 医嘱 0.5g (=500mg)，护理执行 600mg（超量20%）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 0.5, unit: 'g' }],
        nursing: [{ orderId: 'ORD001', actualDosage: 600, actualUnit: 'mg' }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].severity).toBe('medium');
    });
  });

  describe('detect - 剂量不足（underdose）', () => {
    test('剂量不足 15%，中严重程度', () => {
      // 医嘱 100mg，护理执行 85mg（差异-15%）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 100, unit: 'mg' }],
        nursing: [{ orderId: 'ORD001', actualDosage: 85, actualUnit: 'mg' }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].type).toBe('dosage_mismatch');
      expect(results[0].severity).toBe('medium');
      expect(results[0].description).toContain('剂量不足');
      expect(results[0].description).toContain('15.0%');
    });

    test('剂量不足 20%，中严重程度', () => {
      // 医嘱 100mg，护理执行 80mg（差异-20%）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 100, unit: 'mg' }],
        nursing: [{ orderId: 'ORD001', actualDosage: 80, actualUnit: 'mg' }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].severity).toBe('medium');
    });

    test('剂量不足 30%，高严重程度', () => {
      // 医嘱 100mg，护理执行 70mg（差异-30%）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 100, unit: 'mg' }],
        nursing: [{ orderId: 'ORD001', actualDosage: 70, actualUnit: 'mg' }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].severity).toBe('high');
      expect(results[0].description).toContain('30.0%');
    });

    test('剂量不足 50%，高严重程度', () => {
      // 医嘱 100mg，护理执行 50mg（差异-50%）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 100, unit: 'mg' }],
        nursing: [{ orderId: 'ORD001', actualDosage: 50, actualUnit: 'mg' }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].severity).toBe('high');
      expect(results[0].description).toContain('50.0%');
    });

    test('剂量不足 12%，低严重程度', () => {
      // 医嘱 100mg，护理执行 88mg（差异-12%）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 100, unit: 'mg' }],
        nursing: [{ orderId: 'ORD001', actualDosage: 88, actualUnit: 'mg' }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].severity).toBe('low');
    });
  });

  describe('detect - 边界情况', () => {
    test('已取消的医嘱不检测剂量差异', () => {
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 100, unit: 'mg', status: 'cancelled' }],
        nursing: [{ orderId: 'ORD001', actualDosage: 200, actualUnit: 'mg' }], // 超量
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(0);
    });

    test('已完成医嘱仍检测剂量差异（用于事后质量回顾）', () => {
      // 注意：completed 状态的医嘱仍检测剂量差异，因为已完成不代表剂量一定正确
      // 只是 cancelled 状态的医嘱不检测（已撤销的医嘱继续执行才是问题）
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 100, unit: 'mg', status: 'completed' }],
        nursing: [{ orderId: 'ORD001', actualDosage: 200, actualUnit: 'mg' }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].severity).toBe('high');
    });

    test('无护理记录时不报错', () => {
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 100, unit: 'mg' }],
        nursing: [],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(0);
    });

    test('无医嘱记录时不报错', () => {
      const timeline = buildTimeAxis({
        orders: [],
        nursing: [{ orderId: 'ORD001', actualDosage: 100, actualUnit: 'mg' }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(0);
    });

    test('单位不可比较时不检测', () => {
      // 医嘱是片剂，护理记录是ml，单位不可比
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 1, unit: 'tablet' }],
        nursing: [{ orderId: 'ORD001', actualDosage: 5, actualUnit: 'ml' }],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(0);
    });

    test('多条护理记录都超量，全部检测', () => {
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 100, unit: 'mg' }],
        nursing: [
          { orderId: 'ORD001', actualDosage: 140, actualUnit: 'mg' }, // 超量40%
          { orderId: 'ORD001', actualDosage: 150, actualUnit: 'mg' }, // 超量50%
        ],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(2);
      expect(results[0].severity).toBe('high');
      expect(results[1].severity).toBe('high');
    });

    test('多条医嘱分别检测', () => {
      const timeline = buildTimeAxis({
        orders: [
          { orderId: 'ORD001', dosage: 100, unit: 'mg' },
          { orderId: 'ORD002', dosage: 50, unit: 'mg' },
        ],
        nursing: [
          { orderId: 'ORD001', actualDosage: 120, actualUnit: 'mg' }, // 超量20%
          { orderId: 'ORD002', actualDosage: 35, actualUnit: 'mg' }, // 不足30%
        ],
      });

      const results = rule.detect(timeline);
      expect(results).toHaveLength(2);
    });
  });

  describe('calculateDosageDiff', () => {
    test('计算超量差异百分比', () => {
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

      const nursing: NursingRecord = {
        recordId: 'NR001',
        patientId: 'P001',
        visitId: 'V001',
        orderId: 'ORD001',
        medicationName: '测试药品',
        actualDosage: 150,
        actualUnit: 'mg',
        administrationTime: '2024-01-15T08:00:00',
        actualAdministrationTime: '2024-01-15T08:00:00',
        nurseId: 'N001',
        route: '静脉注射',
        status: '已执行',
      };

      expect(rule.calculateDosageDiff(order, nursing)).toBe(50);
    });

    test('计算不足差异百分比', () => {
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

      const nursing: NursingRecord = {
        recordId: 'NR001',
        patientId: 'P001',
        visitId: 'V001',
        orderId: 'ORD001',
        medicationName: '测试药品',
        actualDosage: 80,
        actualUnit: 'mg',
        administrationTime: '2024-01-15T08:00:00',
        actualAdministrationTime: '2024-01-15T08:00:00',
        nurseId: 'N001',
        route: '静脉注射',
        status: '已执行',
      };

      expect(rule.calculateDosageDiff(order, nursing)).toBe(-20);
    });

    test('单位换算后计算差异', () => {
      const order: OrderRecord = {
        orderId: 'ORD001',
        patientId: 'P001',
        visitId: 'V001',
        medicationName: '测试药品',
        dosage: 0.1,
        unit: 'g', // 0.1g = 100mg
        administrationTime: '2024-01-15T08:00:00',
        frequency: 'qd',
        route: '静脉注射',
        doctorId: 'D001',
        orderTime: '2024-01-15T07:00:00',
      };

      const nursing: NursingRecord = {
        recordId: 'NR001',
        patientId: 'P001',
        visitId: 'V001',
        orderId: 'ORD001',
        medicationName: '测试药品',
        actualDosage: 100,
        actualUnit: 'mg', // 100mg
        administrationTime: '2024-01-15T08:00:00',
        actualAdministrationTime: '2024-01-15T08:00:00',
        nurseId: 'N001',
        route: '静脉注射',
        status: '已执行',
      };

      expect(rule.calculateDosageDiff(order, nursing)).toBe(0);
    });
  });

  describe('isWithinTolerance', () => {
    test('差异在容差范围内返回 true', () => {
      expect(rule.isWithinTolerance(0)).toBe(true);
      expect(rule.isWithinTolerance(5)).toBe(true);
      expect(rule.isWithinTolerance(10)).toBe(true);
      expect(rule.isWithinTolerance(-5)).toBe(true);
      expect(rule.isWithinTolerance(-10)).toBe(true);
    });

    test('差异超出容差范围返回 false', () => {
      expect(rule.isWithinTolerance(11)).toBe(false);
      expect(rule.isWithinTolerance(-11)).toBe(false);
      expect(rule.isWithinTolerance(50)).toBe(false);
      expect(rule.isWithinTolerance(-50)).toBe(false);
    });
  });

  describe('结果格式验证', () => {
    test('矛盾结果包含所有必需字段', () => {
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 100, unit: 'mg' }],
        nursing: [{ orderId: 'ORD001', actualDosage: 150, actualUnit: 'mg' }],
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

    test('extra 包含剂量差异百分比', () => {
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 100, unit: 'mg' }],
        nursing: [{ orderId: 'ORD001', actualDosage: 150, actualUnit: 'mg' }],
      });

      const results = rule.detect(timeline);
      expect(results[0].extra).toHaveProperty('dosageDiffPercent');
      expect(results[0].extra!.dosageDiffPercent).toBe(50);
    });

    test('involvedSystems 包含 order 和 nursing', () => {
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 100, unit: 'mg' }],
        nursing: [{ orderId: 'ORD001', actualDosage: 150, actualUnit: 'mg' }],
      });

      const results = rule.detect(timeline);
      expect(results[0].involvedSystems).toContain('order');
      expect(results[0].involvedSystems).toContain('nursing');
    });

    test('suggestedAction 根据方向不同而不同', () => {
      // 超量
      const overTimeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 100, unit: 'mg' }],
        nursing: [{ orderId: 'ORD001', actualDosage: 150, actualUnit: 'mg' }],
      });
      const overResults = rule.detect(overTimeline);
      expect(overResults[0].suggestedAction).toContain('过度给药');

      // 不足
      const underTimeline = buildTimeAxis({
        orders: [{ orderId: 'ORD002', dosage: 100, unit: 'mg' }],
        nursing: [{ orderId: 'ORD002', actualDosage: 70, actualUnit: 'mg' }],
      });
      const underResults = rule.detect(underTimeline);
      expect(underResults[0].suggestedAction).toContain('剂量不足');
    });
  });

  describe('自定义容差配置', () => {
    test('自定义 5% 容差，更严格', () => {
      const strictRule = new DosageMismatchRule({ dosageTolerancePercent: 5 });

      // 差异 7%，默认规则不检测，但严格规则检测到
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 100, unit: 'mg' }],
        nursing: [{ orderId: 'ORD001', actualDosage: 107, actualUnit: 'mg' }],
      });

      const results = strictRule.detect(timeline);
      expect(results).toHaveLength(1);
      expect(results[0].severity).toBe('low');
    });

    test('自定义 20% 容差，更宽松', () => {
      const looseRule = new DosageMismatchRule({ dosageTolerancePercent: 20 });

      // 差异 15%，默认规则检测到中危，但宽松规则不检测
      const timeline = buildTimeAxis({
        orders: [{ orderId: 'ORD001', dosage: 100, unit: 'mg' }],
        nursing: [{ orderId: 'ORD001', actualDosage: 115, actualUnit: 'mg' }],
      });

      const results = looseRule.detect(timeline);
      expect(results).toHaveLength(0);
    });
  });
});
