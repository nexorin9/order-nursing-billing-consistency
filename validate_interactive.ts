/**
 * Task 27 验证脚本：交互式 CLI 菜单模式验证
 * 直接调用 InteractiveMenu 的核心方法来验证完整流程
 */
import * as path from 'path';
import * as fs from 'fs';

async function main() {
  console.log('='.repeat(60));
  console.log('Task 27 验证：交互式 CLI 菜单模式');
  console.log('='.repeat(60));
  console.log();

  const projectDir = path.join(__dirname);
  const dataDir = path.join(projectDir, 'data');
  const outputDir = path.join(projectDir, 'output');

  // 清理旧的输出文件
  const htmlPath = path.join(outputDir, 'consistency_report.html');
  const csvPath = path.join(outputDir, 'consistency_details.csv');
  [htmlPath, csvPath].forEach(f => {
    if (fs.existsSync(f)) {
      fs.unlinkSync(f);
      console.log(`已清理: ${f}`);
    }
  });

  // 直接使用编译后的 dist 模块
  const { InteractiveMenu } = require('./dist/cli/InteractiveMenu');
  const { OrderLoader } = require('./dist/loaders/OrderLoader');
  const { NursingLoader } = require('./dist/loaders/NursingLoader');
  const { BillingLoader } = require('./dist/loaders/BillingLoader');
  const { VisitTimelineBuilder } = require('./dist/timeline/VisitTimelineBuilder');
  const { ConsistencyChecker } = require('./dist/engine/ConsistencyChecker');

  const ordersFile = path.join(dataDir, 'mock_orders.csv');
  const nursingFile = path.join(dataDir, 'mock_nursing.csv');
  const billingFile = path.join(dataDir, 'mock_billing.csv');

  console.log('【验证步骤 1】创建交互菜单实例');
  const menu = new InteractiveMenu({ dataDir, outputDir });
  console.log('✅ 交互菜单实例创建成功');
  console.log();

  console.log('【验证步骤 2】设置数据文件（模拟菜单选择）');
  // 使用 Reflect 设置私有属性
  (menu as any).ordersFile = ordersFile;
  (menu as any).nursingFile = nursingFile;
  (menu as any).billingFile = billingFile;
  console.log(`✅ 医嘱文件: ${path.basename(ordersFile)}`);
  console.log(`✅ 护理文件: ${path.basename(nursingFile)}`);
  console.log(`✅ 计费文件: ${path.basename(billingFile)}`);
  console.log();

  console.log('【验证步骤 3】运行一致性检测');
  await menu.runDetection();
  const results = menu.getResults();
  const summary = menu.getSummary();
  console.log(`✅ 检测完成: 发现 ${results.length} 条矛盾`);
  console.log(`   高危: ${summary?.high || 0}, 中危: ${summary?.medium || 0}, 低危: ${summary?.low || 0}`);
  console.log();

  console.log('【验证步骤 4】显示统计摘要');
  menu.showSummary();
  console.log('✅ 统计摘要显示成功');
  console.log();

  console.log('【验证步骤 5】显示矛盾明细');
  menu.showDetails();
  console.log('✅ 矛盾明细显示成功');
  console.log();

  console.log('【验证步骤 6】导出报告');
  // 直接调用导出方法（绕过 promptExportFormat 的菜单等待）
  await (menu as any).exportBoth();
  console.log('✅ 报告导出完成');
  console.log();

  console.log('【验证步骤 7】检查输出文件');
  let allFilesExist = true;

  if (fs.existsSync(htmlPath)) {
    const stats = fs.statSync(htmlPath);
    console.log(`✅ HTML 报告已生成: ${path.basename(htmlPath)} (${(stats.size / 1024).toFixed(1)} KB)`);
  } else {
    console.log(`❌ HTML 报告未生成`);
    allFilesExist = false;
  }

  if (fs.existsSync(csvPath)) {
    const stats = fs.statSync(csvPath);
    console.log(`✅ CSV 明细已导出: ${path.basename(csvPath)} (${(stats.size / 1024).toFixed(1)} KB)`);
  } else {
    console.log(`❌ CSV 明细未生成`);
    allFilesExist = false;
  }
  console.log();

  console.log('【验证步骤 8】验证报告内容');
  if (fs.existsSync(htmlPath)) {
    const htmlContent = fs.readFileSync(htmlPath, 'utf-8');
    const hasStats = htmlContent.includes('高危') || htmlContent.includes('矛盾');
    const hasTable = htmlContent.includes('<table');
    const hasCharts = htmlContent.includes('echarts') || htmlContent.includes('chart');
    console.log(`   HTML 包含统计信息: ${hasStats ? '✅' : '❌'}`);
    console.log(`   HTML 包含表格: ${hasTable ? '✅' : '❌'}`);
    console.log(`   HTML 包含图表: ${hasCharts ? '✅' : '❌'}`);
  }

  if (fs.existsSync(csvPath)) {
    const csvContent = fs.readFileSync(csvPath, 'utf-8');
    const lines = csvContent.split('\n').filter(l => l.trim());
    console.log(`   CSV 包含 ${lines.length} 行数据`);
  }
  console.log();

  console.log('='.repeat(60));
  if (allFilesExist && results.length > 0) {
    console.log('✅ Task 27 验证通过！');
    console.log('='.repeat(60));
    process.exit(0);
  } else {
    console.log('❌ Task 27 验证失败！');
    console.log('='.repeat(60));
    process.exit(1);
  }
}

main().catch(err => {
  console.error('验证过程出错:', err);
  process.exit(1);
});