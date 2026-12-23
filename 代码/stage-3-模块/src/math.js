// 第 3 关 · ESM 模块：默认导出 + 具名导出
// 这个文件被 src/main.js 引用

export const VERSION = '0.1.0'          // 具名导出（推荐：名字即契约）

export function add(a, b) {              // 具名导出
  return a + b
}

export default class Calculator {        // 默认导出（一个模块只允许一个）
  #history = []                          // 私有字段，外部访问会报错
  add(a, b) {
    const result = add(a, b)
    this.#history.push(result)
    return result
  }
  get history() { return [...this.#history] } // 只读快照，防止外部篡改内部状态
}
