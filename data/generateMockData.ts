/**
 * 模拟测试数据生成器
 * 生成包含正常数据和矛盾数据的医嘱-护理-计费三联数据集
 */
import * as fs from 'fs';
import * as path from 'path';

// ============= 类型定义 =============
type MedicationUnit = 'mg' | 'g' | 'ml' | 'L' | 'μg' | 'IU' | 'U' | 'drop' | 'tablet' | 'capsule';
type Frequency = 'qd' | 'bid' | 'tid' | 'qid' | 'q2h' | 'q4h' | 'q6h' | 'q8h' | 'q12h' | 'prn' | 'stat' | 'once';
type Route = '口服' | '静脉注射' | '静脉滴注' | '肌内注射' | '皮下注射' | '皮内注射' | '外用' | '吸入' | '鼻腔' | '直肠' | '其他';
type NursingStatus = '已执行' | '未执行' | '取消' | '拒绝' | '补执行';
type BillingType = '药品' | '检查' | '检验' | '治疗' | '手术' | '床位' | '护理' | '其他';

// ============= 辅助函数 =============
function padZero(n: number, len = 2): string {
  return n.toString().padStart(len, '0');
}

function generateTimePoint(date: Date): string {
  return `${date.getFullYear()}-${padZero(date.getMonth() + 1)}-${padZero(date.getDate())}T${padZero(date.getHours())}:${padZero(date.getMinutes())}:${padZero(date.getSeconds())}`;
}

function addHours(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * 60 * 60 * 1000);
}

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60 * 1000);
}

// ============= 基础数据池 =============
const medications = [
  { name: '注射用头孢呋辛钠', unit: 'g' as MedicationUnit, route: '静脉滴注' as Route, price: 28.5 },
  { name: '氯化钠注射液', unit: 'ml' as MedicationUnit, route: '静脉滴注' as Route, price: 3.2 },
  { name: '葡萄糖注射液', unit: 'ml' as MedicationUnit, route: '静脉滴注' as Route, price: 4.1 },
  { name: '注射用阿奇霉素', unit: 'mg' as MedicationUnit, route: '静脉滴注' as Route, price: 42.0 },
  { name: '布洛芬混悬液', unit: 'ml' as MedicationUnit, route: '口服' as Route, price: 18.5 },
  { name: '维生素C注射液', unit: 'ml' as MedicationUnit, route: '肌内注射' as Route, price: 1.2 },
  { name: '氨溴索注射液', unit: 'ml' as MedicationUnit, route: '静脉注射' as Route, price: 15.8 },
  { name: '泮托拉唑钠针', unit: 'mg' as MedicationUnit, route: '静脉滴注' as Route, price: 38.6 },
];

const deptNames = ['内科一病区', '内科二病区', '外科一病区', '外科二病区', '儿科病区', '急诊科', 'ICU'];
const doctors = ['D001', 'D002', 'D003', 'D004', 'D005'];
const nurses = ['N001', 'N002', 'N003', 'N004', 'N005'];
const frequencies: Frequency[] = ['qd', 'bid', 'tid', 'qid', 'q12h', 'q8h', 'q6h', 'stat', 'once'];

const frequencyToTimes: Record<Frequency, number> = {
  'qd': 1, 'bid': 2, 'tid': 3, 'qid': 4,
  'q2h': 12, 'q4h': 6, 'q6h': 4, 'q8h': 3, 'q12h': 2,
  'prn': 2, 'stat': 1, 'once': 1
};

// ============= 数据生成函数 =============
function generatePatientId(index: number): string {
  return `P${padZero(index, 6)}`;
}

function generateVisitId(patientIndex: number, visitIndex: number): string {
  return `V${padZero(patientIndex, 6)}${padZero(visitIndex, 3)}`;
}

function generateOrderId(patientIndex: number, visitIndex: number, orderIndex: number): string {
  return `ORD${padZero(patientIndex, 4)}${padZero(visitIndex, 3)}${padZero(orderIndex, 3)}`;
}

function generateRecordId(prefix: string, index: number): string {
  return `${prefix}${padZero(index, 8)}`;
}

// ============= 正常数据生成 =============
interface GeneratedData {
  orders: any[];
  nursing: any[];
  billing: any[];
}

function generateNormalData(data: GeneratedData, startIndex: number, count: number): number {
  let idx = startIndex;

  for (let i = 0; i < count; i++) {
    const patientId = generatePatientId(idx);
    const visitId = generateVisitId(idx, 1);
    const baseDate = new Date(2024, 0, 15, 8, 0, 0); // 2024-01-15 08:00:00

    // 1-2 orders per patient
    const numOrders = Math.random() > 0.5 ? 2 : 1;

    for (let o = 0; o < numOrders; o++) {
      const med = medications[Math.floor(Math.random() * medications.length)];
      const freq = frequencies[Math.floor(Math.random() * frequencies.length)];
      const timesPerDay = frequencyToTimes[freq];
      const orderTime = addHours(baseDate, -24); // 医嘱开具时间比执行早24小时
      const orderId = generateOrderId(idx, 1, o + 1);

      // 医嘱记录
      const orderDosage = Math.round((Math.random() * 5 + 1) * 10) / 10; // 1-6g or ml
      data.orders.push({
        orderId,
        patientId,
        visitId,
        medicationName: med.name,
        dosage: orderDosage,
        unit: med.unit,
        administrationTime: generateTimePoint(baseDate),
        frequency: freq,
        route: med.route,
        doctorId: doctors[Math.floor(Math.random() * doctors.length)],
        orderTime: generateTimePoint(orderTime),
        status: 'active'
      });

      // 护理执行记录
      for (let t = 0; t < timesPerDay; t++) {
        const execTime = addHours(baseDate, t * (24 / timesPerDay));
        data.nursing.push({
          recordId: generateRecordId('NR', idx * 100 + o * 10 + t),
          patientId,
          visitId,
          orderId,
          medicationName: med.name,
          actualDosage: orderDosage,
          actualUnit: med.unit,
          administrationTime: generateTimePoint(execTime),
          actualAdministrationTime: generateTimePoint(addMinutes(execTime, Math.floor(Math.random() * 10) - 5)), // ±5分钟偏差
          nurseId: nurses[Math.floor(Math.random() * nurses.length)],
          route: med.route,
          status: '已执行'
        });

        // 计费记录
        data.billing.push({
          billingId: generateRecordId('BR', idx * 100 + o * 10 + t),
          patientId,
          visitId,
          orderId,
          itemName: med.name,
          quantity: 1,
          unit: med.unit,
          price: med.price,
          billingTime: generateTimePoint(addMinutes(execTime, 5)), // 执行后5分钟计费
          billingType: '药品',
          deptName: deptNames[Math.floor(Math.random() * deptNames.length)]
        });
      }
    }

    idx++;
  }

  return idx;
}

// ============= 剂量不一致数据生成 =============
function generateDosageMismatchData(data: GeneratedData, startIndex: number): number {
  let idx = startIndex;

  for (let i = 0; i < 5; i++) {
    const patientId = generatePatientId(idx);
    const visitId = generateVisitId(idx, 1);
    const baseDate = new Date(2024, 0, 16, 9, 0, 0); // 2024-01-16 09:00:00
    const med = medications[i % medications.length];
    const orderId = generateOrderId(idx, 1, 1);

    // 医嘱剂量
    const orderDosage = 100; // mg
    data.orders.push({
      orderId,
      patientId,
      visitId,
      medicationName: med.name,
      dosage: orderDosage,
      unit: 'mg',
      administrationTime: generateTimePoint(baseDate),
      frequency: 'bid',
      route: med.route,
      doctorId: doctors[0],
      orderTime: generateTimePoint(addHours(baseDate, -2)),
      status: 'active'
    });

    // 护理执行剂量不一致（过量或不足）
    const isOverdose = i % 2 === 0;
    const actualDosage = isOverdose ? 150 : 60; // ±50%偏差
    data.nursing.push({
      recordId: generateRecordId('NR', idx * 100 + 1),
      patientId,
      visitId,
      orderId,
      medicationName: med.name,
      actualDosage,
      actualUnit: 'mg',
      administrationTime: generateTimePoint(baseDate),
      actualAdministrationTime: generateTimePoint(baseDate),
      nurseId: nurses[0],
      route: med.route,
      status: '已执行'
    });

    // 计费（按实际执行剂量）
    data.billing.push({
      billingId: generateRecordId('BR', idx * 100 + 1),
      patientId,
      visitId,
      orderId,
      itemName: med.name,
      quantity: 1,
      unit: 'mg',
      price: med.price * (actualDosage / 100),
      billingTime: generateTimePoint(addMinutes(baseDate, 5)),
      billingType: '药品',
      deptName: deptNames[0]
    });

    idx++;
  }

  return idx;
}

// ============= 时间序矛盾数据生成 =============
function generateTimeSequenceData(data: GeneratedData, startIndex: number): number {
  let idx = startIndex;

  for (let i = 0; i < 5; i++) {
    const patientId = generatePatientId(idx);
    const visitId = generateVisitId(idx, 1);
    const baseDate = new Date(2024, 0, 17, 10, 0, 0);
    const med = medications[(i + 2) % medications.length];
    const orderId = generateOrderId(idx, 1, 1);

    data.orders.push({
      orderId,
      patientId,
      visitId,
      medicationName: med.name,
      dosage: 50,
      unit: 'mg',
      administrationTime: generateTimePoint(baseDate),
      frequency: 'qd',
      route: med.route,
      doctorId: doctors[1],
      orderTime: generateTimePoint(addHours(baseDate, -1)),
      status: 'active'
    });

    if (i === 0) {
      // 护理执行时间在医嘱时间之前
      data.nursing.push({
        recordId: generateRecordId('NR', idx * 100 + 1),
        patientId,
        visitId,
        orderId,
        medicationName: med.name,
        actualDosage: 50,
        actualUnit: 'mg',
        administrationTime: generateTimePoint(baseDate),
        actualAdministrationTime: generateTimePoint(addHours(baseDate, -2)), // 早于医嘱时间
        nurseId: nurses[1],
        route: med.route,
        status: '已执行'
      });
    } else if (i === 1) {
      // 计费时间在执行时间之前
      data.nursing.push({
        recordId: generateRecordId('NR', idx * 100 + 1),
        patientId,
        visitId,
        orderId,
        medicationName: med.name,
        actualDosage: 50,
        actualUnit: 'mg',
        administrationTime: generateTimePoint(baseDate),
        actualAdministrationTime: generateTimePoint(baseDate),
        nurseId: nurses[1],
        route: med.route,
        status: '已执行'
      });

      data.billing.push({
        billingId: generateRecordId('BR', idx * 100 + 1),
        patientId,
        visitId,
        orderId,
        itemName: med.name,
        quantity: 1,
        unit: 'mg',
        price: med.price,
        billingTime: generateTimePoint(addHours(baseDate, -1)), // 早于执行时间
        billingType: '药品',
        deptName: deptNames[1]
      });
    } else if (i === 2) {
      // 医嘱撤销后仍有执行记录
      data.orders[0] = { ...data.orders[data.orders.length - 1], status: 'cancelled' };
      data.orders[data.orders.length - 1].status = 'cancelled';

      data.nursing.push({
        recordId: generateRecordId('NR', idx * 100 + 1),
        patientId,
        visitId,
        orderId,
        medicationName: med.name,
        actualDosage: 50,
        actualUnit: 'mg',
        administrationTime: generateTimePoint(baseDate),
        actualAdministrationTime: generateTimePoint(addHours(baseDate, 1)), // 晚于医嘱撤销
        nurseId: nurses[1],
        route: med.route,
        status: '已执行'
      });
    } else if (i === 3) {
      // 时间完全倒置
      data.nursing.push({
        recordId: generateRecordId('NR', idx * 100 + 1),
        patientId,
        visitId,
        orderId,
        medicationName: med.name,
        actualDosage: 50,
        actualUnit: 'mg',
        administrationTime: generateTimePoint(baseDate),
        actualAdministrationTime: generateTimePoint(addHours(baseDate, -3)),
        nurseId: nurses[1],
        route: med.route,
        status: '已执行'
      });
    } else {
      // 执行时间远超计划时间（>2小时偏差）
      data.nursing.push({
        recordId: generateRecordId('NR', idx * 100 + 1),
        patientId,
        visitId,
        orderId,
        medicationName: med.name,
        actualDosage: 50,
        actualUnit: 'mg',
        administrationTime: generateTimePoint(baseDate),
        actualAdministrationTime: generateTimePoint(addHours(baseDate, 3)), // 晚3小时
        nurseId: nurses[1],
        route: med.route,
        status: '补执行'
      });
    }

    idx++;
  }

  return idx;
}

// ============= 计费与医嘱不符数据生成 =============
function generateBillingMismatchData(data: GeneratedData, startIndex: number): number {
  let idx = startIndex;

  for (let i = 0; i < 5; i++) {
    const patientId = generatePatientId(idx);
    const visitId = generateVisitId(idx, 1);
    const baseDate = new Date(2024, 0, 18, 8, 0, 0);
    const med = medications[(i + 4) % medications.length];
    const orderId = generateOrderId(idx, 1, 1);

    // 医嘱：bid，疗程3天，总共6次
    data.orders.push({
      orderId,
      patientId,
      visitId,
      medicationName: med.name,
      dosage: 75,
      unit: 'mg',
      administrationTime: generateTimePoint(baseDate),
      frequency: 'bid',
      route: med.route,
      doctorId: doctors[2],
      orderTime: generateTimePoint(addHours(baseDate, -24)),
      status: 'active'
    });

    // 护理执行记录只有4次（应有6次）
    const execCount = i < 2 ? 4 : 6; // 前两个少计费，后两个正常
    for (let t = 0; t < execCount; t++) {
      const execTime = addHours(baseDate, t * 12);
      data.nursing.push({
        recordId: generateRecordId('NR', idx * 100 + t),
        patientId,
        visitId,
        orderId,
        medicationName: med.name,
        actualDosage: 75,
        actualUnit: 'mg',
        administrationTime: generateTimePoint(execTime),
        actualAdministrationTime: generateTimePoint(execTime),
        nurseId: nurses[2],
        route: med.route,
        status: '已执行'
      });
    }

    // 计费：多计费（bid 3天应6次，但计费8次）
    const billingCount = i < 3 ? 8 : 6; // 前三个多计费
    for (let t = 0; t < billingCount; t++) {
      const billingTime = addHours(baseDate, t * 12 - (i < 3 ? 0 : 0));
      data.billing.push({
        billingId: generateRecordId('BR', idx * 100 + t),
        patientId,
        visitId,
        orderId,
        itemName: med.name,
        quantity: 1,
        unit: 'mg',
        price: med.price,
        billingTime: generateTimePoint(billingTime),
        billingType: '药品',
        deptName: deptNames[2]
      });
    }

    idx++;
  }

  return idx;
}

// ============= CSV 写入函数 =============
function writeCsv(filename: string, data: any[]): void {
  if (data.length === 0) {
    fs.writeFileSync(filename, '', 'utf8');
    return;
  }

  const headers = Object.keys(data[0]);
  const csvContent = [
    headers.join(','),
    ...data.map(row =>
      headers.map(h => {
        const val = row[h];
        if (val === undefined || val === null) return '';
        const str = String(val);
        // 如果包含逗号、引号或换行，需要用双引号包裹
        if (str.includes(',') || str.includes('"') || str.includes('\n')) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      }).join(',')
    )
  ].join('\n');

  fs.writeFileSync(filename, '\ufeff' + csvContent, 'utf8'); // BOM for Excel
}

// ============= 主函数 =============
function main(): void {
  const dataDir = __dirname;
  const data: GeneratedData = {
    orders: [],
    nursing: [],
    billing: []
  };

  console.log('开始生成模拟数据...');
  console.log('');

  // 生成正常数据 20条
  console.log('1. 生成正常数据 (20条就诊记录)...');
  let nextIndex = 1;
  nextIndex = generateNormalData(data, nextIndex, 20);
  console.log(`   正常数据生成完成，当前记录数: 医嘱=${data.orders.length}, 护理=${data.nursing.length}, 计费=${data.billing.length}`);

  // 剂量不一致数据 5条
  console.log('2. 生成剂量不一致数据 (5条)...');
  nextIndex = generateDosageMismatchData(data, nextIndex);
  console.log(`   剂量不一致数据生成完成，当前记录数: 医嘱=${data.orders.length}, 护理=${data.nursing.length}, 计费=${data.billing.length}`);

  // 时间序矛盾数据 5条
  console.log('3. 生成时间序矛盾数据 (5条)...');
  nextIndex = generateTimeSequenceData(data, nextIndex);
  console.log(`   时间序矛盾数据生成完成，当前记录数: 医嘱=${data.orders.length}, 护理=${data.nursing.length}, 计费=${data.billing.length}`);

  // 计费与医嘱不符数据 5条
  console.log('4. 生成计费与医嘱不符数据 (5条)...');
  nextIndex = generateBillingMismatchData(data, nextIndex);
  console.log(`   计费不符数据生成完成，当前记录数: 医嘱=${data.orders.length}, 护理=${data.nursing.length}, 计费=${data.billing.length}`);

  console.log('');
  console.log('写入 CSV 文件...');

  // 写入文件
  writeCsv(path.join(dataDir, 'mock_orders.csv'), data.orders);
  console.log(`   mock_orders.csv: ${data.orders.length} 条医嘱记录`);

  writeCsv(path.join(dataDir, 'mock_nursing.csv'), data.nursing);
  console.log(`   mock_nursing.csv: ${data.nursing.length} 条护理记录`);

  writeCsv(path.join(dataDir, 'mock_billing.csv'), data.billing);
  console.log(`   mock_billing.csv: ${data.billing.length} 条计费记录`);

  console.log('');
  console.log('模拟数据生成完成！');
  console.log('');
  console.log('数据统计:');
  console.log(`  - 总患者数: ${nextIndex - 1}`);
  console.log(`  - 矛盾样例: 剂量不一致=5, 时间序矛盾=5, 计费不符=5`);
  console.log(`  - 正常数据: 20条就诊记录`);
  console.log('');
  console.log('可通过 PatientId+VisitId 关联三份数据');
}

// 执行
main();
