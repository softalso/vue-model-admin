/**
 * PostCSS 配置 —— 目标浏览器兼容交给 autoprefixer 处理。
 * 浏览器范围在 package.json 的 "browserslist" 中统一声明。
 */
export default {
  plugins: {
    autoprefixer: {},
  },
}
