/**
 * 防自锁二次确认：把纯判定结果转成 i18n 确认弹窗。
 *
 * 角色保存、删除迁移、账号改绑共用同一入口，避免三处文案与交互漂移。
 */
import { h } from 'vue'
import { useI18n } from 'vue-i18n'

import { useApp } from '@/composables/app'

import type { LockoutAssessment } from './lockout'

export function useLockoutConfirm() {
  const { t } = useI18n()
  const { modal } = useApp()

  /** 需要时弹确认；取消返回 false，调用方据此终止操作 */
  function confirm(assessment: LockoutAssessment): Promise<boolean> {
    if (!assessment.shouldConfirm) return Promise.resolve(true)

    const lines = [h('p', t('system.roles.lockoutHint'))]
    if (assessment.lostMenus.length > 0) {
      lines.push(
        h(
          'p',
          t('system.roles.lockoutLostMenus', {
            items: assessment.lostMenus.map(() => t('system.roles.title')).join('、'),
          }),
        ),
      )
    }
    if (assessment.lostActions.length > 0) {
      lines.push(
        h(
          'p',
          t('system.roles.lockoutLostActions', {
            items: assessment.lostActions.map((action) => t(`modelCrud.${action}`)).join('、'),
          }),
        ),
      )
    }

    return new Promise((resolve) => {
      modal.confirm({
        title: t('system.roles.lockoutTitle'),
        content: h('div', { class: 'space-y-1' }, lines),
        okText: t('system.roles.lockoutConfirm'),
        cancelText: t('system.roles.lockoutCancel'),
        okButtonProps: { danger: true },
        onOk: () => resolve(true),
        onCancel: () => resolve(false),
      })
    })
  }

  return { confirm }
}
