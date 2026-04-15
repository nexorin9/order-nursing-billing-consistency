/**
 * 规则执行器
 * 统一调用多个规则并合并结果
 */
import type { ConsistencyResult } from '../models/ConsistencyResult';
import type { TimeAxis } from '../timeline/TimeAxis';
import type { ConsistencyRule } from './ConsistencyChecker';

/**
 * 规则执行器
 */
export class RuleExecutor {
  /**
   * 执行所有规则
   */
  static executeAll(rules: ConsistencyRule[], timelines: TimeAxis[]): ConsistencyResult[] {
    const allResults: ConsistencyResult[] = [];

    for (const timeline of timelines) {
      for (const rule of rules) {
        try {
          const results = rule.detect(timeline);
          allResults.push(...results);
        } catch (error) {
          console.error(`Rule ${rule.constructor.name} failed:`, error);
        }
      }
    }

    return allResults;
  }

  /**
   * 执行单个规则
   */
  static executeSingle(rule: ConsistencyRule, timeline: TimeAxis): ConsistencyResult[] {
    try {
      return rule.detect(timeline);
    } catch (error) {
      console.error(`Rule ${rule.constructor.name} failed:`, error);
      return [];
    }
  }

  /**
   * 按优先级合并重复结果
   * 同一 visitId+orderId+矛盾类型只保留高优先级
   */
  static deduplicateByPriority(results: ConsistencyResult[]): ConsistencyResult[] {
    const seen = new Map<string, ConsistencyResult>();
    const priorityMap: Record<string, number> = {
      'high': 3,
      'medium': 2,
      'low': 1,
    };

    for (const result of results) {
      const key = this.getResultKey(result);
      const existing = seen.get(key);

      if (!existing) {
        seen.set(key, result);
      } else {
        // 比较优先级，保留更高优先级的
        const existingPriority = priorityMap[existing.severity] ?? 0;
        const currentPriority = priorityMap[result.severity] ?? 0;

        if (currentPriority > existingPriority) {
          seen.set(key, result);
        }
      }
    }

    return Array.from(seen.values());
  }

  /**
   * 生成结果唯一标识键
   */
  private static getResultKey(result: ConsistencyResult): string {
    return `${result.visitId}|${result.orderId || 'no-order'}|${result.type}`;
  }
}