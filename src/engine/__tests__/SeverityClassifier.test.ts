/**
 * 严重程度分类器单元测试
 */
import { SeverityClassifier } from '../SeverityClassifier';
import type { ConsistencyResult } from '../../models/ConsistencyResult';

describe('SeverityClassifier', () => {
  describe('classify()', () => {
    it('应将 order_cancelled_executed 类型标记为高危', () => {
      const result = createMockResult('order_cancelled_executed', 'medium');
      expect(SeverityClassifier.classify(result)).toBe('high');
    });

    it('应将 billing_over_quantity 类型标记为中危', () => {
      const result = createMockResult('billing_over_quantity', 'medium');
      expect(SeverityClassifier.classify(result)).toBe('medium');
    });

    it('应将 billing_without_order 类型标记为中危', () => {
      const result = createMockResult('billing_without_order', 'medium');
      expect(SeverityClassifier.classify(result)).toBe('medium');
    });

    it('应将 dosage_mismatch 类型标记为中危（默认）', () => {
      const result = createMockResult('dosage_mismatch', 'medium');
      expect(SeverityClassifier.classify(result)).toBe('medium');
    });

    it('应将 time_before_order 类型标记为中危（默认）', () => {
      const result = createMockResult('time_before_order', 'medium');
      expect(SeverityClassifier.classify(result)).toBe('medium');
    });

    it('应将 time_before_execution 类型标记为中危（默认）', () => {
      const result = createMockResult('time_before_execution', 'medium');
      expect(SeverityClassifier.classify(result)).toBe('medium');
    });

    it('应将未知类型标记为中危（默认）', () => {
      const result = createMockResult('unknown_type' as any, 'medium');
      expect(SeverityClassifier.classify(result)).toBe('medium');
    });
  });

  describe('adjustByAmount()', () => {
    it('金额差异超过500元应升一级严重程度', () => {
      const resultLow = createMockResult('dosage_mismatch', 'low', { moneyDiff: 600 });
      expect(SeverityClassifier.adjustByAmount(resultLow)).toBe('medium');

      const resultMedium = createMockResult('dosage_mismatch', 'medium', { moneyDiff: 600 });
      expect(SeverityClassifier.adjustByAmount(resultMedium)).toBe('high');
    });

    it('金额差异等于或超过500元应升一级（阈值包含）', () => {
      const result = createMockResult('dosage_mismatch', 'low', { moneyDiff: 500 });
      expect(SeverityClassifier.adjustByAmount(result)).toBe('medium');
    });

    it('金额差异小于500元不应升一级', () => {
      const result = createMockResult('dosage_mismatch', 'low', { moneyDiff: 400 });
      expect(SeverityClassifier.adjustByAmount(result)).toBe('low');
    });

    it('高危结果金额超过阈值不再升级', () => {
      const result = createMockResult('order_cancelled_executed', 'high', { moneyDiff: 1000 });
      expect(SeverityClassifier.adjustByAmount(result)).toBe('high');
    });

    it('无金额差异信息时应保持原级别', () => {
      const result = createMockResult('dosage_mismatch', 'low', {});
      expect(SeverityClassifier.adjustByAmount(result)).toBe('low');
    });

    it('负金额差异（退款）超过阈值也应升一级', () => {
      const result = createMockResult('dosage_mismatch', 'low', { moneyDiff: -600 });
      expect(SeverityClassifier.adjustByAmount(result)).toBe('medium');
    });
  });

  describe('adjustByTime()', () => {
    it('时间差异超过2小时应升一级严重程度', () => {
      const resultLow = createMockResult('time_before_order', 'low', { timeDiffMinutes: 150 }); // 2.5小时
      expect(SeverityClassifier.adjustByTime(resultLow)).toBe('medium');

      const resultMedium = createMockResult('time_before_order', 'medium', { timeDiffMinutes: 150 });
      expect(SeverityClassifier.adjustByTime(resultMedium)).toBe('high');
    });

    it('时间差异等于或超过2小时应升一级（阈值包含）', () => {
      const result = createMockResult('time_before_order', 'low', { timeDiffMinutes: 120 }); // 2小时
      expect(SeverityClassifier.adjustByTime(result)).toBe('medium');
    });

    it('时间差异小于2小时不应升一级', () => {
      const result = createMockResult('time_before_order', 'low', { timeDiffMinutes: 100 }); // 约1.67小时
      expect(SeverityClassifier.adjustByTime(result)).toBe('low');
    });

    it('高危结果时间超过阈值不再升级', () => {
      const result = createMockResult('order_cancelled_executed', 'high', { timeDiffMinutes: 300 });
      expect(SeverityClassifier.adjustByTime(result)).toBe('high');
    });

    it('无时间差异信息时应保持原级别', () => {
      const result = createMockResult('dosage_mismatch', 'low', {});
      expect(SeverityClassifier.adjustByTime(result)).toBe('low');
    });

    it('负时间差异（反向时间）超过阈值也应升一级', () => {
      const result = createMockResult('time_before_order', 'low', { timeDiffMinutes: -150 });
      expect(SeverityClassifier.adjustByTime(result)).toBe('medium');
    });
  });

  describe('getOverallSeverity()', () => {
    it('order_cancelled_executed 类型配合高金额差异应返回高危', () => {
      const result = createMockResult('order_cancelled_executed', 'high', {
        moneyDiff: 600,
        timeDiffMinutes: 150,
      });
      expect(SeverityClassifier.getOverallSeverity(result)).toBe('high');
    });

    it('dosage_mismatch 类型无额外信息应返回中危', () => {
      const result = createMockResult('dosage_mismatch', 'medium', {});
      expect(SeverityClassifier.getOverallSeverity(result)).toBe('medium');
    });

    it('dosage_mismatch 类型配合小金额差异仍应返回中危（classify默认中危）', () => {
      // classify('dosage_mismatch') 返回 'medium'，adjustByAmount 金额<500不升级
      const result = createMockResult('dosage_mismatch', 'medium', { moneyDiff: 100 });
      expect(SeverityClassifier.getOverallSeverity(result)).toBe('medium');
    });

    it('time_before_order 类型配合大时间差异应升为高危', () => {
      const result = createMockResult('time_before_order', 'medium', { timeDiffMinutes: 180 });
      expect(SeverityClassifier.getOverallSeverity(result)).toBe('high');
    });

    it('billing_over_quantity 类型配合大金额差异应升为高危', () => {
      const result = createMockResult('billing_over_quantity', 'medium', { moneyDiff: 800 });
      expect(SeverityClassifier.getOverallSeverity(result)).toBe('high');
    });

    it('中危类型同时满足金额和时间阈值应升至高危', () => {
      // classify('dosage_mismatch') 返回 'medium'
      // 金额>=500 升一级: medium -> high
      // 时间>=120分钟 升一级: high -> high (最高级不再升)
      const result = createMockResult('dosage_mismatch', 'medium', {
        moneyDiff: 600,
        timeDiffMinutes: 150,
      });
      expect(SeverityClassifier.getOverallSeverity(result)).toBe('high');
    });

    it('中危类型同时满足金额和时间阈值应升至高危（反向时间差）', () => {
      const result = createMockResult('dosage_mismatch', 'medium', {
        moneyDiff: 600,
        timeDiffMinutes: -150, // 负数时间差（绝对值超过阈值也触发）
      });
      expect(SeverityClassifier.getOverallSeverity(result)).toBe('high');
    });

    it('复杂场景：中危类型仅满足时间阈值应升至高危', () => {
      const result = createMockResult('dosage_mismatch', 'medium', { timeDiffMinutes: 150 });
      expect(SeverityClassifier.getOverallSeverity(result)).toBe('high');
    });
  });
});

/**
 * 创建模拟的一致性结果
 */
function createMockResult(
  type: string,
  severity: string,
  extra: Record<string, any> = {}
): ConsistencyResult {
  return {
    id: `test-${Math.random().toString(36).substr(2, 9)}`,
    type: type as any,
    severity: severity as any,
    patientId: 'P001',
    visitId: 'V001',
    orderId: 'O001',
    description: 'Test description',
    involvedSystems: ['order', 'nursing'],
    suggestedAction: 'Test action',
    timestamp: new Date().toISOString(),
    extra,
  };
}
