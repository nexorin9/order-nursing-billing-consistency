/**
 * 报告模块公开接口
 * 医嘱-护理-计费多版本一致性验证引擎
 */

export { HtmlReportBuilder } from './HtmlReportBuilder';
export type { ReportOptions } from './HtmlReportBuilder';

export { ChartBuilder } from './ChartBuilder';
export type { ChartData, ChartConfig } from './ChartBuilder';

export { SummaryTableBuilder } from './SummaryTableBuilder';
export type { TableRow, SummaryTableConfig } from './SummaryTableBuilder';
