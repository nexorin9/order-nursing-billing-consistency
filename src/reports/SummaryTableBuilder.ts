/**
 * 矛盾汇总表格构建器
 * 医嘱-护理-计费多版本一致性验证引擎
 */
import type { ConsistencyResult, ConsistencySummary } from '../models/ConsistencyResult';
import type { ConsistencyType, Severity, InvolvedSystem } from '../models/types';

export interface TableRow {
  id: string;
  severity: Severity;
  type: ConsistencyType;
  patientId: string;
  visitId: string;
  orderId?: string;
  involvedSystems: InvolvedSystem[];
  description: string;
  suggestedAction: string;
  timestamp: string;
  dosageDiffPercent?: number;
  moneyDiff?: number;
  timeDiffMinutes?: number;
}

export interface SummaryTableConfig {
  pageSize?: number;
  severityFilter?: Severity | 'all';
  typeFilter?: ConsistencyType | 'all';
  searchText?: string;
}

const TYPE_LABELS: Record<string, string> = {
  'dosage_mismatch': '剂量不一致',
  'time_before_order': '执行时间在医嘱之前',
  'time_before_execution': '计费时间在执行之前',
  'order_cancelled_executed': '医嘱撤销后仍有执行',
  'billing_over_quantity': '计费数量超量',
  'billing_without_order': '无对应医嘱计费',
  'missing_execution_record': '缺少执行记录',
  'unknown': '未知类型'
};

const SEVERITY_LABELS: Record<Severity, string> = {
  high: '高危',
  medium: '中危',
  low: '低危'
};

const SYSTEM_LABELS: Record<string, string> = {
  'order': '医嘱系统',
  'nursing': '护理系统',
  'billing': '计费系统',
  'order+nursing': '医嘱+护理',
  'order+billing': '医嘱+计费',
  'nursing+billing': '护理+计费',
  'all': '全部系统'
};

export class SummaryTableBuilder {
  private results: ConsistencyResult[];
  private config: Required<SummaryTableConfig>;

  constructor(results: ConsistencyResult[], config: SummaryTableConfig = {}) {
    this.results = results;
    this.config = {
      pageSize: config.pageSize ?? 20,
      severityFilter: config.severityFilter ?? 'all',
      typeFilter: config.typeFilter ?? 'all',
      searchText: config.searchText ?? ''
    };
  }

  /**
   * 过滤结果集
   */
  filter(): ConsistencyResult[] {
    return this.results.filter(item => {
      // 严重程度过滤
      if (this.config.severityFilter !== 'all' && item.severity !== this.config.severityFilter) {
        return false;
      }

      // 类型过滤
      if (this.config.typeFilter !== 'all' && item.type !== this.config.typeFilter) {
        return false;
      }

      // 搜索文本过滤
      if (this.config.searchText) {
        const searchLower = this.config.searchText.toLowerCase();
        const searchStr = `${item.patientId || ''}${item.visitId || ''}${item.orderId || ''}`.toLowerCase();
        if (!searchStr.includes(searchLower)) {
          return false;
        }
      }

      return true;
    });
  }

  /**
   * 将 ConsistencyResult 转换为 TableRow
   */
  toTableRow(result: ConsistencyResult): TableRow {
    return {
      id: result.id,
      severity: result.severity,
      type: result.type,
      patientId: result.patientId,
      visitId: result.visitId,
      orderId: result.orderId,
      involvedSystems: result.involvedSystems,
      description: result.description,
      suggestedAction: result.suggestedAction,
      timestamp: result.timestamp,
      dosageDiffPercent: result.extra?.dosageDiffPercent,
      moneyDiff: result.extra?.moneyDiff,
      timeDiffMinutes: result.extra?.timeDiffMinutes
    };
  }

  /**
   * 获取过滤后的表格行数据
   */
  getFilteredRows(): TableRow[] {
    return this.filter().map(r => this.toTableRow(r));
  }

  /**
   * 生成分页数据
   */
  getPage(page: number): { rows: TableRow[]; totalPages: number; total: number } {
    const filtered = this.filter();
    const total = filtered.length;
    const totalPages = Math.ceil(total / this.config.pageSize) || 1;
    const start = (page - 1) * this.config.pageSize;
    const end = start + this.config.pageSize;
    const pageData = filtered.slice(start, end).map(r => this.toTableRow(r));

    return { rows: pageData, totalPages, total };
  }

  /**
   * 生成汇总统计
   */
  buildSummary(): {
    byType: Record<string, number>;
    bySeverity: { high: number; medium: number; low: number };
    bySystem: Record<string, number>;
    totalMoneyDiff: number;
  } {
    const byType: Record<string, number> = {};
    const bySystem: Record<string, number> = {};
    let totalMoneyDiff = 0;
    let high = 0, medium = 0, low = 0;

    for (const result of this.results) {
      // 按类型统计
      byType[result.type] = (byType[result.type] || 0) + 1;

      // 按严重程度统计
      if (result.severity === 'high') high++;
      else if (result.severity === 'medium') medium++;
      else if (result.severity === 'low') low++;

      // 按系统统计
      for (const sys of result.involvedSystems) {
        bySystem[sys] = (bySystem[sys] || 0) + 1;
      }

      // 累计金额差异
      if (result.extra?.moneyDiff) {
        totalMoneyDiff += Math.abs(result.extra.moneyDiff);
      }
    }

    return {
      byType,
      bySeverity: { high, medium, low },
      bySystem,
      totalMoneyDiff
    };
  }

  /**
   * 获取类型标签
   */
  static getTypeLabel(type: string): string {
    return TYPE_LABELS[type] || type;
  }

  /**
   * 获取严重程度标签
   */
  static getSeverityLabel(severity: Severity): string {
    return SEVERITY_LABELS[severity] || severity;
  }

  /**
   * 获取系统标签
   */
  static getSystemLabel(system: string): string {
    return SYSTEM_LABELS[system] || system;
  }
}

export default SummaryTableBuilder;