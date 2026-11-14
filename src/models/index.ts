/**
 * 模型注册表：全部可用「数据表」及导航顺序。
 * 8 张表各自一个独立页面（views/models/*），这里聚合供路由与导航消费。
 */
import { articlesApi, articlesModel } from './articles'
import { contactsApi, contactsModel } from './contacts'
import { invoicesApi, invoicesModel } from './invoices'
import { logsApi, logsModel } from './logs'
import { ordersApi, ordersModel } from './orders'
import { productsApi, productsModel } from './products'
import { tasksApi, tasksModel } from './tasks'
import { usersApi, usersModel } from './users'
import type { ModelApi } from '@/api/model'
import type { ModelDef } from './types'

/** 一个模型 = schema + api 的捆绑（路由参数 → 引擎输入） */
export interface ModelBundle {
  model: ModelDef
  api: ModelApi<{ id: number }>
}

export const MODEL_BUNDLES: Record<string, ModelBundle> = {
  users: { model: usersModel, api: usersApi },
  orders: { model: ordersModel, api: ordersApi },
  products: { model: productsModel, api: productsApi },
  contacts: { model: contactsModel, api: contactsApi },
  articles: { model: articlesModel, api: articlesApi },
  invoices: { model: invoicesModel, api: invoicesApi },
  tasks: { model: tasksModel, api: tasksApi },
  logs: { model: logsModel, api: logsApi },
}

/** 导航顺序（数组保证 submenu 里的排列稳定） */
export const MODEL_KEYS: string[] = [
  'users',
  'orders',
  'products',
  'contacts',
  'articles',
  'invoices',
  'tasks',
  'logs',
]
