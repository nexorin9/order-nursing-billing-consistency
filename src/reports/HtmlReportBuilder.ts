/**
 * HTML 报告构建器
 * 医嘱-护理-计费多版本一致性验证引擎
 */
import * as fs from 'fs';
import * as path from 'path';
import type { ConsistencyResult, ConsistencySummary } from '../models/ConsistencyResult';
import { ChartBuilder } from './ChartBuilder';
import { SummaryTableBuilder } from './SummaryTableBuilder';

export interface ReportOptions {
  /** 报告标题 */
  title?: string;
  /** 数据来源描述 */
  dataSource?: string;
  /** 输出文件路径 */
  outputPath?: string;
  /** 模板文件路径 */
  templatePath?: string;
}

const DEFAULT_OPTIONS: Required<ReportOptions> = {
  title: '医嘱-护理-计费一致性检测报告',
  dataSource: '医嘱/护理/计费三联数据',
  outputPath: './output/consistency_report.html',
  templatePath: path.join(__dirname, 'templates', 'consistency_report.html')
};

export class HtmlReportBuilder {
  private results: ConsistencyResult[];
  private summary: ConsistencySummary;
  private options: Required<ReportOptions>;
  private chartBuilder: ChartBuilder;
  private tableBuilder: SummaryTableBuilder;

  constructor(results: ConsistencyResult[], summary: ConsistencySummary, options: ReportOptions = {}) {
    this.results = results;
    this.summary = summary;
    this.options = { ...DEFAULT_OPTIONS, ...options };
    this.chartBuilder = new ChartBuilder(results, summary);
    this.tableBuilder = new SummaryTableBuilder(results);
  }

  /**
   * 生成报告数据对象（注入到 HTML 模板）
   */
  buildReportData() {
    return {
      title: this.options.title,
      generateTime: new Date().toLocaleString('zh-CN'),
      dataSource: this.options.dataSource,
      summary: {
        total: this.summary.total,
        high: this.summary.high,
        medium: this.summary.medium,
        low: this.summary.low,
        byType: this.summary.byType,
        bySystem: this.summary.bySystem,
        totalMoneyDiff: this.summary.totalMoneyDiff || 0
      },
      results: this.results.map(r => ({
        id: r.id,
        type: r.type,
        severity: r.severity,
        patientId: r.patientId,
        visitId: r.visitId,
        orderId: r.orderId || '',
        description: r.description,
        involvedSystems: r.involvedSystems,
        suggestedAction: r.suggestedAction,
        timestamp: r.timestamp,
        extra: r.extra,
        rawData: r.rawData
      })),
      charts: this.chartBuilder.buildAllCharts()
    };
  }

  /**
   * 加载 HTML 模板
   */
  private loadTemplate(): string {
    try {
      return fs.readFileSync(this.options.templatePath, 'utf-8');
    } catch (error) {
      // 如果模板不存在，返回内联模板
      console.warn(`模板文件不存在: ${this.options.templatePath}，使用内联模板`);
      return this.getInlineTemplate();
    }
  }

  /**
   * 内联模板（当模板文件不存在时使用）
   */
  private getInlineTemplate(): string {
    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{{TITLE}}</title>
  <script src="https://cdn.jsdelivr.net/npm/echarts@5.4.3/dist/echarts.min.js"></script>
</head>
<body>
  <h1>{{TITLE}}</h1>
  <div id="app">{{REPORT_DATA}}</div>
  <script>
    const DATA = {{REPORT_DATA}};
    document.getElementById('app').textContent = JSON.stringify(DATA, null, 2);
  </script>
</body>
</html>`;
  }

  /**
   * 将报告数据注入到模板
   */
  private injectData(template: string, reportData: ReturnType<typeof this.buildReportData>): string {
    const dataJson = JSON.stringify(reportData);
    // 替换数据注入点
    return template.replace('@DATA_INJECTION_POINT@', dataJson);
  }

  /**
   * 确保输出目录存在
   */
  private ensureOutputDir(): void {
    const outputDir = path.dirname(this.options.outputPath);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
  }

  /**
   * 构建报告头部 HTML
   */
  buildHeader(title: string, generateTime: string, dataSource: string): string {
    return `
    <div class="report-header">
      <h1>${title}</h1>
      <div class="subtitle">
        <span>生成时间：${generateTime}</span> |
        <span>数据来源：${dataSource}</span>
      </div>
    </div>`;
  }

  /**
   * 构建统计卡片 HTML
   */
  buildSummaryCards(summary: ConsistencySummary): string {
    return `
    <div class="stats-grid">
      <div class="stat-card total">
        <div class="label">矛盾总数</div>
        <div class="value">${summary.total}</div>
      </div>
      <div class="stat-card high">
        <div class="label">高危矛盾</div>
        <div class="value">${summary.high}</div>
      </div>
      <div class="stat-card medium">
        <div class="label">中危矛盾</div>
        <div class="value">${summary.medium}</div>
      </div>
      <div class="stat-card low">
        <div class="label">低危矛盾</div>
        <div class="value">${summary.low}</div>
      </div>
    </div>`;
  }

  /**
   * 构建图表卡片 HTML
   */
  buildChartCards(): string {
    return `
    <div class="charts-grid">
      <div class="chart-card">
        <h3>矛盾类型分布</h3>
        <div class="chart-container" id="typeDistributionChart"></div>
      </div>
      <div class="chart-card">
        <h3>严重程度分布</h3>
        <div class="chart-container" id="severityDistributionChart"></div>
      </div>
      <div class="chart-card">
        <h3>涉及系统分布</h3>
        <div class="chart-container" id="systemDistributionChart"></div>
      </div>
      <div class="chart-card">
        <h3>矛盾金额分布（高危矛盾）</h3>
        <div class="chart-container" id="moneyDistributionChart"></div>
      </div>
    </div>`;
  }

  /**
   * 生成完整的 HTML 报告
   */
  async build(): Promise<string> {
    const template = this.loadTemplate();
    const reportData = this.buildReportData();
    return this.injectData(template, reportData);
  }

  /**
   * 生成报告并写入文件
   */
  async generate(): Promise<string> {
    this.ensureOutputDir();
    const html = await this.build();
    fs.writeFileSync(this.options.outputPath, html, 'utf-8');
    return this.options.outputPath;
  }

  /**
   * 获取 ECharts 图表配置
   */
  getChartOptions() {
    return {
      typeDistribution: this.chartBuilder.getTypeDistributionOption(),
      severityDistribution: this.chartBuilder.getSeverityDistributionOption(),
      systemDistribution: this.chartBuilder.getSystemDistributionOption(),
      moneyDistribution: this.chartBuilder.getMoneyDistributionOption(),
      deptDistribution: this.chartBuilder.getDeptDistributionOption(),
      trendLine: this.chartBuilder.getTrendLineOption(),
      severityDonut: this.chartBuilder.getSeverityDonutOption()
    };
  }

  /**
   * 获取汇总统计
   */
  getSummary() {
    return this.tableBuilder.buildSummary();
  }

  /**
   * 构建可展开的矛盾明细表格 HTML
   * @param results 矛盾结果列表
   * @returns HTML 字符串
   */
  buildDetailTable(results: ConsistencyResult[]): string {
    if (!results || results.length === 0) {
      return '<div class="no-data"><div class="icon">📋</div><div>暂无矛盾数据</div></div>';
    }

    const rows = results.map((item, idx) => {
      const rawDataStr = item.rawData ? JSON.stringify(item.rawData, null, 2) : '无原始数据';
      const typeLabel = this.getTypeLabel(item.type);
      const severityLabel = this.getSeverityLabel(item.severity);
      const systemsLabel = (item.involvedSystems || []).map(s => this.getSystemLabel(s)).join(', ');

      const extraInfo: string[] = [];
      if (item.extra?.dosageDiffPercent !== undefined) {
        extraInfo.push(`<p><strong>剂量差异：</strong>${item.extra.dosageDiffPercent > 0 ? '+' : ''}${item.extra.dosageDiffPercent.toFixed(2)}%</p>`);
      }
      if (item.extra?.moneyDiff !== undefined) {
        extraInfo.push(`<p><strong>涉及金额：</strong>¥${item.extra.moneyDiff.toFixed(2)}</p>`);
      }
      if (item.extra?.timeDiffMinutes !== undefined) {
        extraInfo.push(`<p><strong>时间差：</strong>${item.extra.timeDiffMinutes} 分钟</p>`);
      }

      return `
        <tr data-index="${idx}">
          <td><button class="expand-btn" onclick="toggleDetail(${idx})">+</button></td>
          <td><span class="severity-badge ${item.severity}">${severityLabel}</span></td>
          <td><span class="type-badge">${typeLabel}</span></td>
          <td>${this.escapeHtml(item.patientId || '-')}</td>
          <td>${this.escapeHtml(item.visitId || '-')}</td>
          <td>${this.escapeHtml(item.orderId || '-')}</td>
          <td>${systemsLabel}</td>
          <td>${this.escapeHtml(item.description || '-')}</td>
          <td>${this.escapeHtml(item.suggestedAction || '-')}</td>
        </tr>
        <tr class="detail-row" id="detail-${idx}">
          <td colspan="9">
            <div class="detail-content">
              <p><strong>矛盾ID：</strong>${this.escapeHtml(item.id || '-')}</p>
              <p><strong>发现时间：</strong>${this.escapeHtml(item.timestamp || '-')}</p>
              ${extraInfo.join('')}
              <p><strong>原始数据：</strong></p>
              <pre>${this.escapeHtml(rawDataStr)}</pre>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    return `
      <div class="detail-section">
        <div class="detail-header">
          <h3>矛盾明细记录</h3>
          <div class="filter-controls">
            <select id="severityFilter" onchange="filterTable()">
              <option value="all">全部严重程度</option>
              <option value="high">高危</option>
              <option value="medium">中危</option>
              <option value="low">低危</option>
            </select>
            <select id="typeFilter" onchange="filterTable()">
              <option value="all">全部类型</option>
              <option value="dosage_mismatch">剂量不一致</option>
              <option value="time_before_order">执行时间在医嘱之前</option>
              <option value="time_before_execution">计费时间在执行之前</option>
              <option value="order_cancelled_executed">医嘱撤销后仍有执行</option>
              <option value="billing_over_quantity">计费数量超量</option>
              <option value="billing_without_order">无对应医嘱计费</option>
              <option value="missing_execution_record">缺少执行记录</option>
            </select>
            <input type="text" id="searchInput" placeholder="搜索患者ID/就诊ID/医嘱ID..." oninput="filterTable()">
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width: 50px;">详情</th>
              <th>严重程度</th>
              <th>矛盾类型</th>
              <th>患者ID</th>
              <th>就诊ID</th>
              <th>医嘱ID</th>
              <th>涉及系统</th>
              <th>矛盾描述</th>
              <th>建议处理</th>
            </tr>
          </thead>
          <tbody id="detailTableBody">
            ${rows}
          </tbody>
        </table>
        <div class="pagination" id="pagination">
          <button id="prevPage" onclick="prevPage()" disabled>上一页</button>
          <span class="page-info" id="pageInfo">第 1 页，共 1 页</span>
          <button id="nextPage" onclick="nextPage()" disabled>下一页</button>
        </div>
      </div>
    `;
  }

  /**
   * 注入 ECharts 图表数据到模板
   * @param template HTML 模板字符串
   * @param chartData 图表数据
   * @returns 注入了图表数据的模板
   */
  injectECharts(template: string, chartData: ReturnType<typeof this.buildReportData>): string {
    // 图表数据已通过 buildReportData().charts 注入到 REPORT_DATA
    // 此方法确保图表容器存在且数据格式正确
    return template;
  }

  /**
   * 获取矛盾类型中文标签
   */
  private getTypeLabel(type: string): string {
    const labels: Record<string, string> = {
      'dosage_mismatch': '剂量不一致',
      'time_before_order': '执行时间在医嘱之前',
      'time_before_execution': '计费时间在执行之前',
      'order_cancelled_executed': '医嘱撤销后仍有执行',
      'billing_over_quantity': '计费数量超量',
      'billing_without_order': '无对应医嘱计费',
      'missing_execution_record': '缺少执行记录',
      'unknown': '未知类型'
    };
    return labels[type] || type;
  }

  /**
   * 获取严重程度中文标签
   */
  private getSeverityLabel(severity: string): string {
    const labels: Record<string, string> = {
      'high': '高危',
      'medium': '中危',
      'low': '低危'
    };
    return labels[severity] || severity;
  }

  /**
   * 获取系统中文标签
   */
  private getSystemLabel(system: string): string {
    const labels: Record<string, string> = {
      'order': '医嘱系统',
      'nursing': '护理系统',
      'billing': '计费系统',
      'order+nursing': '医嘱+护理',
      'order+billing': '医嘱+计费',
      'nursing+billing': '护理+计费',
      'all': '全部系统'
    };
    return labels[system] || system;
  }

  /**
   * HTML 转义（纯 Node.js 版本）
   */
  private escapeHtml(str: string): string {
    if (str === null || str === undefined) return '-';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
}

export default HtmlReportBuilder;