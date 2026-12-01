// @vitest-environment jsdom
/**
 * FormUpload 组件用例（T15）。
 *
 * 覆盖：thumbUrl 不回写业务值（CQ-03）、accept / beforeUpload 白名单挂载点、
 * 上传失败项不写值且 validate 拒绝、value 回显。
 * 需要 jsdom：a-upload 渲染与 change 事件。
 */
import { mount } from '@vue/test-utils'
import { Upload } from 'antdv-next'
import { nextTick } from 'vue'
import { describe, expect, it, vi } from 'vitest'

import FormUpload from '@/c/pro-controls/FormUpload.vue'
import type { UploadValueMode } from '@/c/pro-controls/uploadValue'

function mountUpload(props: Record<string, unknown>) {
  return mount(FormUpload, { props })
}

/** 向 a-upload 注入一次 change（模拟 antd 上传状态流转） */
async function emitChange(wrapper: ReturnType<typeof mount>, fileList: unknown[]) {
  const upload = wrapper.findComponent(Upload)
  // 真实 a-upload 先同步 file-list（v-model），再抛 change
  upload.vm.$emit('update:fileList', fileList)
  upload.vm.$emit('change', { fileList })
  await nextTick()
}

const urlMode: UploadValueMode = { type: 'url' }

describe('FormUpload 值序列化', () => {
  it('thumbUrl 为 data URL 时不回写，回写响应中的服务端 url', async () => {
    const wrapper = mountUpload({ valueMode: urlMode, listType: 'picture-card' })

    await emitChange(wrapper, [
      {
        uid: '1',
        name: 'a.png',
        status: 'done',
        thumbUrl: 'data:image/png;base64,AAA',
        response: { data: { url: '/api/files/a.png' } },
      },
    ])

    expect(wrapper.emitted('update:value')?.at(-1)?.[0]).toBe('/api/files/a.png')

    wrapper.unmount()
  })

  it('只有 thumbUrl 没有服务端 url 时值为 undefined', async () => {
    const wrapper = mountUpload({ valueMode: urlMode, listType: 'picture-card' })

    await emitChange(wrapper, [
      { uid: '1', name: 'a.png', status: 'done', thumbUrl: 'data:image/png;base64,AAA' },
    ])

    expect(wrapper.emitted('update:value')?.at(-1)?.[0]).toBeUndefined()

    wrapper.unmount()
  })

  it('多文件 value 回显为对应数量的文件项', () => {
    const wrapper = mountUpload({
      valueMode: { type: 'urls-csv' },
      value: '/api/files/a.png,/api/files/b.png',
      maxCount: 3,
    })

    expect(wrapper.vm.getFileList().map((file) => file.url)).toEqual([
      '/api/files/a.png',
      '/api/files/b.png',
    ])

    wrapper.unmount()
  })
})

describe('FormUpload 白名单与失败', () => {
  it('accept / beforeUpload 透传到 a-upload（类型与大小白名单挂载点）', () => {
    const beforeUpload = vi.fn(() => false)
    const wrapper = mountUpload({ accept: 'image/*', beforeUpload, maxCount: 1 })

    const upload = wrapper.findComponent(Upload)
    expect(upload.props('accept')).toBe('image/*')
    expect(upload.props('beforeUpload')).toBe(beforeUpload)
    expect(upload.props('maxCount')).toBe(1)

    wrapper.unmount()
  })

  it('上传失败项不进入值，validate 返回 false', async () => {
    const wrapper = mountUpload({ valueMode: urlMode })

    await emitChange(wrapper, [{ uid: '1', name: 'broken.png', status: 'error' }])

    expect(wrapper.emitted('update:value')?.at(-1)?.[0]).toBeUndefined()
    await expect(wrapper.vm.validate()).resolves.toBe(false)

    wrapper.unmount()
  })

  it('全部完成且存在服务端 url 时 validate 返回 true', async () => {
    const wrapper = mountUpload({ valueMode: urlMode })

    await emitChange(wrapper, [
      { uid: '1', name: 'ok.png', status: 'done', url: '/api/files/ok.png' },
    ])

    await expect(wrapper.vm.validate()).resolves.toBe(true)

    wrapper.unmount()
  })
})
