/**
 * 就诊时间轴构建器
 * 以 visitId 为单位，对齐同一就诊内的医嘱、护理、计费记录
 */
import type { OrderRecord } from '../models/OrderRecord';
import type { NursingRecord } from '../models/NursingRecord';
import type { BillingRecord } from '../models/BillingRecord';
import type { TimeAxis, UnifiedTimePoint } from './TimeAxis';
import { parseTime, sortEventsByTime } from './TimeAxis';

/**
 * 就诊时间轴构建器
 */
export class VisitTimelineBuilder {
  /**
   * 构建单个就诊的时间轴
   */
  buildVisitTimeline(
    visitId: string,
    orders: OrderRecord[],
    nursingRecords: NursingRecord[],
    billingRecords: BillingRecord[]
  ): TimeAxis | null {
    // 过滤出当前就诊的记录
    const visitOrders = orders.filter((o) => o.visitId === visitId);
    const visitNursing = nursingRecords.filter((n) => n.visitId === visitId);
    const visitBilling = billingRecords.filter((b) => b.visitId === visitId);

    if (visitOrders.length === 0 && visitNursing.length === 0 && visitBilling.length === 0) {
      return null;
    }

    const patientId = visitOrders[0]?.patientId
      || visitNursing[0]?.patientId
      || visitBilling[0]?.patientId
      || '';

    // 构建事件列表
    const events: UnifiedTimePoint[] = [];

    // 添加医嘱事件
    for (const order of visitOrders) {
      events.push({
        time: order.administrationTime,
        timestamp: parseTime(order.administrationTime),
        type: 'order',
        recordId: order.orderId,
        visitId,
        patientId: order.patientId,
        rawRecord: order as unknown as Record<string, unknown>,
      });
    }

    // 添加护理事件
    for (const nursing of visitNursing) {
      events.push({
        time: nursing.actualAdministrationTime,
        timestamp: parseTime(nursing.actualAdministrationTime),
        type: 'nursing',
        recordId: nursing.recordId,
        visitId,
        patientId: nursing.patientId,
        rawRecord: nursing as unknown as Record<string, unknown>,
      });
    }

    // 添加计费事件
    for (const billing of visitBilling) {
      events.push({
        time: billing.billingTime,
        timestamp: parseTime(billing.billingTime),
        type: 'billing',
        recordId: billing.billingId,
        visitId,
        patientId: billing.patientId,
        rawRecord: billing as unknown as Record<string, unknown>,
      });
    }

    // 按时间排序
    const sortedEvents = sortEventsByTime(events);

    // 构建映射
    const ordersMap = this.buildOrdersMap(visitOrders, visitNursing, visitBilling);
    const nursingMap = this.buildNursingMap(visitOrders, visitNursing);
    const billingMap = this.buildBillingMap(visitOrders, visitBilling);

    return {
      patientId,
      visitId,
      events: sortedEvents,
      ordersMap,
      nursingMap,
      billingMap,
    };
  }

  /**
   * 批量构建多个就诊的时间轴
   */
  buildMultipleVisitTimelines(
    orders: OrderRecord[],
    nursingRecords: NursingRecord[],
    billingRecords: BillingRecord[]
  ): TimeAxis[] {
    // 收集所有唯一的 visitId
    const visitIds = new Set<string>();
    orders.forEach((o) => visitIds.add(o.visitId));
    nursingRecords.forEach((n) => visitIds.add(n.visitId));
    billingRecords.forEach((b) => visitIds.add(b.visitId));

    const timelines: TimeAxis[] = [];

    for (const visitId of visitIds) {
      const timeline = this.buildVisitTimeline(visitId, orders, nursingRecords, billingRecords);
      if (timeline) {
        timelines.push(timeline);
      }
    }

    return timelines;
  }

  /**
   * 构建医嘱到事件的映射
   * 以 orderId 为 key，关联同一医嘱的护理和计费事件
   */
  private buildOrdersMap(
    orders: OrderRecord[],
    nursingRecords: NursingRecord[],
    billingRecords: BillingRecord[]
  ): Map<string, UnifiedTimePoint[]> {
    const map = new Map<string, UnifiedTimePoint[]>();

    // 初始化所有医嘱
    for (const order of orders) {
      map.set(order.orderId, []);
    }

    // 关联护理记录
    for (const nursing of nursingRecords) {
      const events = map.get(nursing.orderId);
      if (events) {
        events.push({
          time: nursing.actualAdministrationTime,
          timestamp: parseTime(nursing.actualAdministrationTime),
          type: 'nursing',
          recordId: nursing.recordId,
          visitId: nursing.visitId,
          patientId: nursing.patientId,
          rawRecord: nursing as unknown as Record<string, unknown>,
        });
      }
    }

    // 关联计费记录
    for (const billing of billingRecords) {
      if (!billing.orderId) continue; // 跳过没有关联医嘱的计费记录
      const events = map.get(billing.orderId);
      if (events) {
        events.push({
          time: billing.billingTime,
          timestamp: parseTime(billing.billingTime),
          type: 'billing',
          recordId: billing.billingId,
          visitId: billing.visitId,
          patientId: billing.patientId,
          rawRecord: billing as unknown as Record<string, unknown>,
        });
      }
    }

    // 对每个医嘱的事件按时间排序
    for (const [orderId, events] of map) {
      map.set(orderId, sortEventsByTime(events));
    }

    return map;
  }

  /**
   * 构建护理记录到事件的映射
   */
  private buildNursingMap(
    orders: OrderRecord[],
    nursingRecords: NursingRecord[]
  ): Map<string, UnifiedTimePoint[]> {
    const map = new Map<string, UnifiedTimePoint[]>();

    // 以 orderId 为 key 组织护理记录
    for (const nursing of nursingRecords) {
      const existing = map.get(nursing.orderId) || [];
      existing.push({
        time: nursing.actualAdministrationTime,
        timestamp: parseTime(nursing.actualAdministrationTime),
        type: 'nursing',
        recordId: nursing.recordId,
        visitId: nursing.visitId,
        patientId: nursing.patientId,
        rawRecord: nursing as unknown as Record<string, unknown>,
      });
      map.set(nursing.orderId, existing);
    }

    // 对每个护理记录的事件按时间排序
    for (const [orderId, events] of map) {
      map.set(orderId, sortEventsByTime(events));
    }

    return map;
  }

  /**
   * 构建计费记录到事件的映射
   */
  private buildBillingMap(
    orders: OrderRecord[],
    billingRecords: BillingRecord[]
  ): Map<string, UnifiedTimePoint[]> {
    const map = new Map<string, UnifiedTimePoint[]>();

    // 以 orderId 为 key 组织计费记录
    for (const billing of billingRecords) {
      if (!billing.orderId) continue; // 跳过没有关联医嘱的计费记录
      const existing = map.get(billing.orderId) || [];
      existing.push({
        time: billing.billingTime,
        timestamp: parseTime(billing.billingTime),
        type: 'billing',
        recordId: billing.billingId,
        visitId: billing.visitId,
        patientId: billing.patientId,
        rawRecord: billing as unknown as Record<string, unknown>,
      });
      map.set(billing.orderId, existing);
    }

    // 对每个计费记录的事件按时间排序
    for (const [orderId, events] of map) {
      map.set(orderId, sortEventsByTime(events));
    }

    return map;
  }
}