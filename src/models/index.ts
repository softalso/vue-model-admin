/**
 * 模型注册表：全部可用「数据表」及导航顺序。
 * 8 张表各自一个模块（src/modules/<表名>/：model.ts 表定义 + <表名>View.vue 页面），
 * 这里聚合供顶部导航与路由消费。
 */
import { articlesApi, articlesModel } from '@/modules/articles/model'
import { contactsApi, contactsModel } from '@/modules/contacts/model'
import { invoicesApi, invoicesModel } from '@/modules/invoices/model'
import { logsApi, logsModel } from '@/modules/logs/model'
import { ordersApi, ordersModel } from '@/modules/orders/model'
import { productsApi, productsModel } from '@/modules/products/model'
import { tasksApi, tasksModel } from '@/modules/tasks/model'
import { usersApi, usersModel } from '@/modules/users/model'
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
