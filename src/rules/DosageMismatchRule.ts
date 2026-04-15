/**
 * 剂量差异检测规则
 * 检测医嘱开具剂量与护理实际执行剂量的差异
 */
import type { TimeAxis, UnifiedTimePoint } from '../timeline/TimeAxis';
import type { OrderRecord } from '../models/OrderRecord';
import type { NursingRecord } from '../models/NursingRecord';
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

export interface DosageMismatchRuleConfig {
  /** 剂量容差百分比（默认10%） */
  dosageTolerancePercent: number;
}

/**
 * 剂量差异检测规则
 */
export class DosageMismatchRule {
  private config: DosageMismatchRuleConfig;

  constructor(config?: Partial<DosageMismatchRuleConfig>) {
    this.config = {
      dosageTolerancePercent: config?.dosageTolerancePercent ?? 10,
    };
  }

  /**
   * 检测剂量差异
   * @param timeline 就诊时间轴
   * @returns 一致性结果列表
   */
  detect(timeline: TimeAxis): ConsistencyResult[] {
    const results: ConsistencyResult[] = [];

    // 遍历所有医嘱
    for (const [orderId, events] of timeline.ordersMap) {
      const orderEvents = events.filter(e => e.type === 'order');
      const nursingEvents = events.filter(e => e.type === 'nursing');

      if (orderEvents.length === 0 || nursingEvents.length === 0) {
        continue;
      }

      const orderRecord = orderEvents[0].rawRecord as unknown as OrderRecord;
      if (orderRecord.status === 'cancelled') {
        continue; // 已取消的医嘱不检测
      }

      // 对比每个护理执行记录与医嘱剂量
      for (const nursingEvent of nursingEvents) {
        const nursingRecord = nursingEvent.rawRecord as unknown as NursingRecord;
        const mismatch = this.checkDosageMatch(orderRecord, nursingRecord);

        if (mismatch) {
          results.push(this.createMismatchResult(timeline, orderRecord, nursingRecord, mismatch));
        }
      }
    }

    return results;
  }

  /**
   * 检查剂量是否匹配
   * @returns 差异信息，如果匹配则返回 null
   */
  private checkDosageMatch(
    order: OrderRecord,
    nursing: NursingRecord
  ): { diffPercent: number; severity: 'high' | 'medium' | 'low'; direction: 'over' | 'under' } | null {
    // 先归一化剂量
    const orderNormalized = MedicationConverter.normalize(order.dosage, order.unit);
    const nursingNormalized = MedicationConverter.normalize(nursing.actualDosage, nursing.actualUnit);

    // 检查单位是否可比较
    if (!MedicationConverter.areUnitsComparable(order.unit, nursing.actualUnit)) {
      // 单位不可比较时，不进行剂量差异检测
      return null;
    }

    // 计算差异百分比
    const diffPercent = MedicationConverter.calculateDosageDiffPercent(
      orderNormalized.value,
      nursingNormalized.value
    );

    // 判断是否在容差范围内
    if (Math.abs(diffPercent) <= this.config.dosageTolerancePercent) {
      return null; // 在容差范围内，视为正常
    }

    // 判断超出或低于
    const direction = diffPercent > 0 ? 'over' : 'under';

    // 根据差异百分比确定严重程度
    const absDiffPercent = Math.abs(diffPercent);
    let severity: 'high' | 'medium' | 'low';

    if (absDiffPercent >= SEVERITY_THRESHOLDS.DOSAGE_DIFF_HIGH_PERCENT) {
      severity = 'high';
    } else if (absDiffPercent >= SEVERITY_THRESHOLDS.DOSAGE_DIFF_MEDIUM_PERCENT) {
      severity = 'medium';
    } else {
      severity = 'low';
    }

    return { diffPercent, severity, direction };
  }

  /**
   * 创建剂量差异结果
   */
  private createMismatchResult(
    timeline: TimeAxis,
    order: OrderRecord,
    nursing: NursingRecord,
    mismatch: { diffPercent: number; severity: 'high' | 'medium' | 'low'; direction: 'over' | 'under' }
  ): ConsistencyResult {
    const directionText = mismatch.direction === 'over' ? '超量' : '剂量不足';
    const absDiffPercent = Math.abs(mismatch.diffPercent).toFixed(1);

    return {
      id: generateUUID(),
      type: 'dosage_mismatch',
      severity: mismatch.severity,
      patientId: timeline.patientId,
      visitId: timeline.visitId,
      orderId: order.orderId,
      description: `医嘱${order.medicationName}开具剂量${order.dosage}${order.unit}，` +
        `护理实际执行${nursing.actualDosage}${nursing.actualUnit}，` +
        `${directionText}${absDiffPercent}%（容差±${this.config.dosageTolerancePercent}%）`,
      involvedSystems: ['order', 'nursing'],
      suggestedAction: mismatch.direction === 'over'
        ? '请核查是否存在过度给药情况，确认是否为病情需要'
        : '请核查是否存在剂量不足情况，确认是否影响疗效',
      timestamp: new Date().toISOString(),
      rawData: {
        order: order as unknown as Record<string, unknown>,
        nursing: nursing as unknown as Record<string, unknown>,
      },
      extra: {
        dosageDiffPercent: mismatch.diffPercent,
      },
    };
  }

  /**
   * 计算两个剂量的差异百分比（公开方法）
   */
  calculateDosageDiff(order: OrderRecord, nursing: NursingRecord): number {
    const orderNormalized = MedicationConverter.normalize(order.dosage, order.unit);
    const nursingNormalized = MedicationConverter.normalize(nursing.actualDosage, nursing.actualUnit);

    return MedicationConverter.calculateDosageDiffPercent(
      orderNormalized.value,
      nursingNormalized.value
    );
  }

  /**
   * 判断差异是否在容差范围内
   */
  isWithinTolerance(diffPercent: number): boolean {
    return Math.abs(diffPercent) <= this.config.dosageTolerancePercent;
  }
}