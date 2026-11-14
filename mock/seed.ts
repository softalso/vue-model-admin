/**
 * 种子数据生成器：data/*.json 首次不存在时由 JsonDb 调用写盘。
 *
 * 设计目标：给「字段类型图谱」喂数据——每张表刻意覆盖不同类型字段
 * （字符串/长文本/金额/百分比/枚举/布尔/日期/日期时间/头像/图片/标签数组/嵌套对象/嵌套数组），
 * 便于前端 CRUD 引擎与表格、表单控件测试边界。
 * 生成采用确定性模运算（i 派生），保证每次播种结果稳定、可复现。
 */
import type {
  ArticleRow,
  ContactRow,
  InvoiceRow,
  LogRow,
  OrderRow,
  ProductRow,
  TaskRow,
  UserRow,
} from './types.ts'

/** 日期 2025-MM-DD（+day 偏移，模拟不同创建时间） */
export function makeDate(i: number, year = 2025): string {
  const month = String((i % 12) + 1).padStart(2, '0')
  const day = String((i % 27) + 1).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** 日期时间 2025-MM-DD HH:mm:ss */
export function makeDateTime(i: number, hour = 9): string {
  const date = makeDate(i)
  const hh = String((hour + (i % 12)) % 24).padStart(2, '0')
  const mm = String((i * 7) % 60).padStart(2, '0')
  const ss = String((i * 13) % 60).padStart(2, '0')
  return `${date} ${hh}:${mm}:${ss}`
}

const USER_NAMES = [
  '张伟',
  '王芳',
  '李娜',
  '刘洋',
  '陈静',
  '杨帆',
  '赵磊',
  '黄敏',
  '周涛',
  '吴茜',
  '徐鹏',
  '孙丽',
  '马超',
  '朱琳',
  '胡军',
  '郭雪',
  '何平',
  '高翔',
  '林燕',
  '罗勇',
  '郑爽',
  '梁蕾',
  '谢伟',
  '宋琳',
] as const

const DEPTS = ['研发部', '产品部', '市场部', '财务部', '行政部'] as const
const ROLES = ['admin', 'editor', 'viewer'] as const
const GENDERS = ['male', 'female', 'unknown'] as const

export function seedUsers(): UserRow[] {
  return Array.from({ length: 26 }, (_, i) => {
    const name = USER_NAMES[i % USER_NAMES.length]
    const id = i + 1
    return {
      id,
      username: `user_${String(id).padStart(3, '0')}`,
      name,
      avatar: `/images/avatars/avatar-${(i % 8) + 1}.svg`,
      gender: GENDERS[i % GENDERS.length],
      email: `u${id}@example.com`,
      phone: `138${String(10000000 + i * 1234567).slice(0, 8)}`,
      dept: DEPTS[i % DEPTS.length],
      role: ROLES[i % ROLES.length],
      tags: i % 3 === 0 ? ['核心', '讲师'] : i % 3 === 1 ? ['新人'] : ['核心', '作者'],
      balance: 100 + ((i * 357) % 90000) / 100,
      score: (i * 37) % 1000,
      status: i % 3 === 0 ? 'active' : 'inactive',
      isVip: i % 4 === 0,
      birthDate: makeDate(i * 5, 1995),
      lastLoginAt: makeDateTime(i * 3, 20),
      remark: i % 3 === 0 ? '负责核心模块迭代与架构评审，有跨团队协作经验。' : '',
      createdAt: makeDate(i),
    }
  })
}

const MERCHANTS = [
  '星巴克',
  '盒马鲜生',
  '美团买菜',
  '瑞幸咖啡',
  '山姆会员店',
  '永辉超市',
  '大润发',
  '每日优鲜',
] as const
const ITEM_NAMES = ['拿铁大杯', '燕麦奶', '山核桃拿铁', '冰美式', '芝士贝果', '轻食沙拉'] as const
const ORDER_STATUS = ['pending', 'paid', 'shipped', 'completed', 'cancelled'] as const
const PAY_METHODS = ['alipay', 'wechat', 'card', 'cod'] as const

export function seedOrders(): OrderRow[] {
  return Array.from({ length: 30 }, (_, i) => {
    const id = i + 1
    const amount = 50 + ((i * 137) % 950)
    const discount = i % 5 === 0 ? 90 : 100
    const payAmount = Math.round((amount * discount) / 100)
    return {
      id,
      orderNo: `D${String(id).padStart(6, '0')}`,
      merchant: MERCHANTS[i % MERCHANTS.length],
      amount,
      payAmount,
      discount,
      status: ORDER_STATUS[i % ORDER_STATUS.length],
      payMethod: PAY_METHODS[i % PAY_METHODS.length],
      paidAt: makeDateTime(i * 2),
      shippedAt: makeDateTime(i * 2 + 1, 14),
      receiver: {
        name: USER_NAMES[(i * 3) % USER_NAMES.length],
        phone: `139${String(5000000 + i * 345678).slice(0, 8)}`,
        address: `${['北京市朝阳区', '上海市浦东新区', '杭州市西湖区', '广州市天河区'][i % 4]}中关村商圈 ${i} 栋 ${i * 7} 号`,
      },
      items: Array.from({ length: 1 + (i % 3) }, (_x, j) => ({
        sku: `SKU-${String(id).padStart(4, '0')}-${j + 1}`,
        name: ITEM_NAMES[(i + j) % ITEM_NAMES.length],
        qty: 1 + ((i + j) % 4),
        price: 18 + ((i * 11 + j * 7) % 40),
      })),
      priority: i % 5 === 0,
      rating: 3 + (i % 3),
      tags: i % 4 === 0 ? ['加急'] : i % 4 === 1 ? ['企业订单'] : [],
      remark: i % 4 === 0 ? '客户要求尽快配送至前台。' : '',
      createdAt: makeDate(i),
    }
  })
}

const CATEGORIES = ['食品饮料', '家用电器', '数码配件', '美妆个护', '图书文娱'] as const
const BRANDS = ['果丰', '青禾', '极数', '云裳', '阅享', '能量'] as const
const COLORS = ['奶白', '曜石黑', '雾霾蓝', '苏梅粉'] as const

export function seedProducts(): ProductRow[] {
  return Array.from({ length: 24 }, (_, i) => {
    const id = i + 1
    const price = 9.9 + ((i * 61) % 990) / 10
    return {
      id,
      name: `${BRANDS[i % BRANDS.length]}${(i % 5) + 1}号`,
      category: CATEGORIES[i % CATEGORIES.length],
      brand: BRANDS[i % BRANDS.length],
      sku: `P-${String(i + 10001)}-${String((i * 73) % 999)}`,
      price,
      cost: Math.round(((price * 6) / 10) * 10) / 10,
      stock: (i * 37) % 500,
      safeStock: 30,
      sales: 100 + ((i * 97) % 9000),
      rating: 85 + ((i * 3) % 15),
      weight: 120 + ((i * 47) % 800),
      cover: `/images/covers/cover-${((id - 1) % 6) + 1}.svg`,
      status: i % 2 === 0 ? 'on' : 'off',
      tags: i % 3 === 0 ? ['热销', '新品'] : i % 3 === 1 ? ['限时折扣'] : [],
      attributes: {
        color: COLORS[i % COLORS.length],
        size: `${[1, 2, 3, 5][i % 4]}L`,
        battery: '5000mAh',
      },
      description:
        i % 2 === 0
          ? '主打便携与长续航，覆盖日常通勤与轻度户外场景，支持快充协议。'
          : '面向专业场景的高性价比款，做工扎实，参数均衡，适合入门升级。',
      publishedAt: makeDateTime(i * 4, 10),
      createdAt: makeDate(i),
    }
  })
}

const CONTACT_NAMES = [
  '陈曦',
  '刘敏',
  '杨志',
  '赵倩',
  '黄磊',
  '周颖',
  '吴桐',
  '徐浩',
  '孙悦',
  '马骏',
  '朱婷',
  '胡南',
  '郭晨',
  '何静',
  '高远',
  '林青',
] as const
const COMPANIES = ['云起科技', '恒达贸易', '联创信息', '星辉传媒', '中博电子'] as const
const REGIONS = ['华东', '华南', '华北', '西南', '西北'] as const
const LEVELS = ['common', 'important', 'core'] as const

export function seedContacts(): ContactRow[] {
  return Array.from({ length: 22 }, (_, i) => {
    const id = i + 1
    return {
      id,
      name: CONTACT_NAMES[i % CONTACT_NAMES.length],
      avatar: `/images/avatars/avatar-${((i + 3) % 8) + 1}.svg`,
      gender: GENDERS[i % GENDERS.length],
      company: COMPANIES[i % COMPANIES.length],
      title: ['采购经理', '产品负责人', '商务总监', '渠道专员'][i % 4],
      phone: `13${String(700000000 + i * 1371000).slice(0, 9)}`,
      email: `c${id}@partner.com`,
      wechat: `wx_${id}_${i * 7}`,
      region: REGIONS[i % REGIONS.length],
      level: LEVELS[i % LEVELS.length],
      status: i % 3 === 1 ? 'active' : 'inactive',
      hasCooperation: i % 4 === 0,
      visitCount: (i * 53) % 200,
      lastContactAt: makeDateTime(i * 5, 16),
      note: i % 3 === 1 ? '意向度较高，近期有采购计划，促成合作后加强跟进。' : '',
      createdAt: makeDate(i),
    }
  })
}

const ARTICLE_TITLES = [
  'Vue 3 组合式 API 最佳实践',
  'Ant Design 设计语言解析',
  'Tailwind 与主题 Token 协同',
  '服务端分页的边界与陷阱',
  '类型系统与页面层解耦',
  '富文本场景下的编辑器选型',
] as const
const ARTICLE_CATEGORIES = ['技术', '产品', '运营', '公告'] as const
const ARTICLE_STATUS = ['draft', 'published', 'archived'] as const

export function seedArticles(): ArticleRow[] {
  return Array.from({ length: 20 }, (_, i) => {
    const id = i + 1
    const published = ARTICLE_STATUS[i % ARTICLE_STATUS.length] === 'published'
    return {
      id,
      title: `${ARTICLE_TITLES[i % ARTICLE_TITLES.length]}（第 ${id} 篇）`,
      author: USER_NAMES[(i * 5) % USER_NAMES.length],
      category: ARTICLE_CATEGORIES[i % ARTICLE_CATEGORIES.length],
      summary: '从工程实践出发，总结组件分层、状态管理、请求封装与可维护性设计的关键取舍。',
      content:
        '一、背景与目标\n\n本文用于演示长文本字段在表格（省略+tooltip）与表单（多行 textarea）中的表现。\n\n' +
        '二、核心结论\n' +
        '1. 面向配置做引擎，面向业务做页面；\n2. 类型放在合约边界，渲染放在引擎；\n3. 请求封装屏蔽差异，页面只关注数据。\n\n' +
        '三、边界讨论\n' +
        '当字段数量达到一定程度，表格的列宽策略与省略策略决定了信息密度，需要在可读性与完整性之间取舍。',
      cover: `/images/covers/cover-${(id % 6) + 1}.svg`,
      tags: i % 3 === 0 ? ['前端', '工程化'] : i % 3 === 1 ? ['Vue', 'TypeScript'] : ['团队分享'],
      viewCount: ((i + 3) * 137) % 10000,
      likeCount: (i * 23) % 500,
      isTop: i % 5 === 0,
      status: ARTICLE_STATUS[i % ARTICLE_STATUS.length],
      publishedAt: published ? makeDateTime(i * 2, 18) : '',
      createdAt: makeDate(i),
    }
  })
}

const INVOICE_TYPES = ['专用', '普通', '电子'] as const
const INVOICE_STATUS = ['pending', 'approved', 'void'] as const
const COMPANY_SELLERS = ['优品云商有限公司', '云帆供应链股份有限公司', '识物零售有限公司'] as const

export function seedInvoices(): InvoiceRow[] {
  return Array.from({ length: 20 }, (_, i) => {
    const id = i + 1
    const amount = 500 + ((i * 769) % 88000)
    const taxRate = i % 2 === 0 ? 13 : 6
    return {
      id,
      invoiceNo: `INV-${String(2025)}${String(id).padStart(5, '0')}`,
      type: INVOICE_TYPES[i % INVOICE_TYPES.length],
      company: COMPANY_SELLERS[i % COMPANY_SELLERS.length],
      buyer: COMPANIES[(i + 2) % COMPANIES.length],
      taxNo: `91${String(100000000000 + i * 987654).slice(0, 12)}`,
      amount,
      taxRate,
      taxAmount: Math.round((amount * taxRate) / 100),
      status: INVOICE_STATUS[i % INVOICE_STATUS.length],
      issueDate: makeDate(i * 2),
      operator: USER_NAMES[(i * 7) % USER_NAMES.length],
      remark: i % 4 === 0 ? '需与业务流水核对后再入账。' : '',
      createdAt: makeDate(i),
    }
  })
}

const PROJECTS = ['官网重构', '后台管理', '数据中台', '移动端 H5'] as const
const TASK_STATUS = ['todo', 'doing', 'done'] as const
const PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const
const LABELS = ['前端', '后端', '设计', '测试', '需求'] as const

export function seedTasks(): TaskRow[] {
  return Array.from({ length: 24 }, (_, i) => {
    const id = i + 1
    const status = TASK_STATUS[i % TASK_STATUS.length]
    return {
      id,
      title: `${['搭建', '重构', '修复', '优化', '联调'][i % 5]}${PROJECTS[i % PROJECTS.length]}${['查询模块', '表单能力', '权限体系', '统计报表'][i % 4]}`,
      owner: USER_NAMES[(i * 3) % USER_NAMES.length],
      project: PROJECTS[i % PROJECTS.length],
      priority: PRIORITIES[i % PRIORITIES.length],
      status,
      progress: status === 'done' ? 100 : status === 'doing' ? 30 + ((i * 17) % 65) : 0,
      labels: [LABELS[i % 5], LABELS[(i + 2) % 5]],
      isMilestone: i % 6 === 0,
      startDate: makeDate(i * 3 - 5),
      dueDate: makeDate(i * 3 + 7),
      changes: Array.from({ length: 1 + (i % 3) }, (_x, j) => ({
        at: makeDateTime(i * 4 + j, 10),
        by: USER_NAMES[(i + j) % USER_NAMES.length],
        note: `${j + 1} 号变更：补充验收标准。`,
      })),
      createdAt: makeDate(i),
    }
  })
}

const LOG_MODULES = ['用户', '订单', '商品', '权限', '发票'] as const
const LOG_ACTIONS = ['create', 'update', 'delete', 'export', 'login'] as const

export function seedLogs(): LogRow[] {
  return Array.from({ length: 40 }, (_, i) => {
    const id = i + 1
    const from = i % 2 === 0 ? 'none' : `{id=${(i * 7) % 300}}`
    return {
      id,
      operator: USER_NAMES[(i * 9) % USER_NAMES.length],
      action: LOG_ACTIONS[i % LOG_ACTIONS.length],
      module: LOG_MODULES[i % LOG_MODULES.length],
      targetId: (i * 13) % 500,
      ip: `10.20.${i % 255}.${(i * 17) % 255}`,
      success: i % 7 !== 0,
      durationMs: 12 + ((i * 43) % 480),
      device: {
        ua: `Mozilla/5.0 (${i % 2 === 0 ? 'Windows' : 'Macintosh'})`,
        os: i % 2 === 0 ? 'Windows' : 'macOS',
        browser: ['Chrome', 'Edge', 'Firefox'][i % 3],
      },
      detail: { from, to: `{去重后记录-${i % 4}}` },
      occurredAt: makeDateTime(i, (i % 12) + 1),
    }
  })
}
