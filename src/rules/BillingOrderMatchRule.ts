/**
 * 计费-医嘱匹配规则
 * 检测计费项目与医嘱的对应关系，识别多计费、少计费等情况
 */
import type { TimeAxis, UnifiedTimePoint } from '../timeline/TimeAxis';
import type { OrderRecord } from '../models/OrderRecord';
import type { BillingRecord } from '../models/BillingRecord';
import type { ConsistencyResult } from '../models/ConsistencyResult';
import { MedicationConverter } from './MedicationConverter';
import { SEVERITY_THRESHOLDS } from './TimeToleranceConfig';
/**
 * 生成简单UUID
 */
function generateUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export interface BillingOrderMatchRuleConfig {
  /** 计费与医嘱数量的容差百分比 */
  quantityTolerancePercent: number;
}

/**
 * 计费-医嘱匹配规则
 */
export class BillingOrderMatchRule {
  private config: BillingOrderMatchRuleConfig;

  constructor(config?: BillingOrderMatchRuleConfig) {
    this.config = {
      quantityTolerancePercent: config?.quantityTolerancePercent ?? 10,
    };
  }

  /**
   * 检测计费与医嘱匹配矛盾
   * @param timeline 就诊时间轴
   * @returns 一致性结果列表
   */
  detect(timeline: TimeAxis): ConsistencyResult[] {
    const results: ConsistencyResult[] = [];

    for (const [orderId, events] of timeline.ordersMap) {
      const orderEvents = events.filter(e => e.type === 'order');
      const billingEvents = events.filter(e => e.type === 'billing');

      if (orderEvents.length === 0) {
        // 检查是否有无对应医嘱的计费记录
        for (const billingEvent of billingEvents) {
          const billingRecord = billingEvent.rawRecord as unknown as BillingRecord;
          if (billingRecord.orderId === orderId || !billingRecord.orderId) {
            results.push(this.createBillingWithoutOrderResult(timeline, billingRecord, orderId));
          }
        }
        continue;
      }

      const orderRecord = orderEvents[0].rawRecord as unknown as OrderRecord;

      if (orderRecord.status === 'cancelled') {
        continue; // 已取消的医嘱不检测
      }

      // 计算应计费数量
      const billableQty = this.calculateBillableQty(orderRecord);

      // 获取实际计费数量
      const actualBillingQty = this.calculateActualBillingQty(billingEvents);

      // 检测多计费
      const overBillingResult = this.detectOverBilling(
        timeline, orderRecord, billableQty, actualBillingQty, billingEvents
      );
      if (overBillingResult) {
        results.push(overBillingResult);
      }
    }

    return results;
  }

  /**
   * 计算医嘱应计费数量
   * 基于频次和疗程计算
   */
  calculateBillableQty(order: OrderRecord): number {
    // 获取频次对应的每日次数
    const dailyFrequency = MedicationConverter.frequencyConversion(order.frequency);

    if (dailyFrequency === 0) {
      // prn（按需）不计算应计费数量
      return 0;
    }

    // 简化计算：假设疗程为1天，返回单次剂量 * 频次
    // 实际应用中需要根据疗程计算
    const orderNormalized = MedicationConverter.normalize(order.dosage, order.unit);

    // 如果是固体剂型（tablet/capsule），剂量的数值就是数量
    if (['tablet', 'capsule'].includes(order.unit)) {
      return order.dosage * dailyFrequency;
    }

    // 如果是液体/注射剂型，按次计费
    return dailyFrequency;
  }

  /**
   * 计算实际计费数量
   */
  private calculateActualBillingQty(billingEvents: UnifiedTimePoint[]): number {
    let totalQty = 0;
    for (const event of billingEvents) {
      const billingRecord = event.rawRecord as unknown as BillingRecord;
      totalQty += billingRecord.quantity;
    }
    return totalQty;
  }

  /**
   * 检测多计费情况
   */
  private detectOverBilling(
    timeline: TimeAxis,
    order: OrderRecord,
    billableQty: number,
    actualBillingQty: number,
    billingEvents: UnifiedTimePoint[]
  ): ConsistencyResult | null {
    if (billableQty === 0) {
      // prn等不固定频次，跳过检测
      return null;
    }

    // 计算差异百分比
    const diffPercent = ((actualBillingQty - billableQty) / billableQty) * 100;

    // 在容差范围内视为正常
    if (Math.abs(diffPercent) <= this.config.quantityTolerancePercent) {
      return null;
    }

    // 多计费
    if (actualBillingQty > billableQty) {
      const overQty = actualBillingQty - billableQty;
      const overMoney = overQty * (billingEvents[0]?.rawRecord as unknown as BillingRecord)?.price || 0;

      // 根据涉及金额调整严重程度
      let severity: 'high' | 'medium' | 'low' = 'medium';
      if (overMoney >= SEVERITY_THRESHOLDS.MONEY_DIFF_THRESHOLD) {
        severity = 'high';
      } else if (overMoney < 50) {
        severity = 'low';
      }

      return {
        id: generateUUID(),
        type: 'billing_over_quantity',
        severity,
        patientId: timeline.patientId,
        visitId: timeline.visitId,
        orderId: order.orderId,
        description: `医嘱${order.medicationName}应计费${billableQty}次，实际计费${actualBillingQty}次，多计${overQty}次` +
          (overMoney > 0 ? `，涉及金额${overMoney.toFixed(2)}元` : ''),
        involvedSystems: ['order', 'billing'],
        suggestedAction: '请核查计费记录，确认是否存在重复计费或多计费情况',
        timestamp: new Date().toISOString(),
        rawData: {
          order: order as unknown as Record<string, unknown>,
        },
        extra: {
          moneyDiff: overMoney,
          dosageDiffPercent: diffPercent,
        },
      };
    }

    return null;
  }

  /**
   * 创建无对应医嘱的计费记录结果
   */
  private createBillingWithoutOrderResult(
    timeline: TimeAxis,
    billing: BillingRecord,
    orderId: string
  ): ConsistencyResult {
    const totalMoney = billing.quantity * billing.price;

    return {
      id: generateUUID(),
      type: 'billing_without_order',
      severity: totalMoney >= SEVERITY_THRESHOLDS.MONEY_DIFF_THRESHOLD ? 'high' : totalMoney >= 100 ? 'medium' : 'low',
      patientId: timeline.patientId,
      visitId: timeline.visitId,
      orderId: orderId || undefined,
      description: `计费项目"${billing.itemName}"（${billing.quantity}${billing.unit}，${totalMoney.toFixed(2)}元）无对应有效医嘱`,
      involvedSystems: ['billing'],
      suggestedAction: '请核查该计费记录是否有对应医嘱依据，确认计费合规性',
      timestamp: new Date().toISOString(),
      rawData: {
        billing: billing as unknown as Record<string, unknown>,
      },
      extra: {
        moneyDiff: totalMoney,
      },
    };
  }
}