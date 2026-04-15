/**
 * MedicationConverter 单元测试
 * 测试药品剂量换算规则库的单位换算、频次归一化、输液速度换算功能
 */
import { MedicationConverter } from '../MedicationConverter';
import type { OrderRecord } from '../../models/OrderRecord';
import type { NursingRecord } from '../../models/NursingRecord';

describe('MedicationConverter', () => {
  describe('unitConversion', () => {
    test('相同单位应返回原值', () => {
      expect(MedicationConverter.unitConversion(100, 'mg', 'mg')).toBe(100);
      expect(MedicationConverter.unitConversion(50, 'ml', 'ml')).toBe(50);
    });

    test('质量单位换算：mg -> g', () => {
      expect(MedicationConverter.unitConversion(1000, 'mg', 'g')).toBe(1);
      expect(MedicationConverter.unitConversion(500, 'mg', 'g')).toBe(0.5);
    });

    test('质量单位换算：g -> mg', () => {
      expect(MedicationConverter.unitConversion(1, 'g', 'mg')).toBe(1000);
      expect(MedicationConverter.unitConversion(0.5, 'g', 'mg')).toBe(500);
    });

    test('质量单位换算：mg -> μg', () => {
      expect(MedicationConverter.unitConversion(1, 'mg', 'μg')).toBe(1000);
      expect(MedicationConverter.unitConversion(0.5, 'mg', 'μg')).toBe(500);
    });

    test('质量单位换算：μg -> mg', () => {
      expect(MedicationConverter.unitConversion(1000, 'μg', 'mg')).toBe(1);
      expect(MedicationConverter.unitConversion(500, 'μg', 'mg')).toBe(0.5);
    });

    test('体积单位换算：ml -> L', () => {
      expect(MedicationConverter.unitConversion(1000, 'ml', 'L')).toBe(1);
      expect(MedicationConverter.unitConversion(500, 'ml', 'L')).toBe(0.5);
    });

    test('体积单位换算：L -> ml', () => {
      expect(MedicationConverter.unitConversion(1, 'L', 'ml')).toBe(1000);
      expect(MedicationConverter.unitConversion(0.5, 'L', 'ml')).toBe(500);
    });

    test('无法换算时应返回原值', () => {
      expect(MedicationConverter.unitConversion(100, 'tablet', 'ml')).toBe(100);
      expect(MedicationConverter.unitConversion(100, 'unknown', 'mg')).toBe(100);
    });
  });

  describe('frequencyConversion', () => {
    test('每日频次转换', () => {
      expect(MedicationConverter.frequencyConversion('qd')).toBe(1);
      expect(MedicationConverter.frequencyConversion('bid')).toBe(2);
      expect(MedicationConverter.frequencyConversion('tid')).toBe(3);
      expect(MedicationConverter.frequencyConversion('qid')).toBe(4);
    });

    test('间隔频次转换', () => {
      expect(MedicationConverter.frequencyConversion('q2h')).toBe(12);
      expect(MedicationConverter.frequencyConversion('q4h')).toBe(6);
      expect(MedicationConverter.frequencyConversion('q6h')).toBe(4);
      expect(MedicationConverter.frequencyConversion('q8h')).toBe(3);
      expect(MedicationConverter.frequencyConversion('q12h')).toBe(2);
    });

    test('特殊频次转换', () => {
      expect(MedicationConverter.frequencyConversion('prn')).toBe(0);
      expect(MedicationConverter.frequencyConversion('stat')).toBe(1);
      expect(MedicationConverter.frequencyConversion('once')).toBe(1);
    });

    test('未知频次应返回0', () => {
      expect(MedicationConverter.frequencyConversion('unknown' as any)).toBe(0);
    });
  });

  describe('infusionRateConversion', () => {
    test('ml/h -> 滴/min（标准滴系数20滴/ml）', () => {
      // (60ml/h * 20滴/ml) / 60min = 20滴/min
      expect(MedicationConverter.infusionRateConversion(60)).toBe(20);
      // (120ml/h * 20滴/ml) / 60min = 40滴/min
      expect(MedicationConverter.infusionRateConversion(120)).toBe(40);
      // (30ml/h * 20滴/ml) / 60min = 10滴/min
      expect(MedicationConverter.infusionRateConversion(30)).toBe(10);
    });

    test('零值输入返回零', () => {
      expect(MedicationConverter.infusionRateConversion(0)).toBe(0);
    });
  });

  describe('infusionRateReverseConversion', () => {
    test('滴/min -> ml/h', () => {
      // (20滴/min * 60min) / 20滴/ml = 60ml/h
      expect(MedicationConverter.infusionRateReverseConversion(20)).toBe(60);
      // (40滴/min * 60min) / 20滴/ml = 120ml/h
      expect(MedicationConverter.infusionRateReverseConversion(40)).toBe(120);
    });

    test('零值输入返回零', () => {
      expect(MedicationConverter.infusionRateReverseConversion(0)).toBe(0);
    });
  });

  describe('normalize', () => {
    test('质量单位归一化为 mg', () => {
      const result1 = MedicationConverter.normalize(1, 'g');
      expect(result1.value).toBe(1000);
      expect(result1.unit).toBe('mg');

      const result2 = MedicationConverter.normalize(500, 'mg');
      expect(result2.value).toBe(500);
      expect(result2.unit).toBe('mg');

      const result3 = MedicationConverter.normalize(0.5, 'g');
      expect(result3.value).toBe(500);
      expect(result3.unit).toBe('mg');
    });

    test('体积单位归一化为 ml', () => {
      const result1 = MedicationConverter.normalize(1, 'L');
      expect(result1.value).toBe(1000);
      expect(result1.unit).toBe('ml');

      const result2 = MedicationConverter.normalize(50, 'ml');
      expect(result2.value).toBe(50);
      expect(result2.unit).toBe('ml');
    });

    test('固体制剂单位保持原样', () => {
      const result = MedicationConverter.normalize(1, 'tablet');
      expect(result.value).toBe(1);
      expect(result.unit).toBe('tablet');
    });
  });

  describe('normalizeOrder', () => {
    test('归一化医嘱记录', () => {
      const order: OrderRecord = {
        orderId: 'ORD001',
        patientId: 'P001',
        visitId: 'V001',
        medicationName: '青霉素',
        dosage: 0.5,
        unit: 'g',
        administrationTime: '2024-01-15T08:00:00',
        frequency: 'bid',
        route: '静脉注射',
        doctorId: 'D001',
        orderTime: '2024-01-15T07:00:00',
      };

      const result = MedicationConverter.normalizeOrder(order);
      expect(result.value).toBe(500);
      expect(result.unit).toBe('mg');
    });
  });

  describe('normalizeNursing', () => {
    test('归一化护理记录', () => {
      const nursing: NursingRecord = {
        recordId: 'NR001',
        patientId: 'P001',
        visitId: 'V001',
        orderId: 'ORD001',
        medicationName: '青霉素',
        actualDosage: 480,
        actualUnit: 'mg',
        administrationTime: '2024-01-15T08:00:00',
        actualAdministrationTime: '2024-01-15T08:05:00',
        nurseId: 'N001',
        route: '静脉注射',
        status: '已执行',
      };

      const result = MedicationConverter.normalizeNursing(nursing);
      expect(result.value).toBe(480);
      expect(result.unit).toBe('mg');
    });
  });

  describe('calculateDosageDiffPercent', () => {
    test('正常差异计算', () => {
      // 基准100，实际150，差异+50%
      expect(MedicationConverter.calculateDosageDiffPercent(100, 150)).toBe(50);
      // 基准100，实际80，差异-20%
      expect(MedicationConverter.calculateDosageDiffPercent(100, 80)).toBe(-20);
      // 基准100，实际100，差异0%
      expect(MedicationConverter.calculateDosageDiffPercent(100, 100)).toBe(0);
    });

    test('基准为0的情况', () => {
      expect(MedicationConverter.calculateDosageDiffPercent(0, 0)).toBe(0);
      expect(MedicationConverter.calculateDosageDiffPercent(0, 100)).toBe(100);
    });
  });

  describe('areUnitsComparable', () => {
    test('质量单位之间可比较', () => {
      expect(MedicationConverter.areUnitsComparable('mg', 'g')).toBe(true);
      expect(MedicationConverter.areUnitsComparable('mg', 'μg')).toBe(true);
      expect(MedicationConverter.areUnitsComparable('g', 'U')).toBe(true);
    });

    test('体积单位之间可比较', () => {
      expect(MedicationConverter.areUnitsComparable('ml', 'L')).toBe(true);
      expect(MedicationConverter.areUnitsComparable('ml', 'ml')).toBe(true);
    });

    test('不同类型单位不可比较', () => {
      expect(MedicationConverter.areUnitsComparable('mg', 'ml')).toBe(false);
      expect(MedicationConverter.areUnitsComparable('tablet', 'ml')).toBe(false);
    });

    test('相同单位可比较', () => {
      expect(MedicationConverter.areUnitsComparable('tablet', 'tablet')).toBe(true);
    });
  });
});