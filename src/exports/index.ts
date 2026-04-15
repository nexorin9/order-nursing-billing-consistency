/**
 * CSV 导出模块
 * 导出一致性检测结果为 CSV 格式
 */

export { CsvExporter, type CsvExporterOptions } from './CsvExporter';
export { DetailCsvExporter } from './DetailCsvExporter';
export { SummaryCsvExporter, type SummaryRow } from './SummaryCsvExporter';

import type { ConsistencyResult, ConsistencySummary } from '../models/ConsistencyResult';
import { DetailCsvExporter } from './DetailCsvExporter';
import { SummaryCsvExporter } from './SummaryCsvExporter';

/**
 * 创建明细 CSV 导出器
 */
export function createDetailExporter(): DetailCsvExporter {
  return new DetailCsvExporter();
}

/**
 * 创建汇总 CSV 导出器
 */
export function createSummaryExporter(): SummaryCsvExporter {
  return new SummaryCsvExporter();
}

/**
 * 导出矛盾明细为 CSV 字符串
 */
export function exportDetailCsv(results: ConsistencyResult[]): string {
  const exporter = new DetailCsvExporter();
  return exporter.export(results);
}

/**
 * 导出矛盾汇总为 CSV 字符串
 */
export function exportSummaryCsv(results: ConsistencyResult[], summary?: ConsistencySummary): string {
  const exporter = new SummaryCsvExporter();
  if (summary) {
    exporter.setSummary(summary);
  }
  return exporter.export(results);
}

/**
 * 将矛盾明细写入 CSV 文件
 */
export async function writeDetailCsvFile(results: ConsistencyResult[], filePath: string): Promise<void> {
  const exporter = new DetailCsvExporter();
  await exporter.writeToFile(results, filePath);
}

/**
 * 将矛盾汇总写入 CSV 文件
 */
export async function writeSummaryCsvFile(results: ConsistencyResult[], filePath: string, summary?: ConsistencySummary): Promise<void> {
  const exporter = new SummaryCsvExporter();
  if (summary) {
    exporter.setSummary(summary);
  }
  await exporter.writeToFile(results, filePath);
}
