/**
 * 前端侧共享业务基础类型。
 * 这些类型是 mock 后端行类型的镜像（mock/types.ts）；真实项目里由 OpenAPI 生成，形状对齐即可。
 */

/** 业务行通用状态 */
export type RowStatus = 'active' | 'inactive'

/** 分页入参（平铺约定，见 mock 后端契约） */
export interface PageParams {
  pageIndex: number
  pageSize: number
}
