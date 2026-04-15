/**
 * CLI 入口
 * 医嘱-护理-计费多版本一致性验证引擎
 */
import { CommandParser, createCommandParser } from './cli/CommandParser';
import { InteractiveMenu, createInteractiveMenu } from './cli/InteractiveMenu';
import { createOrderLoader, createNursingLoader, createBillingLoader } from './loaders';
import { fullConsistencyCheck } from './index';

interface CliOptions {
  orders?: string;
  nursing?: string;
  billing?: string;
  output?: string;
  format?: 'html' | 'csv' | 'both';
  minSeverity?: 'high' | 'medium' | 'low';
}

async function runSingleCommandMode(options: CliOptions): Promise<void> {
  console.log('='.repeat(60));
  console.log('医嘱-护理-计费多版本一致性验证引擎');
  console.log('='.repeat(60));
  console.log();

  try {
    // 加载数据
    console.log('[阶段1/4] 加载数据文件...');
    const orderLoader = createOrderLoader();
    const nursingLoader = createNursingLoader();
    const billingLoader = createBillingLoader();

    const orders = await orderLoader.load(options.orders!);
    console.log(`  已加载医嘱记录: ${orders.length} 条`);

    const nursing = await nursingLoader.load(options.nursing!);
    console.log(`  已加载护理记录: ${nursing.length} 条`);

    let billing: Awaited<ReturnType<ReturnType<typeof createBillingLoader>['load']>> = [];
    if (options.billing) {
      billing = await billingLoader.load(options.billing);
      console.log(`  已加载计费记录: ${billing.length} 条`);
    }

    console.log();

    if (orders.length === 0 && nursing.length === 0 && billing.length === 0) {
      console.error('错误: 未加载到任何数据，请检查文件路径是否正确');
      process.exit(1);
    }

    // 执行检测
    const outputDir = options.output || './output';
    const result = await fullConsistencyCheck(
      { orders, nursing, billing },
      outputDir,
      {
        format: options.format || 'both',
        minSeverity: options.minSeverity,
      }
    );

    // 输出结果摘要
    console.log('='.repeat(60));
    console.log('检测完成!');
    console.log('='.repeat(60));
    console.log();
    console.log('矛盾统计:');
    console.log(`  - 总矛盾数: ${result.summary.total}`);
    console.log(`  - 高危矛盾: ${result.summary.high}`);
    console.log(`  - 中危矛盾: ${result.summary.medium}`);
    console.log(`  - 低危矛盾: ${result.summary.low}`);
    console.log();

    if (result.reportPath) {
      console.log(`HTML 报告: ${result.reportPath}`);
    }
    if (result.csvPath) {
      console.log(`CSV 明细: ${result.csvPath}`);
    }

    console.log();
    console.log('='.repeat(60));

  } catch (error) {
    console.error('\n错误:', error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

async function runInteractiveMode(): Promise<void> {
  console.log('='.repeat(60));
  console.log('医嘱-护理-计费多版本一致性验证引擎');
  console.log('='.repeat(60));
  console.log();

  const menu = createInteractiveMenu();
  await menu.showMainMenu();
}

/**
 * CLI 主入口
 */
async function main(): Promise<void> {
  const parser = createCommandParser();
  const args = parser.parse(process.argv);

  // 如果没有参数或只有 --help/-h，进入交互模式
  const hasFileParams = args.orders && args.nursing && args.billing;

  if (hasFileParams) {
    // 单命令模式
    await runSingleCommandMode({
      orders: args.orders,
      nursing: args.nursing,
      billing: args.billing,
      output: args.output,
      format: args.format,
      minSeverity: args.minSeverity,
    });
  } else {
    // 交互模式
    await runInteractiveMode();
  }
}

// 执行主入口
main().catch((error) => {
  console.error('未捕获的错误:', error);
  process.exit(1);
});
