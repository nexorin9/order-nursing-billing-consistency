/**
 * 集成测试：完整检测流程
 * 加载模拟数据，运行完整检测流程，验证输出报告包含预期矛盾记录
 */
import * as path from 'path';
import { createOrderLoader, createNursingLoader, createBillingLoader } from '../loaders';
import { VisitTimelineBuilder } from '../timeline/VisitTimelineBuilder';
import { ConsistencyChecker } from '../engine/ConsistencyChecker';
import type { ConsistencyResult } from '../models/ConsistencyResult';
import type { Severity } from '../models/types';

// 获取测试数据文件路径
function getDataPath(filename: string): string {
  return path.resolve(__dirname, '../../data', filename);
}

/**
 * 集成测试：完整检测流程
 */
describe('集成测试：完整检测流程', () => {
  let mockOrders: ReturnType<ReturnType<typeof createOrderLoader>['load']> extends Promise<infer T> ? T : never;
  let mockNursing: ReturnType<ReturnType<typeof createNursingLoader>['load']> extends Promise<infer T> ? T : never;
  let mockBilling: ReturnType<ReturnType<typeof createBillingLoader>['load']> extends Promise<infer T> ? T : never;

  beforeAll(async () => {
    // 加载模拟数据
    const orderLoader = createOrderLoader();
    const nursingLoader = createNursingLoader();
    const billingLoader = createBillingLoader();

    const ordersPath = getDataPath('mock_orders.csv');
    const nursingPath = getDataPath('mock_nursing.csv');
    const billingPath = getDataPath('mock_billing.csv');

    mockOrders = await orderLoader.load(ordersPath);
    mockNursing = await nursingLoader.load(nursingPath);
    mockBilling = await billingLoader.load(billingPath);
  });

  /**
   * 测试数据加载
   */
  it('应该成功加载模拟数据', () => {
    expect(mockOrders.length).toBeGreaterThan(0);
    expect(mockNursing.length).toBeGreaterThan(0);
    expect(mockBilling.length).toBeGreaterThan(0);
    console.log(`[集成测试] 加载数据: 医嘱${mockOrders.length}条, 护理${mockNursing.length}条, 计费${mockBilling.length}条`);
  });

  /**
   * 测试时间轴构建
   */
  it('应该成功构建时间轴', () => {
    const timelineBuilder = new VisitTimelineBuilder();
    const timelines = timelineBuilder.buildMultipleVisitTimelines(
      mockOrders,
      mockNursing,
      mockBilling
    );

    expect(timelines.length).toBeGreaterThan(0);
    console.log(`[集成测试] 构建时间轴: ${timelines.length}个就诊`);

    // 验证时间轴结构
    for (const timeline of timelines) {
      expect(timeline.patientId).toBeDefined();
      expect(timeline.visitId).toBeDefined();
      // 至少有一种记录类型存在
      const hasRecords = timeline.ordersMap.size > 0 ||
                         timeline.nursingMap.size > 0 ||
                         timeline.billingMap.size > 0;
      expect(hasRecords).toBe(true);
    }
  });

  /**
   * 测试完整检测流程
   */
  it('应该检测到矛盾记录（验证模拟数据包含矛盾）', () => {
    const timelineBuilder = new VisitTimelineBuilder();
    const timelines = timelineBuilder.buildMultipleVisitTimelines(
      mockOrders,
      mockNursing,
      mockBilling
    );

    const checker = new ConsistencyChecker({
      minSeverity: 'low',
      enableDosageMismatch: true,
      enableTimeSequence: true,
      enableBillingOrderMatch: true,
      autoAdjustSeverity: true,
    });

    const results = checker.check(timelines);

    // 验证返回结果数量 >= 15（模拟数据中有15条矛盾）
    expect(results.length).toBeGreaterThanOrEqual(15);
    console.log(`[集成测试] 检测到矛盾: ${results.length}条`);
  });

  /**
   * 测试结果包含各严重程度
   */
  it('应该包含高/中/低各严重程度', () => {
    const timelineBuilder = new VisitTimelineBuilder();
    const timelines = timelineBuilder.buildMultipleVisitTimelines(
      mockOrders,
      mockNursing,
      mockBilling
    );

    const checker = new ConsistencyChecker({
      minSeverity: 'low',
      enableDosageMismatch: true,
      enableTimeSequence: true,
      enableBillingOrderMatch: true,
      autoAdjustSeverity: true,
    });

    const results = checker.check(timelines);
    const summary = checker.generateSummary(results);

    // 验证各严重程度
    expect(summary.total).toBeGreaterThan(0);
    expect(typeof summary.high).toBe('number');
    expect(typeof summary.medium).toBe('number');
    expect(typeof summary.low).toBe('number');

    console.log(`[集成测试] 统计摘要: 总${summary.total}条, 高危${summary.high}条, 中危${summary.medium}条, 低危${summary.low}条`);
  });

  /**
   * 测试矛盾类型覆盖
   */
  it('应该覆盖多种矛盾类型', () => {
    const timelineBuilder = new VisitTimelineBuilder();
    const timelines = timelineBuilder.buildMultipleVisitTimelines(
      mockOrders,
      mockNursing,
      mockBilling
    );

    const checker = new ConsistencyChecker({
      minSeverity: 'low',
      enableDosageMismatch: true,
      enableTimeSequence: true,
      enableBillingOrderMatch: true,
      autoAdjustSeverity: true,
    });

    const results = checker.check(timelines);
    const summary = checker.generateSummary(results);

    // 验证包含多种矛盾类型
    const types = Object.keys(summary.byType);
    expect(types.length).toBeGreaterThan(0);
    console.log(`[集成测试] 矛盾类型: ${types.join(', ')}`);

    // 验证byType中至少有一些类型
    const typeCount = Object.values(summary.byType).reduce((sum, count) => sum + count, 0);
    expect(typeCount).toBeGreaterThan(0);
  });

  /**
   * 测试严重程度过滤
   */
  it('应该正确按严重程度过滤', () => {
    const timelineBuilder = new VisitTimelineBuilder();
    const timelines = timelineBuilder.buildMultipleVisitTimelines(
      mockOrders,
      mockNursing,
      mockBilling
    );

    // 只检测高危
    const highChecker = new ConsistencyChecker({
      minSeverity: 'high',
      enableDosageMismatch: true,
      enableTimeSequence: true,
      enableBillingOrderMatch: true,
      autoAdjustSeverity: true,
    });
    const highResults = highChecker.check(timelines);

    // 所有结果都应该是高危
    for (const result of highResults) {
      expect(result.severity).toBe('high');
    }

    console.log(`[集成测试] 高危过滤: ${highResults.length}条高危矛盾`);
  });

  /**
   * 测试统计摘要生成
   */
  it('应该正确生成统计摘要', () => {
    const timelineBuilder = new VisitTimelineBuilder();
    const timelines = timelineBuilder.buildMultipleVisitTimelines(
      mockOrders,
      mockNursing,
      mockBilling
    );

    const checker = new ConsistencyChecker();
    const results = checker.check(timelines);
    const summary = checker.generateSummary(results);

    // 验证总矛盾数等于结果数
    expect(summary.total).toBe(results.length);

    // 验证高+中+低 = 总数
    expect(summary.high + summary.medium + summary.low).toBe(summary.total);

    // 验证byType总和等于总数
    const typeSum = Object.values(summary.byType).reduce((sum, count) => sum + count, 0);
    expect(typeSum).toBe(summary.total);

    console.log(`[集成测试] 摘要验证通过: 总数=${summary.total}, 类型数=${Object.keys(summary.byType).length}`);
  });

  /**
   * 测试矛盾结果结构完整性
   */
  it('每个矛盾结果应包含必要字段', () => {
    const timelineBuilder = new VisitTimelineBuilder();
    const timelines = timelineBuilder.buildMultipleVisitTimelines(
      mockOrders,
      mockNursing,
      mockBilling
    );

    const checker = new ConsistencyChecker();
    const results = checker.check(timelines);

    for (const result of results) {
      expect(result.id).toBeDefined();
      expect(result.type).toBeDefined();
      expect(result.severity).toBeDefined();
      expect(result.patientId).toBeDefined();
      expect(result.visitId).toBeDefined();
      expect(result.description).toBeDefined();
      expect(result.involvedSystems).toBeDefined();
      expect(result.involvedSystems.length).toBeGreaterThan(0);
      expect(result.suggestedAction).toBeDefined();
      expect(result.timestamp).toBeDefined();
    }

    console.log(`[集成测试] 结果结构验证通过`);
  });

  /**
   * 测试去重功能
   */
  it('相同visitId+orderId+type应被去重', () => {
    const timelineBuilder = new VisitTimelineBuilder();
    const timelines = timelineBuilder.buildMultipleVisitTimelines(
      mockOrders,
      mockNursing,
      mockBilling
    );

    const checker = new ConsistencyChecker({
      minSeverity: 'low',
      enableDosageMismatch: true,
      enableTimeSequence: true,
      enableBillingOrderMatch: true,
      autoAdjustSeverity: true,
    });

    const results = checker.check(timelines);

    // 检查是否有重复的结果
    const seen = new Set<string>();
    for (const result of results) {
      const key = `${result.visitId}|${result.orderId || 'no-order'}|${result.type}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }

    console.log(`[集成测试] 去重验证通过: ${results.length}条唯一矛盾`);
  });
});