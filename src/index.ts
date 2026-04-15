/**
 * 医嘱-护理-计费多版本一致性验证引擎
 * 主入口模块
 *
 * 以患者ID+就诊ID为锚点，对齐住院医嘱系统、护理系统、计费系统的记录，
 * 自动检测剂量差、时间序矛盾、计费与医嘱不符等矛盾，
 * 输出矛盾台账HTML报告和CSV明细
 */

// 直接从子模块重新导出，避免重复导出
export { ConsistencyChecker, runConsistencyCheck } from './engine/ConsistencyChecker';
export { SeverityClassifier } from './engine/SeverityClassifier';
export type { ConsistencyRule, ConsistencyCheckerConfig } from './engine/ConsistencyChecker';

export { VisitTimelineBuilder } from './timeline/VisitTimelineBuilder';
export type { TimeAxis, UnifiedTimePoint } from './timeline/TimeAxis';

export { DosageMismatchRule, TimeSequenceRule, BillingOrderMatchRule, MedicationConverter } from './rules';
export { TimeToleranceConfig } from './rules/TimeToleranceConfig';

export { HtmlReportBuilder } from './reports/HtmlReportBuilder';
export type { ReportOptions } from './reports/HtmlReportBuilder';
export { ChartBuilder } from './reports/ChartBuilder';
export { SummaryTableBuilder } from './reports/SummaryTableBuilder';

export {
  CsvExporter,
  DetailCsvExporter,
  SummaryCsvExporter,
  createDetailExporter,
  createSummaryExporter,
  exportDetailCsv,
  exportSummaryCsv,
} from './exports';
export type { ConsistencyResult as ExportResult, ConsistencySummary as ExportSummary } from './models/ConsistencyResult';

// 数据加载器工厂函数
export { createOrderLoader, createNursingLoader, createBillingLoader } from './loaders';

// 导入需要用到的类型
import type { OrderRecord } from './models/OrderRecord';
import type { NursingRecord } from './models/NursingRecord';
import type { BillingRecord } from './models/BillingRecord';
import type { ConsistencyResult, ConsistencySummary } from './models/ConsistencyResult';
import type { TimeAxis } from './timeline/TimeAxis';
import { VisitTimelineBuilder } from './timeline/VisitTimelineBuilder';
import { ConsistencyChecker } from './engine/ConsistencyChecker';
import { HtmlReportBuilder } from './reports/HtmlReportBuilder';
import { DetailCsvExporter } from './exports/DetailCsvExporter';
import * as fs from 'fs';
import * as path from 'path';

export interface ConsistencyCheckOptions {
  /** 最低严重程度过滤 */
  minSeverity?: 'high' | 'medium' | 'low';
  /** 是否启用剂量差异检测 */
  enableDosageMismatch?: boolean;
  /** 是否启用时间序矛盾检测 */
  enableTimeSequence?: boolean;
  /** 是否启用计费-医嘱匹配检测 */
  enableBillingOrderMatch?: boolean;
  /** 是否自动调整严重程度 */
  autoAdjustSeverity?: boolean;
}

export interface ConsistencyCheckInput {
  /** 医嘱记录 */
  orders: OrderRecord[];
  /** 护理记录 */
  nursing: NursingRecord[];
  /** 计费记录 */
  billing: BillingRecord[];
}

export interface ConsistencyCheckOutput {
  /** 矛盾结果列表 */
  results: ConsistencyResult[];
  /** 统计摘要 */
  summary: ConsistencySummary;
  /** 时间轴数据（用于调试） */
  timelines: TimeAxis[];
}

/**
 * 执行完整的一致性检测流程
 */
export async function runConsistencyCheckFlow(
  input: ConsistencyCheckInput,
  options: ConsistencyCheckOptions = {}
): Promise<ConsistencyCheckOutput> {
  // 阶段 1: 构建时间轴
  console.log('[阶段1/4] 构建时间轴...');
  const timelineBuilder = new VisitTimelineBuilder();
  const timelines = timelineBuilder.buildMultipleVisitTimelines(
    input.orders,
    input.nursing,
    input.billing
  );

  // 阶段 2: 执行一致性检测
  console.log('[阶段2/4] 执行一致性检测...');
  const checker = new ConsistencyChecker({
    minSeverity: options.minSeverity || 'low',
    enableDosageMismatch: options.enableDosageMismatch ?? true,
    enableTimeSequence: options.enableTimeSequence ?? true,
    enableBillingOrderMatch: options.enableBillingOrderMatch ?? true,
    autoAdjustSeverity: options.autoAdjustSeverity ?? true,
  });
  const results = checker.check(timelines);
  const summary = checker.generateSummary(results);

  return { results, summary, timelines };
}

/**
 * 生成 HTML 报告
 */
export async function generateHtmlReport(
  results: ConsistencyResult[],
  summary: ConsistencySummary,
  outputPath: string = './output/consistency_report.html'
): Promise<string> {
  console.log('[阶段3/4] 生成HTML报告...');

  const builder = new HtmlReportBuilder(results, summary, {
    outputPath,
  });

  const filePath = await builder.generate();
  return filePath;
}

/**
 * 导出 CSV 明细
 */
export async function exportResultsToCsv(
  results: ConsistencyResult[],
  outputPath: string = './output/consistency_details.csv'
): Promise<void> {
  console.log('[阶段3/4] 导出CSV明细...');
  const exporter = new DetailCsvExporter();
  await exporter.writeToFile(results, outputPath);
}

/**
 * 完整检测并生成报告流程
 */
export async function fullConsistencyCheck(
  input: ConsistencyCheckInput,
  outputDir: string = './output',
  options: ConsistencyCheckOptions & {
    format?: 'html' | 'csv' | 'both';
  } = {}
): Promise<ConsistencyCheckOutput & { reportPath?: string; csvPath?: string }> {
  // 确保输出目录存在
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // 执行检测
  const { results, summary, timelines } = await runConsistencyCheckFlow(input, options);

  let reportPath: string | undefined;
  let csvPath: string | undefined;

  const format = options.format || 'both';

  // 生成报告
  if (format === 'html' || format === 'both') {
    reportPath = await generateHtmlReport(
      results,
      summary,
      path.join(outputDir, 'consistency_report.html')
    );
  }

  if (format === 'csv' || format === 'both') {
    csvPath = path.join(outputDir, 'consistency_details.csv');
    await exportResultsToCsv(results, csvPath);
  }

  return { results, summary, timelines, reportPath, csvPath };
}
