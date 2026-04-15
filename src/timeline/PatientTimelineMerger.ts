/**
 * 患者时间线合并器
 * 合并同一患者多次就诊的时间线
 */
import type { TimeAxis, PatientTimeline } from './TimeAxis';

/**
 * 患者时间线合并器
 */
export class PatientTimelineMerger {
  /**
   * 将多个就诊时间轴按患者合并
   */
  mergeTimelines(timelines: TimeAxis[]): PatientTimeline[] {
    // 按 patientId 分组
    const patientMap = new Map<string, TimeAxis[]>();

    for (const timeline of timelines) {
      const existing = patientMap.get(timeline.patientId) || [];
      existing.push(timeline);
      patientMap.set(timeline.patientId, existing);
    }

    // 转换为 PatientTimeline 数组
    const result: PatientTimeline[] = [];

    for (const [patientId, visitTimelines] of patientMap) {
      // 对每次就诊按时间排序
      const sortedVisits = visitTimelines.sort((a, b) => {
        const aTime = a.events[0]?.timestamp || 0;
        const bTime = b.events[0]?.timestamp || 0;
        return aTime - bTime;
      });

      result.push({
        patientId,
        visits: sortedVisits,
      });
    }

    return result;
  }

  /**
   * 根据患者ID获取其所有时间线
   */
  getPatientTimeline(
    patientId: string,
    timelines: TimeAxis[]
  ): PatientTimeline | null {
    const patientTimelines = timelines.filter((t) => t.patientId === patientId);

    if (patientTimelines.length === 0) {
      return null;
    }

    // 对每次就诊按时间排序
    const sortedVisits = patientTimelines.sort((a, b) => {
      const aTime = a.events[0]?.timestamp || 0;
      const bTime = b.events[0]?.timestamp || 0;
      return aTime - bTime;
    });

    return {
      patientId,
      visits: sortedVisits,
    };
  }

  /**
   * 获取患者就诊次数
   */
  getVisitCount(patientId: string, timelines: TimeAxis[]): number {
    return timelines.filter((t) => t.patientId === patientId).length;
  }

  /**
   * 获取所有患者ID列表
   */
  getAllPatientIds(timelines: TimeAxis[]): string[] {
    const patientIds = new Set<string>();
    for (const timeline of timelines) {
      patientIds.add(timeline.patientId);
    }
    return Array.from(patientIds);
  }

  /**
   * 检查患者是否有跨就诊的连续用药
   */
  findCrossVisitMedications(patientTimeline: PatientTimeline): string[] {
    const medications = new Map<string, { visitId: string; lastEndTime: number }>();
    const crossVisitMeds: string[] = [];

    for (const visit of patientTimeline.visits) {
      // 遍历每个医嘱
      for (const [orderId, events] of visit.ordersMap) {
        if (events.length === 0) continue;

        const firstEvent = events[0];
        const lastEvent = events[events.length - 1];
        const medicationName = (firstEvent.rawRecord as { medicationName?: string })?.medicationName || orderId;

        const existing = medications.get(medicationName);
        if (existing) {
          // 存在跨就诊的同名药物
          crossVisitMeds.push(medicationName);
        }
        medications.set(medicationName, {
          visitId: visit.visitId,
          lastEndTime: lastEvent.timestamp,
        });
      }
    }

    return crossVisitMeds;
  }
}