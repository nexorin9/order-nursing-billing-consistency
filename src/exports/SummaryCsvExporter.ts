/**
 * 矛盾汇总 CSV 导出器
 * 按矛盾类型统计数量
 */
import type { ConsistencyResult, ConsistencySummary } from '../models/ConsistencyResult';
import type { ConsistencyType, Severity, InvolvedSystem } from '../models/types';
import { CsvExporter } from './CsvExporter';

export interface SummaryRow {
  /** 分类维度 */
  category: string;
  /** 分类值 */
  value: string;
  /** 数量 */
  count: number;
  /** 占比 */
  percentage: string;
}

/**
 * 矛盾汇总 CSV 导出器
 */
export class SummaryCsvExporter extends CsvExporter {
  private summary: ConsistencySummary | null = null;

  /**
   * 设置汇总数据
   */
  setSummary(summary: ConsistencySummary): void {
    this.summary = summary;
  }

  /**
   * 导出汇总统计为 CSV
   */
  export(results: ConsistencyResult[]): string {
    const rows: string[] = [];

    if (this.options.includeHeader) {
      rows.push(['分类维度', '分类值', '数量', '占比'].map(h => this.escapeCell(h)).join(this.options.delimiter));
    }

    // 添加总体统计
    if (this.summary) {
      rows.push(...this.buildSummarySection());
    }

    // 添加按类型统计
    rows.push(...this.buildTypeSection(results));

    // 添加按严重程度统计
    rows.push(...this.buildSeveritySection(results));

    // 添加按涉及系统统计
    rows.push(...this.buildSystemSection(results));

    return rows.join('\n');
  }

  /**
   * 构建汇总部分
   */
  private buildSummarySection(): string[] {
    if (!this.summary) return [];
    const rows: string[] = [];
    const total = this.summary.total || 1; // 避免除零

    rows.push(this.formatRow('总体统计', '总矛盾数', this.summary.total, total));
    rows.push(this.formatRow('总体统计', '高危', this.summary.high, total));
    rows.push(this.formatRow('总体统计', '中危', this.summary.medium, total));
    rows.push(this.formatRow('总体统计', '低危', this.summary.low, total));

    if (this.summary.totalMoneyDiff !== undefined) {
      rows.push([this.escapeCell('总体统计'), this.escapeCell('涉及总金额'), this.escapeCell(this.summary.totalMoneyDiff.toFixed(2)), this.escapeCell('')].join(this.options.delimiter));
    }

    return rows;
  }

  /**
   * 构建按类型统计部分
   */
  private buildTypeSection(results: ConsistencyResult[]): string[] {
    const typeCount = this.countByField(results, 'type');
    const total = results.length || 1;
    const rows: string[] = [];

    rows.push([this.escapeCell(''), this.escapeCell(''), this.escapeCell(''), this.escapeCell('')].join(this.options.delimiter));
    rows.push([this.escapeCell('矛盾类型'), this.escapeCell(''), this.escapeCell(''), this.escapeCell('')].join(this.options.delimiter));

    for (const [type, count] of Object.entries(typeCount)) {
      rows.push(this.formatRow('矛盾类型', type, count, total));
    }

    return rows;
  }

  /**
   * 构建按严重程度统计部分
   */
  private buildSeveritySection(results: ConsistencyResult[]): string[] {
    const severityCount = this.countByField(results, 'severity');
    const total = results.length || 1;
    const rows: string[] = [];

    rows.push([this.escapeCell(''), this.escapeCell(''), this.escapeCell(''), this.escapeCell('')].join(this.options.delimiter));
    rows.push([this.escapeCell('严重程度'), this.escapeCell(''), this.escapeCell(''), this.escapeCell('')].join(this.options.delimiter));

    const severityOrder: Severity[] = ['high', 'medium', 'low'];
    for (const severity of severityOrder) {
      const count = severityCount[severity] || 0;
      rows.push(this.formatRow('严重程度', severity, count, total));
    }

    return rows;
  }

  /**
   * 构建按涉及系统统计部分
   */
  private buildSystemSection(results: ConsistencyResult[]): string[] {
    const systemCount: Record<string, number> = {};
    const total = results.length || 1;
    const rows: string[] = [];

    rows.push([this.escapeCell(''), this.escapeCell(''), this.escapeCell(''), this.escapeCell('')].join(this.options.delimiter));
    rows.push([this.escapeCell('涉及系统'), this.escapeCell(''), this.escapeCell(''), this.escapeCell('')].join(this.options.delimiter));

    for (const result of results) {
      for (const system of result.involvedSystems) {
        systemCount[system] = (systemCount[system] || 0) + 1;
      }
    }

    for (const [system, count] of Object.entries(systemCount)) {
      rows.push(this.formatRow('涉及系统', system, count, total));
    }

    return rows;
  }

  /**
   * 格式化汇总行
   */
  private formatRow(category: string, value: string, count: number, total: number): string {
    const percentage = ((count / total) * 100).toFixed(1) + '%';
    return [
      this.escapeCell(category),
      this.escapeCell(value),
      this.escapeCell(count),
      this.escapeCell(percentage),
    ].join(this.options.delimiter);
  }

  /**
   * 按字段计数
   */
  private countByField(results: ConsistencyResult[], field: 'type' | 'severity'): Record<string, number> {
    const count: Record<string, number> = {};
    for (const result of results) {
      const value = result[field];
      if (value) {
        count[value] = (count[value] || 0) + 1;
      }
    }
    return count;
  }

  protected getHeaders(): string[] {
    return ['分类维度', '分类值', '数量', '占比'];
  }

  protected resultToRow(result: ConsistencyResult): string[] {
    return ['', '', '', ''];
  }
}
