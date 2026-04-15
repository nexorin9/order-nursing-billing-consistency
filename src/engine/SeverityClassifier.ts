/**
 * 严重程度分类器
 * 根据矛盾类型、涉及金额、时间差自动分类为高危/中危/低危
 */
import type { ConsistencyResult } from '../models/ConsistencyResult';
import type { ConsistencyType, Severity } from '../models/types';
import { SEVERITY_THRESHOLDS } from '../rules/TimeToleranceConfig';

/**
 * 严重程度分类器
 */
export class SeverityClassifier {
  /**
   * 根据矛盾类型判断默认严重程度
   */
  static classify(result: ConsistencyResult): Severity {
    const type = result.type;

    // 高危类型
    if (type === 'order_cancelled_executed') {
      return 'high';
    }

    // 中危类型
    if (type === 'billing_over_quantity' || type === 'billing_without_order') {
      return 'medium';
    }

    // 默认中危（dosage_mismatch、time_before_order、time_before_execution 由规则自行判断）
    return 'medium';
  }

  /**
   * 根据计费差异金额调整严重程度
   * 超过阈值升一级
   */
  static adjustByAmount(result: ConsistencyResult): Severity {
    const moneyDiff = result.extra?.moneyDiff ?? 0;

    if (Math.abs(moneyDiff) >= SEVERITY_THRESHOLDS.MONEY_DIFF_THRESHOLD) {
      return this.elevateSeverity(result.severity);
    }

    return result.severity;
  }

  /**
   * 根据时间差异调整严重程度
   * 超过阈值升一级
   */
  static adjustByTime(result: ConsistencyResult): Severity {
    const timeDiffMinutes = result.extra?.timeDiffMinutes ?? 0;
    const timeDiffHours = timeDiffMinutes / 60;

    if (Math.abs(timeDiffHours) >= SEVERITY_THRESHOLDS.TIME_DIFF_THRESHOLD_HOURS) {
      return this.elevateSeverity(result.severity);
    }

    return result.severity;
  }

  /**
   * 提升一级严重程度
   */
  private static elevateSeverity(current: Severity): Severity {
    switch (current) {
      case 'low':
        return 'medium';
      case 'medium':
        return 'high';
      case 'high':
        return 'high'; // 已是最高，不再升
      default:
        return 'medium';
    }
  }

  /**
   * 综合判断最终严重程度
   * 考虑矛盾类型、金额差异、时间差异
   */
  static getOverallSeverity(result: ConsistencyResult): Severity {
    let severity = this.classify(result);
    severity = this.adjustByAmount({ ...result, severity });
    severity = this.adjustByTime({ ...result, severity });
    return severity;
  }
}