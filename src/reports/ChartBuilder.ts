/**
 * ECharts 图表构建器
 * 医嘱-护理-计费多版本一致性验证引擎
 */
import type { ConsistencyResult, ConsistencySummary } from '../models/ConsistencyResult';
import type { ConsistencyType, Severity, InvolvedSystem } from '../models/types';

export interface ChartData {
  typeDistribution: { name: string; value: number }[];
  severityDistribution: { name: string; value: number; itemStyle: { color: string } }[];
  systemDistribution: { name: string; value: number }[];
  moneyDistribution: { name: string; value: number }[];
  deptDistribution: { name: string; value: number }[];
  trendData: { date: string; count: number }[];
}

export interface ChartConfig {
  width?: number;
  height?: number;
}

/**
 * 矛盾类型中文标签映射
 */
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

/**
 * 严重程度中文标签和颜色映射
 */
const SEVERITY_CONFIG: Record<Severity, { label: string; color: string }> = {
  high: { label: '高危', color: '#ff4d4f' },
  medium: { label: '中危', color: '#faad14' },
  low: { label: '低危', color: '#52c41a' }
};

/**
 * 涉及系统中文标签映射
 */
const SYSTEM_LABELS: Record<string, string> = {
  'order': '医嘱系统',
  'nursing': '护理系统',
  'billing': '计费系统',
  'order+nursing': '医嘱+护理',
  'order+billing': '医嘱+计费',
  'nursing+billing': '护理+计费',
  'all': '全部系统'
};

export class ChartBuilder {
  private results: ConsistencyResult[];
  private summary: ConsistencySummary;

  constructor(results: ConsistencyResult[], summary: ConsistencySummary) {
    this.results = results;
    this.summary = summary;
  }

  /**
   * 构建矛盾类型分布饼图数据
   */
  buildTypeDistributionPie(): { name: string; value: number }[] {
    const byType = this.summary.byType || {};
    return Object.entries(byType)
      .filter(([, value]) => value > 0)
      .map(([key, value]) => ({
        name: TYPE_LABELS[key] || key,
        value: value
      }));
  }

  /**
   * 构建严重程度分布柱状图数据
   */
  buildSeverityBar(): { name: string; value: number; itemStyle: { color: string } }[] {
    const { high = 0, medium = 0, low = 0 } = this.summary;
    return [
      { name: SEVERITY_CONFIG.high.label, value: high, itemStyle: { color: SEVERITY_CONFIG.high.color } },
      { name: SEVERITY_CONFIG.medium.label, value: medium, itemStyle: { color: SEVERITY_CONFIG.medium.color } },
      { name: SEVERITY_CONFIG.low.label, value: low, itemStyle: { color: SEVERITY_CONFIG.low.color } }
    ];
  }

  /**
   * 构建涉及系统分布饼图数据
   */
  buildSystemPie(): { name: string; value: number }[] {
    const bySystem = this.summary.bySystem || {};
    return Object.entries(bySystem)
      .filter(([, value]) => value > 0)
      .map(([key, value]) => ({
        name: SYSTEM_LABELS[key] || key,
        value: value
      }));
  }

  /**
   * 构建高危矛盾金额分布数据
   */
  buildMoneyDistribution(): { name: string; value: number }[] {
    const highResults = this.results.filter(r => r.severity === 'high' && r.extra?.moneyDiff);
    return highResults.map(r => ({
      name: `患者${r.patientId}-${r.visitId}`,
      value: Math.abs(r.extra!.moneyDiff!)
    }));
  }

  /**
   * 构建科室矛盾分布柱状图数据
   * 按就诊ID所属科室归类矛盾（dept字段或从visitId提取）
   */
  buildDeptBarChart(): { name: string; value: number; itemStyle: { color: string } }[] {
    const deptMap = new Map<string, number>();
    const deptColors = ['#1890ff', '#52c41a', '#faad14', '#ff4d4f', '#722ed1', '#13c2c2', '#eb2f96', '#fa8c16'];

    for (const result of this.results) {
      // 优先使用 dept 字段，否则从 visitId 提取科室编码
      const dept = (result as any).dept || this.extractDeptFromVisitId(result.visitId);
      deptMap.set(dept, (deptMap.get(dept) || 0) + 1);
    }

    let colorIndex = 0;
    return Array.from(deptMap.entries())
      .filter(([, value]) => value > 0)
      .map(([name, value]) => ({
        name,
        value,
        itemStyle: { color: deptColors[colorIndex++ % deptColors.length] }
      }))
      .sort((a, b) => b.value - a.value);
  }

  /**
   * 从就诊ID提取科室编码
   * 假设 visitId 格式包含科室信息，如 "V20240101-DEPT01-001"
   */
  private extractDeptFromVisitId(visitId: string): string {
    if (!visitId) return '未知科室';
    // 尝试从 visitId 中提取科室信息
    const match = visitId.match(/-([A-Z]+\d+)-/i) || visitId.match(/(DEPT|科室)[_-]?(\w+)/i);
    if (match) {
      return match[2] || match[1] || '科室';
    }
    // 如果无法提取，使用就诊ID前缀作为科室标识
    const prefix = visitId.split('-')[1] || visitId.substring(0, 4);
    return prefix ? `科室-${prefix}` : '未知科室';
  }

  /**
   * 构建矛盾趋势折线图数据（按日期聚合）
   */
  buildTrendLine(): { date: string; count: number }[] {
    const dateMap = new Map<string, number>();

    for (const result of this.results) {
      if (result.timestamp) {
        // 提取日期部分（YYYY-MM-DD）
        const date = result.timestamp.substring(0, 10);
        dateMap.set(date, (dateMap.get(date) || 0) + 1);
      }
    }

    // 按日期排序
    return Array.from(dateMap.entries())
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  /**
   * 构建严重程度环形图数据
   */
  buildSeverityDonut(): { name: string; value: number; itemStyle: { color: string } }[] {
    const { high = 0, medium = 0, low = 0 } = this.summary;
    return [
      { name: SEVERITY_CONFIG.high.label, value: high, itemStyle: { color: SEVERITY_CONFIG.high.color } },
      { name: SEVERITY_CONFIG.medium.label, value: medium, itemStyle: { color: SEVERITY_CONFIG.medium.color } },
      { name: SEVERITY_CONFIG.low.label, value: low, itemStyle: { color: SEVERITY_CONFIG.low.color } }
    ];
  }

  /**
   * 生成完整的图表数据对象
   */
  buildAllCharts(): ChartData {
    return {
      typeDistribution: this.buildTypeDistributionPie(),
      severityDistribution: this.buildSeverityBar(),
      systemDistribution: this.buildSystemPie(),
      moneyDistribution: this.buildMoneyDistribution(),
      deptDistribution: this.buildDeptBarChart(),
      trendData: this.buildTrendLine()
    };
  }

  /**
   * 生成 ECharts 配置（矛盾类型分布饼图）
   */
  getTypeDistributionOption() {
    const data = this.buildTypeDistributionPie();
    return {
      tooltip: {
        trigger: 'item',
        formatter: '{b}: {c} ({d}%)'
      },
      legend: {
        orient: 'vertical',
        left: 'left',
        top: 'center',
        textStyle: { fontSize: 12 }
      },
      series: [{
        type: 'pie',
        radius: ['40%', '70%'],
        avoidLabelOverlap: false,
        itemStyle: {
          borderRadius: 10,
          borderColor: '#fff',
          borderWidth: 2
        },
        label: {
          show: true,
          formatter: '{b}: {c}'
        },
        data: data.length > 0 ? data : [{ name: '无数据', value: 0 }]
      }]
    };
  }

  /**
   * 生成 ECharts 配置（严重程度分布柱状图）
   */
  getSeverityDistributionOption() {
    const data = this.buildSeverityBar();
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' }
      },
      xAxis: {
        type: 'category',
        data: ['高危', '中危', '低危'],
        axisLabel: { fontSize: 12 }
      },
      yAxis: {
        type: 'value',
        name: '数量'
      },
      series: [{
        type: 'bar',
        data: data,
        barWidth: '50%',
        label: { show: true, position: 'top' }
      }]
    };
  }

  /**
   * 生成 ECharts 配置（涉及系统分布饼图）
   */
  getSystemDistributionOption() {
    const data = this.buildSystemPie();
    return {
      tooltip: {
        trigger: 'item',
        formatter: '{b}: {c} ({d}%)'
      },
      legend: {
        orient: 'vertical',
        right: 'right',
        top: 'center',
        textStyle: { fontSize: 12 }
      },
      series: [{
        type: 'pie',
        radius: ['40%', '70%'],
        center: ['40%', '50%'],
        data: data.length > 0 ? data : [{ name: '无数据', value: 0 }]
      }]
    };
  }

  /**
   * 生成 ECharts 配置（金额分布柱状图）
   */
  getMoneyDistributionOption() {
    const data = this.buildMoneyDistribution();
    const option: Record<string, unknown> = {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: '{b}: ¥{c}'
      },
      xAxis: {
        type: 'category',
        data: data.map(d => d.name),
        axisLabel: { rotate: 30, fontSize: 10 }
      },
      yAxis: {
        type: 'value',
        name: '金额(元)'
      },
      series: [{
        type: 'bar',
        data: data.map(d => d.value),
        itemStyle: { color: '#ff4d4f' },
        label: { show: true, position: 'top', formatter: '¥{c}' }
      }]
    };

    if (data.length === 0) {
      option.title = {
        text: '无高危金额数据',
        left: 'center',
        top: 'center',
        textStyle: { color: '#999', fontSize: 14 }
      };
    }

    return option;
  }

  /**
   * 生成 ECharts 配置（科室矛盾分布柱状图）
   */
  getDeptDistributionOption() {
    const data = this.buildDeptBarChart();
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: '{b}: {c} 条矛盾'
      },
      xAxis: {
        type: 'category',
        data: data.map(d => d.name),
        axisLabel: { rotate: 30, fontSize: 11 }
      },
      yAxis: {
        type: 'value',
        name: '矛盾数量'
      },
      series: [{
        type: 'bar',
        data: data,
        barWidth: '50%',
        label: { show: true, position: 'top' }
      }]
    };
  }

  /**
   * 生成 ECharts 配置（矛盾趋势折线图）
   */
  getTrendLineOption() {
    const data = this.buildTrendLine();
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'line' },
        formatter: '{b}: {c} 条矛盾'
      },
      xAxis: {
        type: 'category',
        data: data.map(d => d.date),
        axisLabel: { rotate: 30, fontSize: 11 }
      },
      yAxis: {
        type: 'value',
        name: '矛盾数量'
      },
      series: [{
        type: 'line',
        data: data.map(d => d.count),
        smooth: true,
        areaStyle: { opacity: 0.3 },
        lineStyle: { width: 2 },
        itemStyle: { color: '#1890ff' },
        label: { show: true, position: 'top' }
      }]
    };
  }

  /**
   * 生成 ECharts 配置（严重程度环形图）
   */
  getSeverityDonutOption() {
    const data = this.buildSeverityDonut();
    return {
      tooltip: {
        trigger: 'item',
        formatter: '{b}: {c} ({d}%)'
      },
      legend: {
        orient: 'vertical',
        left: 'left',
        top: 'center',
        textStyle: { fontSize: 12 }
      },
      series: [{
        type: 'pie',
        radius: ['45%', '75%'],
        center: ['55%', '50%'],
        avoidLabelOverlap: false,
        itemStyle: {
          borderRadius: 8,
          borderColor: '#fff',
          borderWidth: 2
        },
        label: {
          show: true,
          formatter: '{b}: {c}'
        },
        data: data.length > 0 ? data : [{ name: '无数据', value: 0 }]
      }]
    };
  }
}

export default ChartBuilder;