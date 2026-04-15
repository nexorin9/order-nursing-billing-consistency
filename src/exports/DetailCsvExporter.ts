/**
 * 矛盾明细 CSV 导出器
 * 导出所有矛盾记录的完整字段
 */
import type { ConsistencyResult } from '../models/ConsistencyResult';
import { CsvExporter } from './CsvExporter';

/**
 * 矛盾明细 CSV 导出器
 */
export class DetailCsvExporter extends CsvExporter {
  /**
   * 导出矛盾明细为 CSV
   */
  export(results: ConsistencyResult[]): string {
    return this.buildCsv(results);
  }

  /**
   * 获取 CSV 表头
   */
  protected getHeaders(): string[] {
    return [
      '矛盾ID',
      '矛盾类型',
      '严重程度',
      '患者ID',
      '就诊ID',
      '医嘱ID',
      '涉及系统',
      '矛盾描述',
      '建议处理方式',
      '发现时间',
      '剂量差异百分比',
      '涉及金额',
      '时间差(分钟)',
    ];
  }

  /**
   * 将单条记录转换为 CSV 行
   */
  protected resultToRow(result: ConsistencyResult): string[] {
    return [
      result.id,
      result.type,
      result.severity,
      result.patientId,
      result.visitId,
      result.orderId ?? '',
      result.involvedSystems.join('+'),
      result.description,
      result.suggestedAction,
      result.timestamp,
      result.extra?.dosageDiffPercent?.toString() ?? '',
      result.extra?.moneyDiff?.toString() ?? '',
      result.extra?.timeDiffMinutes?.toString() ?? '',
    ];
  }
}
