/**
 * 一致性检测主引擎
 * 整合时间轴数据与规则，运行所有一致性检测规则，收集结果
 */
import type { ConsistencyResult, ConsistencySummary } from '../models/ConsistencyResult';
import type { TimeAxis } from '../timeline/TimeAxis';
import type { Severity } from '../models/types';
import { DosageMismatchRule } from '../rules/DosageMismatchRule';
import { TimeSequenceRule } from '../rules/TimeSequenceRule';
import { BillingOrderMatchRule } from '../rules/BillingOrderMatchRule';
import { RuleExecutor } from './RuleExecutor';
import { SeverityClassifier } from './SeverityClassifier';

/**
 * 规则接口
 */
export interface ConsistencyRule {
  detect(timeline: TimeAxis): ConsistencyResult[];
}

/**
 * 一致性检测引擎配置
 */
export interface ConsistencyCheckerConfig {
  /** 是否启用剂量差异检测 */
  enableDosageMismatch: boolean;
  /** 是否启用时间序矛盾检测 */
  enableTimeSequence: boolean;
  /** 是否启用计费-医嘱匹配检测 */
  enableBillingOrderMatch: boolean;
  /** 最低严重程度过滤（低于此等级的将被过滤） */
  minSeverity: Severity;
  /** 是否自动调整严重程度 */
  autoAdjustSeverity: boolean;
}

/**
 * 默认配置
 */
const DEFAULT_CONFIG: ConsistencyCheckerConfig = {
  enableDosageMismatch: true,
  enableTimeSequence: true,
  enableBillingOrderMatch: true,
  minSeverity: 'low',
  autoAdjustSeverity: true,
};

/**
 * 一致性检测主引擎
 */
export class ConsistencyChecker {
  private config: ConsistencyCheckerConfig;
  private rules: ConsistencyRule[];

  constructor(config?: Partial<ConsistencyCheckerConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.rules = this.buildRules();
  }

  /**
   * 构建规则列表
   */
  private buildRules(): ConsistencyRule[] {
    const rules: ConsistencyRule[] = [];

    if (this.config.enableDosageMismatch) {
      rules.push(new DosageMismatchRule());
    }

    if (this.config.enableTimeSequence) {
      rules.push(new TimeSequenceRule());
    }

    if (this.config.enableBillingOrderMatch) {
      rules.push(new BillingOrderMatchRule());
    }

    return rules;
  }

  /**
   * 执行一致性检测
   */
  check(timelines: TimeAxis[]): ConsistencyResult[] {
    // 执行所有规则
    let results = RuleExecutor.executeAll(this.rules, timelines);

    // 自动调整严重程度
    if (this.config.autoAdjustSeverity) {
      results = results.map(r => ({
        ...r,
        severity: SeverityClassifier.getOverallSeverity(r),
      }));
    }

    // 去重
    results = RuleExecutor.deduplicateByPriority(results);

    // 按严重程度过滤
    if (this.config.minSeverity) {
      results = this.filterBySeverity(results, this.config.minSeverity);
    }

    return results;
  }

  /**
   * 按最低严重程度过滤
   */
  private filterBySeverity(results: ConsistencyResult[], minSeverity: Severity): ConsistencyResult[] {
    const severityOrder: Severity[] = ['low', 'medium', 'high'];
    const minIndex = severityOrder.indexOf(minSeverity);

    return results.filter(r => {
      const resultIndex = severityOrder.indexOf(r.severity);
      return resultIndex >= minIndex;
    });
  }

  /**
   * 生成检测统计摘要
   */
  generateSummary(results: ConsistencyResult[]): ConsistencySummary {
    const summary: ConsistencySummary = {
      total: results.length,
      high: 0,
      medium: 0,
      low: 0,
      byType: {} as Record<string, number>,
      bySystem: {} as Record<string, number>,
      totalMoneyDiff: 0,
    };

    for (const result of results) {
      // 按严重程度统计
      switch (result.severity) {
        case 'high':
          summary.high++;
          break;
        case 'medium':
          summary.medium++;
          break;
        case 'low':
          summary.low++;
          break;
      }

      // 按类型统计
      summary.byType[result.type] = (summary.byType[result.type] || 0) + 1;

      // 按系统统计
      for (const system of result.involvedSystems) {
        summary.bySystem[system] = (summary.bySystem[system] || 0) + 1;
      }

      // 累加金额差异
      if (result.extra?.moneyDiff) {
        summary.totalMoneyDiff = (summary.totalMoneyDiff || 0) + result.extra.moneyDiff;
      }
    }

    return summary;
  }

  /**
   * 获取规则列表（用于调试）
   */
  getRules(): ConsistencyRule[] {
    return this.rules;
  }
}

/**
 * 便捷函数：执行一致性检测
 */
export function runConsistencyCheck(timelines: TimeAxis[]): ConsistencyResult[] {
  const checker = new ConsistencyChecker();
  return checker.check(timelines);
}