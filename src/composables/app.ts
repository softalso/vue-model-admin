import type { useAppProps } from 'antdv-next/dist/app/context'

import { createGlobalState } from '@vueuse/core'
import { message as messageApi, Modal, notification as notificationApi } from 'antdv-next'

/**
 * 将 <a-app> 提供的 message / notification / modal 注册为全局单例，
 * 非组件环境（如 store / 工具函数）也可调用，且自动 fallback 到静态 API。
 */
export const useApp = createGlobalState(() => {
  const _message = {} as useAppProps['message']
  const _notification = {} as useAppProps['notification']
  const _modal = {} as useAppProps['modal']

  const registerApp = (app: useAppProps) => {
    Object.assign(_message, app.message)
    Object.assign(_notification, app.notification)
    Object.assign(_modal, app.modal)
  }

  // 对对象进行代理：已注册的上下文优先，缺失时回退到静态 API
  const message = new Proxy(_message, {
    get(target, prop) {
      if (prop in target) {
        return Reflect.get(target, prop)
      }
      return Reflect.get(messageApi, prop)
    },
  })
  const notification = new Proxy(_notification, {
    get(target, prop) {
      if (prop in target) {
        return Reflect.get(target, prop)
      }
      return Reflect.get(notificationApi, prop)
    },
  })
  const modal = new Proxy(_modal, {
    get(target, prop) {
      if (prop in target) {
        return Reflect.get(target, prop)
      }
      return Reflect.get(Modal, prop)
    },
  })
  return {
    message,
    notification,
    modal,
    registerApp,
  }
})
