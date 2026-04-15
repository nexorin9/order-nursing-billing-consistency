/**
 * 时间序矛盾检测规则
 * 检测护理执行时间在医嘱时间之前、计费时间在执行时间之前等矛盾
 */
import type { TimeAxis } from '../timeline/TimeAxis';
import type { OrderRecord } from '../models/OrderRecord';
import type { NursingRecord } from '../models/NursingRecord';
import type { BillingRecord } from '../models/BillingRecord';
import type { ConsistencyResult } from '../models/ConsistencyResult';
import { parseTime, minutesBetween } from '../timeline/TimeAxis';
import { TimeToleranceConfig } from './TimeToleranceConfig';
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

export interface TimeSequenceRuleConfig {
  /** 时间容差配置 */
  toleranceConfig: TimeToleranceConfig;
}

/**
 * 时间序矛盾检测规则
 */
export class TimeSequenceRule {
  private toleranceConfig: TimeToleranceConfig;

  constructor(config?: TimeSequenceRuleConfig) {
    this.toleranceConfig = config?.toleranceConfig ?? new TimeToleranceConfig();
  }

  /**
   * 检测所有时间序矛盾
   * @param timeline 就诊时间轴
   * @returns 一致性结果列表
   */
  detect(timeline: TimeAxis): ConsistencyResult[] {
    const results: ConsistencyResult[] = [];

    // 1. 检测护理执行时间在医嘱时间之前的矛盾
    results.push(...this.detectTimeBeforeOrder(timeline));

    // 2. 检测计费时间在护理执行时间之前的矛盾
    results.push(...this.detectBillingBeforeExecution(timeline));

    // 3. 检测医嘱撤销后仍有执行记录的矛盾
    results.push(...this.detectOrderCancelledStillExecuted(timeline));

    return results;
  }

  /**
   * 检测护理执行时间在医嘱开具时间之前的矛盾
   */
  detectTimeBeforeOrder(timeline: TimeAxis): ConsistencyResult[] {
    const results: ConsistencyResult[] = [];

    for (const [orderId, events] of timeline.ordersMap) {
      const orderEvents = events.filter(e => e.type === 'order');
      const nursingEvents = events.filter(e => e.type === 'nursing');

      if (orderEvents.length === 0 || nursingEvents.length === 0) {
        continue;
      }

      const orderRecord = orderEvents[0].rawRecord as unknown as OrderRecord;
      const orderTime = parseTime(orderRecord.orderTime);

      for (const nursingEvent of nursingEvents) {
        const nursingRecord = nursingEvent.rawRecord as unknown as NursingRecord;
        const nursingTime = parseTime(nursingRecord.actualAdministrationTime);

        // 护理执行时间在医嘱开具时间之前
        if (nursingTime < orderTime) {
          const timeDiffMinutes = minutesBetween(
            nursingRecord.actualAdministrationTime,
            orderRecord.orderTime
          );

          results.push({
            id: generateUUID(),
            type: 'time_before_order',
            severity: timeDiffMinutes > 60 ? 'high' : timeDiffMinutes > 15 ? 'medium' : 'low',
            patientId: timeline.patientId,
            visitId: timeline.visitId,
            orderId: orderRecord.orderId,
            description: `护理执行时间（${nursingRecord.actualAdministrationTime}）早于医嘱开具时间（${orderRecord.orderTime}），提前了${timeDiffMinutes.toFixed(0)}分钟`,
            involvedSystems: ['order', 'nursing'],
            suggestedAction: '请核查是否为补录或时间录入错误，确认医嘱执行的有效性',
            timestamp: new Date().toISOString(),
            rawData: {
              order: orderRecord as unknown as Record<string, unknown>,
              nursing: nursingRecord as unknown as Record<string, unknown>,
            },
            extra: {
              timeDiffMinutes,
            },
          });
        }
      }
    }

    return results;
  }

  /**
   * 检测计费时间在护理执行时间之前的矛盾
   */
  detectBillingBeforeExecution(timeline: TimeAxis): ConsistencyResult[] {
    const results: ConsistencyResult[] = [];

    for (const [orderId, events] of timeline.ordersMap) {
      const nursingEvents = events.filter(e => e.type === 'nursing');
      const billingEvents = events.filter(e => e.type === 'billing');

      if (nursingEvents.length === 0 || billingEvents.length === 0) {
        continue;
      }

      for (const nursingEvent of nursingEvents) {
        const nursingRecord = nursingEvent.rawRecord as unknown as NursingRecord;
        const nursingTime = parseTime(nursingRecord.actualAdministrationTime);

        for (const billingEvent of billingEvents) {
          const billingRecord = billingEvent.rawRecord as unknown as BillingRecord;
          const billingTime = parseTime(billingRecord.billingTime);

          // 计费时间在护理执行时间之前
          if (billingTime < nursingTime) {
            const timeDiffMinutes = minutesBetween(
              billingRecord.billingTime,
              nursingRecord.actualAdministrationTime
            );

            // 检查是否超过容差
            const maxTolerance = this.toleranceConfig.getBillingBeforeOrderToleranceMinutes();
            if (timeDiffMinutes > maxTolerance) {
              results.push({
                id: generateUUID(),
                type: 'time_before_execution',
                severity: timeDiffMinutes > 60 ? 'high' : timeDiffMinutes > 30 ? 'medium' : 'low',
                patientId: timeline.patientId,
                visitId: timeline.visitId,
                orderId: orderId,
                description: `计费时间（${billingRecord.billingTime}）早于护理执行时间（${nursingRecord.actualAdministrationTime}），提前了${timeDiffMinutes.toFixed(0)}分钟`,
                involvedSystems: ['nursing', 'billing'],
                suggestedAction: '请核查是否存在先计费后执行的情况，确认计费记录的准确性',
                timestamp: new Date().toISOString(),
                rawData: {
                  nursing: nursingRecord as unknown as Record<string, unknown>,
                  billing: billingRecord as unknown as Record<string, unknown>,
                },
                extra: {
                  timeDiffMinutes,
                },
              });
            }
          }
        }
      }
    }

    return results;
  }

  /**
   * 检测医嘱撤销后仍有执行记录的矛盾
   */
  detectOrderCancelledStillExecuted(timeline: TimeAxis): ConsistencyResult[] {
    const results: ConsistencyResult[] = [];

    for (const [orderId, events] of timeline.ordersMap) {
      const orderEvents = events.filter(e => e.type === 'order');
      const nursingEvents = events.filter(e => e.type === 'nursing');

      if (orderEvents.length === 0 || nursingEvents.length === 0) {
        continue;
      }

      const orderRecord = orderEvents[0].rawRecord as unknown as OrderRecord;

      // 只检查已撤销的医嘱
      if (orderRecord.status !== 'cancelled') {
        continue;
      }

      // 获取医嘱撤销时间（如果可用）
      const orderCancelledTime = orderRecord.remark?.includes('撤销')
        ? parseTime(orderRecord.orderTime) // 简化处理：使用医嘱时间作为撤销时间参考
        : parseTime(orderRecord.orderTime);

      for (const nursingEvent of nursingEvents) {
        const nursingRecord = nursingEvent.rawRecord as unknown as NursingRecord;
        const nursingTime = parseTime(nursingRecord.actualAdministrationTime);

        // 护理执行时间在医嘱撤销之后
        if (nursingTime > orderCancelledTime) {
          const graceMinutes = this.toleranceConfig.getCancelledGraceMinutes();
          const timeDiffMinutes = minutesBetween(
            orderRecord.orderTime,
            nursingRecord.actualAdministrationTime
          );

          // 超过宽限时间才标记为异常
          if (timeDiffMinutes > graceMinutes) {
            results.push({
              id: generateUUID(),
              type: 'order_cancelled_executed',
              severity: timeDiffMinutes > 120 ? 'high' : timeDiffMinutes > 60 ? 'medium' : 'low',
              patientId: timeline.patientId,
              visitId: timeline.visitId,
              orderId: orderRecord.orderId,
              description: `医嘱已于${orderRecord.orderTime}撤销，但护理执行记录显示在${nursingRecord.actualAdministrationTime}仍有执行，时间差${timeDiffMinutes.toFixed(0)}分钟`,
              involvedSystems: ['order', 'nursing'],
              suggestedAction: '请核查是否为撤销前的执行记录补录，或系统数据同步延迟导致',
              timestamp: new Date().toISOString(),
              rawData: {
                order: orderRecord as unknown as Record<string, unknown>,
                nursing: nursingRecord as unknown as Record<string, unknown>,
              },
              extra: {
                timeDiffMinutes,
              },
            });
          }
        }
      }
    }

    return results;
  }
}