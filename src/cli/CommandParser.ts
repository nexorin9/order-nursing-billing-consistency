/**
 * 命令行参数解析器
 * 使用 commander.js 解析 CLI 参数
 */
import { Command } from 'commander';
import * as fs from 'fs';
import * as path from 'path';
import type { Severity } from '../models/types';

export interface ParsedArgs {
  orders?: string;
  nursing?: string;
  billing?: string;
  output?: string;
  format?: 'html' | 'csv' | 'both';
  minSeverity?: Severity;
  interactive?: boolean;
  verbose?: boolean;
}

export class CommandParser {
  private program: Command;
  private parsedOptions: ParsedArgs = {};

  constructor() {
    this.program = new Command();
    this.setupOptions();
  }

  /**
   * 配置命令行选项
   */
  private setupOptions(): void {
    this.program
      .name('consistency-check')
      .description('医嘱-护理-计费多版本一致性验证引擎\n以患者ID+就诊ID为锚点，对齐住院医嘱系统、护理系统、计费系统的记录，自动检测矛盾')
      .version('1.0.0')
      .option('-o, --orders <file>', '医嘱数据文件路径 (CSV/Excel/JSON)')
      .option('-n, --nursing <file>', '护理记录数据文件路径 (CSV/Excel/JSON)')
      .option('-b, --billing <file>', '计费记录数据文件路径 (CSV/Excel/JSON)')
      .option('-O, --output <dir>', '输出目录路径', './output')
      .option('-f, --format <type>', '报告格式: html, csv, both', 'both')
      .option('-s, --min-severity <level>', '最低严重程度: high, medium, low', 'low')
      .option('-i, --interactive', '交互式菜单模式', false)
      .option('-v, --verbose', '详细输出模式', false);
  }

  /**
   * 解析命令行参数
   */
  parse(argv: string[]): ParsedArgs {
    this.program.parse(argv);

    const opts = this.program.opts();

    this.parsedOptions = {
      orders: opts.orders,
      nursing: opts.nursing,
      billing: opts.billing,
      output: opts.output || './output',
      format: (opts.format as 'html' | 'csv' | 'both') || 'both',
      minSeverity: (opts.minSeverity as Severity) || 'low',
      interactive: opts.interactive || false,
      verbose: opts.verbose || false,
    };

    return this.parsedOptions;
  }

  /**
   * 获取解析后的选项
   */
  getOptions(): ParsedArgs {
    return this.parsedOptions;
  }

  /**
   * 验证参数是否合法
   */
  validateArgs(): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    const opts = this.parsedOptions;

    // 如果是交互模式，不需要验证文件参数
    if (opts.interactive) {
      return { valid: true, errors: [] };
    }

    // 非交互模式需要至少提供医嘱和护理数据
    if (!opts.orders) {
      errors.push('缺少医嘱数据文件路径，请使用 --orders <file> 指定');
    } else if (!this.fileExists(opts.orders)) {
      errors.push(`医嘱数据文件不存在: ${opts.orders}`);
    }

    if (!opts.nursing) {
      errors.push('缺少护理记录数据文件路径，请使用 --nursing <file> 指定');
    } else if (!this.fileExists(opts.nursing)) {
      errors.push(`护理记录数据文件不存在: ${opts.nursing}`);
    }

    // 计费文件可选，但存在时需要验证
    if (opts.billing && !this.fileExists(opts.billing)) {
      errors.push(`计费记录数据文件不存在: ${opts.billing}`);
    }

    // 验证格式选项
    if (opts.format && !['html', 'csv', 'both'].includes(opts.format)) {
      errors.push(`无效的报告格式: ${opts.format}，有效值为: html, csv, both`);
    }

    // 验证严重程度选项
    if (opts.minSeverity && !['high', 'medium', 'low'].includes(opts.minSeverity)) {
      errors.push(`无效的严重程度: ${opts.minSeverity}，有效值为: high, medium, low`);
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * 获取输出路径
   */
  getOutputPath(): string {
    return this.parsedOptions.output || './output';
  }

  /**
   * 获取最低严重程度过滤
   */
  getMinSeverity(): Severity {
    return this.parsedOptions.minSeverity || 'low';
  }

  /**
   * 获取数据文件路径
   */
  getDataFiles(): { orders?: string; nursing?: string; billing?: string } {
    return {
      orders: this.parsedOptions.orders,
      nursing: this.parsedOptions.nursing,
      billing: this.parsedOptions.billing,
    };
  }

  /**
   * 检查文件是否存在
   */
  private fileExists(filePath: string): boolean {
    try {
      return fs.existsSync(filePath);
    } catch {
      return false;
    }
  }

  /**
   * 确保输出目录存在
   */
  ensureOutputDir(): string {
    const outputDir = this.getOutputPath();
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
    return outputDir;
  }

  /**
   * 打印帮助信息
   */
  printHelp(): void {
    this.program.help();
  }
}

/**
 * 创建命令行解析器实例
 */
export function createCommandParser(): CommandParser {
  return new CommandParser();
}
