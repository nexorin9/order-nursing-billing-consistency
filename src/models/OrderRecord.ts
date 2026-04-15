/**
 * 医嘱记录模型
 */
import type { MedicationUnit, Frequency, Route, TimePoint } from './types';

export interface OrderRecord {
  /** 医嘱ID */
  orderId: string;
  /** 患者ID */
  patientId: string;
  /** 就诊ID */
  visitId: string;
  /** 药品/项目名称 */
  medicationName: string;
  /** 剂量数值 */
  dosage: number;
  /** 剂量单位 */
  unit: MedicationUnit;
  /** 计划执行时间 */
  administrationTime: TimePoint;
  /** 频次 */
  frequency: Frequency;
  /** 给药途径 */
  route: Route;
  /** 开具医生ID */
  doctorId: string;
  /** 医嘱开具时间 */
  orderTime: TimePoint;
  /** 医嘱状态：active/cancelled/completed */
  status?: 'active' | 'cancelled' | 'completed';
  /** 备注 */
  remark?: string;
}
