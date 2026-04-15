/**
 * 进度追踪器
 * 使用 cli-progress 显示各阶段处理进度
 */
import cliProgress from 'cli-progress';

/**
 * 处理阶段枚举
 */
export enum ProcessingStage {
  IDLE = '空闲',
  LOADING_DATA = '加载数据',
  BUILDING_TIMELINE = '构建时间轴',
  RUNNING_DETECTION = '运行一致性检测',
  GENERATING_REPORT = '生成报告',
  EXPORTING_CSV = '导出CSV',
  COMPLETED = '完成',
  ERROR = '错误',
}

/**
 * 进度追踪器
 */
export class ProgressTracker {
  private progressBar: cliProgress.SingleBar | null = null;
  private currentStage: ProcessingStage = ProcessingStage.IDLE;
  private startTime: number = 0;
  private verbose: boolean = false;

  constructor(verbose: boolean = false) {
    this.verbose = verbose;
  }

  /**
   * 开始进度条
   */
  start(total: number = 100, stage: ProcessingStage = ProcessingStage.IDLE): void {
    this.currentStage = stage;
    this.startTime = Date.now();

    if (this.progressBar) {
      this.progressBar.stop();
    }

    this.progressBar = new cliProgress.SingleBar(
      {
        format: `${this.getStageLabel(stage)} | {bar}| {percentage}% | {value}/{total} | 耗时: {duration}`,
        barCompleteChar: '\u2588',
        barIncompleteChar: '\u2591',
        hideCursor: true,
      },
      cliProgress.Presets.shades_classic
    );

    this.progressBar.start(total, 0);
  }

  /**
   * 更新进度
   */
  update(value: number): void {
    if (this.progressBar) {
      this.progressBar.update(value);
    }
  }

  /**
   * 增加进度
   */
  increment(delta: number = 1): void {
    if (this.progressBar) {
      this.progressBar.increment(delta);
    }
  }

  /**
   * 设置当前阶段
   */
  setStage(stage: ProcessingStage): void {
    if (this.verbose) {
      console.log(`\n[${this.getStageLabel(stage)}]`);
    }
    this.currentStage = stage;
  }

  /**
   * 获取当前阶段
   */
  getStage(): ProcessingStage {
    return this.currentStage;
  }

  /**
   * 停止进度条
   */
  stop(): void {
    if (this.progressBar) {
      this.progressBar.stop();
      this.progressBar = null;
    }
  }

  /**
   * 完成进度条
   */
  complete(): void {
    this.stop();
    this.currentStage = ProcessingStage.COMPLETED;

    if (this.verbose) {
      const duration = ((Date.now() - this.startTime) / 1000).toFixed(2);
      console.log(`\n处理完成！总耗时: ${duration}秒`);
    }
  }

  /**
   * 报告错误并停止
   */
  error(message: string): void {
    this.stop();
    this.currentStage = ProcessingStage.ERROR;
    console.error(`\n[错误] ${message}`);
  }

  /**
   * 获取阶段标签
   */
  private getStageLabel(stage: ProcessingStage): string {
    return stage;
  }

  /**
   * 创建阶段性子进度条
   */
  createSubProgress(total: number): cliProgress.SingleBar {
    return new cliProgress.SingleBar(
      {
        format: `  {bar}| {percentage}% | {value}/{total}`,
        barCompleteChar: '\u2501',
        barIncompleteChar: '\u2591',
        hideCursor: true,
      },
      cliProgress.Presets.shades_classic
    );
  }

  /**
   * 格式化耗时
   */
  formatDuration(ms: number): string {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);

    if (minutes > 0) {
      return `${minutes}分${seconds % 60}秒`;
    }
    return `${seconds}秒`;
  }

  /**
   * 获取总耗时
   */
  getElapsedTime(): number {
    return Date.now() - this.startTime;
  }
}

/**
 * 全局进度追踪器实例
 */
let globalTracker: ProgressTracker | null = null;

/**
 * 获取全局进度追踪器
 */
export function getGlobalTracker(): ProgressTracker {
  if (!globalTracker) {
    globalTracker = new ProgressTracker();
  }
  return globalTracker;
}

/**
 * 创建进度追踪器
 */
export function createProgressTracker(verbose: boolean = false): ProgressTracker {
  globalTracker = new ProgressTracker(verbose);
  return globalTracker;
}
