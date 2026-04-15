/**
 * 交互式菜单
 * 提供交互式界面选择数据文件、运行检测、导出报告等
 */
import * as fs from 'fs';
import * as path from 'path';
import type { ConsistencyResult, ConsistencySummary } from '../models/ConsistencyResult';
import type { Severity } from '../models/types';
import { ProcessingStage, createProgressTracker } from './ProgressTracker';

export interface MenuOptions {
  dataDir?: string;
  outputDir?: string;
}

type MenuAction = () => Promise<void> | void;

interface MenuItem {
  key: string;
  label: string;
  action: MenuAction;
}

/**
 * 交互式菜单
 */
export class InteractiveMenu {
  private dataDir: string;
  private outputDir: string;
  private ordersFile: string = '';
  private nursingFile: string = '';
  private billingFile: string = '';
  private results: ConsistencyResult[] = [];
  private summary: ConsistencySummary | null = null;

  constructor(options: MenuOptions = {}) {
    this.dataDir = options.dataDir || './data';
    this.outputDir = options.outputDir || './output';
  }

  /**
   * 显示主菜单
   */
  async showMainMenu(): Promise<void> {
    let running = true;

    while (running) {
      console.clear();
      this.printHeader();

      const choice = await this.promptMenu([
        { key: '1', label: '📁 选择数据文件', action: () => this.promptFileSelection() },
        { key: '2', label: '▶️ 运行一致性检测', action: () => this.runDetection() },
        { key: '3', label: '📊 查看统计摘要', action: () => this.showSummary() },
        { key: '4', label: '📋 查看矛盾明细', action: () => this.showDetails() },
        { key: '5', label: '💾 导出报告', action: () => this.promptExportFormat() },
        { key: '6', label: '⚙️ 设置选项', action: () => this.showSettings() },
        { key: '0', label: '❌ 退出', action: () => { running = false; } },
      ]);

      await choice();
    }

    console.log('\n感谢使用！再见。\n');
  }

  /**
   * 打印菜单头部
   */
  private printHeader(): void {
    console.log('╔══════════════════════════════════════════════════════════════╗');
    console.log('║     医嘱-护理-计费多版本一致性验证引擎 - 交互模式           ║');
    console.log('╠══════════════════════════════════════════════════════════════╣');
    console.log('║  功能：对齐住院医嘱、护理记录、计费系统，自动检测矛盾        ║');
    console.log('╚══════════════════════════════════════════════════════════════╝');
    console.log();
  }

  /**
   * 打印当前配置状态
   */
  private printCurrentConfig(): void {
    console.log('【当前配置】');
    console.log(`  医嘱文件: ${this.ordersFile ? path.basename(this.ordersFile) : '未选择'}`);
    console.log(`  护理文件: ${this.nursingFile ? path.basename(this.nursingFile) : '未选择'}`);
    console.log(`  计费文件: ${this.billingFile ? path.basename(this.billingFile) : '未选择'}`);
    console.log(`  输出目录: ${this.outputDir}`);
    console.log();

    if (this.results.length > 0) {
      console.log('【检测结果】');
      console.log(`  矛盾总数: ${this.summary?.total || 0}`);
      console.log(`  高危: ${this.summary?.high || 0} | 中危: ${this.summary?.medium || 0} | 低危: ${this.summary?.low || 0}`);
      console.log();
    }
  }

  /**
   * 提示用户选择文件
   */
  async promptFileSelection(): Promise<void> {
    console.clear();
    console.log('【选择数据文件】\n');

    // 选择医嘱文件
    this.ordersFile = await this.promptFile('请选择医嘱数据文件', ['csv', 'xlsx', 'json']);

    // 选择护理文件
    this.nursingFile = await this.promptFile('请选择护理记录数据文件', ['csv', 'xlsx', 'json']);

    // 选择计费文件（可选）
    console.log('\n计费文件为可选项（可以直接回车跳过）');
    const billingFile = await this.promptFile('请选择计费记录数据文件', ['csv', 'xlsx', 'json']);
    this.billingFile = billingFile;

    console.log('\n✅ 文件选择完成！');
    await this.pause();
  }

  /**
   * 提示用户选择单个文件
   */
  private async promptFile(message: string, extensions: string[]): Promise<string> {
    console.log(message);

    // 扫描数据目录下的匹配文件
    const files = this.scanDataDir(extensions);

    if (files.length > 0) {
      console.log('\n可用文件:');
      files.forEach((f, i) => {
        console.log(`  ${i + 1}. ${f}`);
      });
      console.log(`  0. 手动输入路径`);
    } else {
      console.log('(未找到匹配文件，请手动输入路径)');
    }

    return this.promptInput('请输入文件路径: ');
  }

  /**
   * 扫描数据目录下的文件
   */
  private scanDataDir(extensions: string[]): string[] {
    try {
      if (!fs.existsSync(this.dataDir)) {
        return [];
      }

      const files = fs.readdirSync(this.dataDir);
      return files
        .filter(f => {
          const ext = path.extname(f).toLowerCase().slice(1);
          return extensions.includes(ext);
        })
        .map(f => path.join(this.dataDir, f));
    } catch {
      return [];
    }
  }

  /**
   * 运行一致性检测
   */
  async runDetection(): Promise<void> {
    if (!this.ordersFile || !this.nursingFile) {
      console.log('\n⚠️  请先选择医嘱和护理数据文件！');
      await this.pause();
      return;
    }

    console.clear();
    console.log('【运行一致性检测】\n');

    // 动态导入避免循环依赖
    const { OrderLoader } = await import('../loaders/OrderLoader');
    const { NursingLoader } = await import('../loaders/NursingLoader');
    const { BillingLoader } = await import('../loaders/BillingLoader');
    const { VisitTimelineBuilder } = await import('../timeline/VisitTimelineBuilder');
    const { ConsistencyChecker } = await import('../engine/ConsistencyChecker');

    const tracker = createProgressTracker(true);

    try {
      // 阶段1: 加载数据
      tracker.setStage(ProcessingStage.LOADING_DATA);
      tracker.start(100, tracker.getStage());

      const orderLoader = new OrderLoader();
      const nursingLoader = new NursingLoader();
      const billingLoader = new BillingLoader();

      const orders = await orderLoader.load(this.ordersFile);
      tracker.update(30);

      const nursingRecords = await nursingLoader.load(this.nursingFile);
      tracker.update(60);

      let billingRecords: Awaited<ReturnType<typeof billingLoader.load>> = [];
      if (this.billingFile) {
        billingRecords = await billingLoader.load(this.billingFile);
      }
      tracker.update(80);

      tracker.stop();
      console.log(`\n✅ 加载完成: 医嘱${orders.length}条, 护理${nursingRecords.length}条, 计费${billingRecords.length}条`);

      // 阶段2: 构建时间轴
      tracker.setStage(ProcessingStage.BUILDING_TIMELINE);
      tracker.start(100, tracker.getStage());

      const timelineBuilder = new VisitTimelineBuilder();
      const timelines = timelineBuilder.buildMultipleVisitTimelines(orders, nursingRecords, billingRecords);

      tracker.update(100);
      tracker.stop();
      console.log(`\n✅ 时间轴构建完成: ${timelines.length}个就诊记录`);

      // 阶段3: 运行检测
      tracker.setStage(ProcessingStage.RUNNING_DETECTION);
      tracker.start(100, tracker.getStage());

      const checker = new ConsistencyChecker();
      this.results = checker.check(timelines);
      this.summary = checker.generateSummary(this.results);

      tracker.update(100);
      tracker.stop();
      console.log(`\n✅ 检测完成: 发现${this.results.length}条矛盾`);

      // 显示检测结果摘要
      if (this.summary) {
        console.log('\n【检测结果摘要】');
        console.log(`  高危矛盾: ${this.summary.high}条`);
        console.log(`  中危矛盾: ${this.summary.medium}条`);
        console.log(`  低危矛盾: ${this.summary.low}条`);
      }

      tracker.complete();
    } catch (error) {
      tracker.error(error instanceof Error ? error.message : 'Unknown error');
      throw error;
    }

    await this.pause();
  }

  /**
   * 显示统计摘要
   */
  showSummary(): void {
    if (this.results.length === 0 || !this.summary) {
      console.log('\n⚠️  暂无检测结果，请先运行一致性检测！');
      this.pause();
      return;
    }

    console.clear();
    console.log('【一致性检测统计摘要】\n');
    console.log(`检测时间: ${new Date().toLocaleString('zh-CN')}`);
    console.log(`\n矛盾总数: ${this.summary.total}`);
    console.log(`  🔴 高危: ${this.summary.high}条`);
    console.log(`  🟡 中危: ${this.summary.medium}条`);
    console.log(`  🟢 低危: ${this.summary.low}条`);

    if (this.summary.totalMoneyDiff) {
      console.log(`\n涉及总金额差异: ¥${this.summary.totalMoneyDiff.toFixed(2)}`);
    }

    console.log('\n【按矛盾类型统计】');
    for (const [type, count] of Object.entries(this.summary.byType)) {
      console.log(`  ${type}: ${count}条`);
    }

    console.log('\n【按涉及系统统计】');
    for (const [system, count] of Object.entries(this.summary.bySystem)) {
      console.log(`  ${system}: ${count}条`);
    }

    this.pause();
  }

  /**
   * 显示矛盾明细
   */
  showDetails(): void {
    if (this.results.length === 0) {
      console.log('\n⚠️  暂无检测结果，请先运行一致性检测！');
      this.pause();
      return;
    }

    console.clear();
    console.log('【矛盾明细】\n');

    // 按严重程度分组显示
    const highResults = this.results.filter(r => r.severity === 'high');
    const mediumResults = this.results.filter(r => r.severity === 'medium');
    const lowResults = this.results.filter(r => r.severity === 'low');

    if (highResults.length > 0) {
      console.log(`\n🔴 高危矛盾 (${highResults.length}条):`);
      this.printResults(highResults.slice(0, 5));
      if (highResults.length > 5) {
        console.log(`  ... 还有${highResults.length - 5}条高危矛盾`);
      }
    }

    if (mediumResults.length > 0) {
      console.log(`\n🟡 中危矛盾 (${mediumResults.length}条):`);
      this.printResults(mediumResults.slice(0, 5));
      if (mediumResults.length > 5) {
        console.log(`  ... 还有${mediumResults.length - 5}条中危矛盾`);
      }
    }

    if (lowResults.length > 0) {
      console.log(`\n🟢 低危矛盾 (${lowResults.length}条):`);
      this.printResults(lowResults.slice(0, 5));
      if (lowResults.length > 5) {
        console.log(`  ... 还有${lowResults.length - 5}条低危矛盾`);
      }
    }

    this.pause();
  }

  /**
   * 打印检测结果
   */
  private printResults(results: ConsistencyResult[]): void {
    for (const result of results) {
      console.log(`  [${result.severity.toUpperCase()}] ${result.type}`);
      console.log(`    患者: ${result.patientId} | 就诊: ${result.visitId}`);
      console.log(`    说明: ${result.description}`);
      if (result.orderId) {
        console.log(`    医嘱: ${result.orderId}`);
      }
      console.log();
    }
  }

  /**
   * 提示选择导出格式
   */
  async promptExportFormat(): Promise<void> {
    if (this.results.length === 0) {
      console.log('\n⚠️  暂无检测结果，请先运行一致性检测！');
      await this.pause();
      return;
    }

    console.clear();
    console.log('【导出报告】\n');

    const choice = await this.promptMenu([
      { key: '1', label: '📄 导出HTML报告', action: () => this.exportHtml() },
      { key: '2', label: '📊 导出CSV明细', action: () => this.exportCsv() },
      { key: '3', label: '📦 导出两种报告', action: () => this.exportBoth() },
      { key: '0', label: '返回主菜单', action: () => {} },
    ]);

    await choice();
  }

  /**
   * 导出HTML报告
   */
  private async exportHtml(): Promise<void> {
    try {
      const { HtmlReportBuilder } = await import('../reports/HtmlReportBuilder');

      const reportBuilder = new HtmlReportBuilder(this.results, this.summary!, {
        outputPath: path.join(this.outputDir, 'consistency_report.html'),
      });

      await reportBuilder.generate();
      console.log(`\n✅ HTML报告已生成: ${path.join(this.outputDir, 'consistency_report.html')}`);
    } catch (error) {
      console.error(`\n❌ HTML报告生成失败: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }

    await this.pause();
  }

  /**
   * 导出CSV
   */
  private async exportCsv(): Promise<void> {
    try {
      const { DetailCsvExporter } = await import('../exports/DetailCsvExporter');

      const exporter = new DetailCsvExporter();
      await exporter.writeToFile(this.results, path.join(this.outputDir, 'consistency_details.csv'));

      console.log(`\n✅ CSV明细已导出: ${path.join(this.outputDir, 'consistency_details.csv')}`);
    } catch (error) {
      console.error(`\n❌ CSV导出失败: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }

    await this.pause();
  }

  /**
   * 导出两种报告
   */
  private async exportBoth(): Promise<void> {
    await this.exportHtml();
    await this.exportCsv();
  }

  /**
   * 显示设置菜单
   */
  async showSettings(): Promise<void> {
    console.clear();
    console.log('【设置选项】\n');

    const choice = await this.promptMenu([
      { key: '1', label: `📂 设置数据目录 (当前: ${this.dataDir})`, action: () => this.setDataDir() },
      { key: '2', label: `📁 设置输出目录 (当前: ${this.outputDir})`, action: () => this.setOutputDir() },
      { key: '0', label: '返回主菜单', action: () => {} },
    ]);

    await choice();
  }

  /**
   * 设置数据目录
   */
  private async setDataDir(): Promise<void> {
    console.log(`当前数据目录: ${this.dataDir}`);
    const newDir = await this.promptInput('请输入新的数据目录路径: ');
    if (newDir && fs.existsSync(newDir)) {
      this.dataDir = newDir;
      console.log('✅ 数据目录已更新');
    } else {
      console.log('❌ 目录不存在！');
    }
    await this.pause();
  }

  /**
   * 设置输出目录
   */
  private async setOutputDir(): Promise<void> {
    console.log(`当前输出目录: ${this.outputDir}`);
    const newDir = await this.promptInput('请输入新的输出目录路径: ');
    if (newDir) {
      if (!fs.existsSync(newDir)) {
        fs.mkdirSync(newDir, { recursive: true });
      }
      this.outputDir = newDir;
      console.log('✅ 输出目录已更新');
    }
    await this.pause();
  }

  /**
   * 通用菜单提示
   */
  private async promptMenu(items: MenuItem[]): Promise<MenuAction> {
    this.printCurrentConfig();

    console.log('请选择操作:\n');
    for (const item of items) {
      console.log(`  ${item.key}. ${item.label}`);
    }
    console.log();

    const input = await this.promptInput('请输入选项编号: ');
    const selected = items.find(item => item.key === input);

    if (!selected) {
      console.log('无效的选项，请重新选择。');
      return this.promptMenu(items);
    }

    return selected.action;
  }

  /**
   * 提示用户输入
   */
  private promptInput(message: string): Promise<string> {
    return new Promise((resolve) => {
      const readline = require('readline');
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
      });

      rl.question(message, (answer: string) => {
        rl.close();
        resolve(answer.trim());
      });
    });
  }

  /**
   * 暂停等待用户按键
   */
  private pause(): Promise<void> {
    return new Promise((resolve) => {
      const readline = require('readline');
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
      });

      rl.question('\n按 Enter 键继续...', () => {
        rl.close();
        resolve();
      });
    });
  }

  /**
   * 获取当前检测结果
   */
  getResults(): ConsistencyResult[] {
    return this.results;
  }

  /**
   * 获取当前摘要
   */
  getSummary(): ConsistencySummary | null {
    return this.summary;
  }

  /**
   * 获取当前数据文件
   */
  getDataFiles(): { orders: string; nursing: string; billing: string } {
    return {
      orders: this.ordersFile,
      nursing: this.nursingFile,
      billing: this.billingFile,
    };
  }
}

/**
 * 创建交互式菜单实例
 */
export function createInteractiveMenu(options?: MenuOptions): InteractiveMenu {
  return new InteractiveMenu(options);
}
