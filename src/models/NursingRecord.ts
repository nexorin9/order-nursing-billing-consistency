/**
 * 护理执行记录模型
 */
import type { MedicationUnit, Route, NursingStatus, TimePoint } from './types';

export interface NursingRecord {
  /** 护理记录ID */
  recordId: string;
  /** 患者ID */
  patientId: string;
  /** 就诊ID */
  visitId: string;
  /** 对应医嘱ID */
  orderId: string;
  /** 药品/项目名称 */
  medicationName: string;
  /** 实际执行剂量 */
  actualDosage: number;
  /** 实际剂量单位 */
  actualUnit: MedicationUnit;
  /** 计划执行时间（来自医嘱） */
  administrationTime: TimePoint;
  /** 实际执行时间 */
  actualAdministrationTime: TimePoint;
  /** 执行护士ID */
  nurseId: string;
  /** 给药途径 */
  route: Route;
  /** 执行状态 */
  status: NursingStatus;
  /** 备注 */
  remark?: string;
}
