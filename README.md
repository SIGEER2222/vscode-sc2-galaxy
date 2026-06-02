# SC2 Galaxy

一个面向《星际争霸 II》Galaxy Script 的 VS Code 扩展原型。

## 当前支持

- `.galaxy` 文件语法着色
- 工作区内的函数、变量、`struct` 定义索引
- `Ctrl+Click` / `F12` 跳转到定义
- `include "..."` 字符串跳转到目标 `.galaxy` 文件
- 基础补全
  - 关键字
  - 内置类型
  - 高频 Galaxy native/API 函数
  - `include` 文件名
  - 工作区内已索引的符号
- 基础签名提示
- 基础引用查找
  - 包含 `TriggerCreate("FunctionName")` 这类字符串形式的函数引用
- 常用代码片段

## 目前的实现方式

这是一个轻量实现，不是完整的语言服务器。
符号索引、引用查找和 include 解析基于简单解析和正则规则，足够支撑早期的 mod 开发辅助，但不等于完整的 Galaxy AST。

如果工作区包含 Blizzard 原始 `TriggerLibs/natives.galaxy`，扩展会把其中的 native 声明纳入工作区符号补全。
内置 API 补全只覆盖一批高频函数，避免手工维护一个可能失真的完整函数库。

## 开发

```bash
cd vscode-ex/vscode-sc2-galaxy
npm install
npm run compile
```

按 `F5` 进入扩展开发宿主机。

## 打包

```bash
npm run package
```

如果后续要增强能力，推荐按这个顺序补：

1. 更完整的 Galaxy 语法/词法规则
2. 真实 AST 解析
3. 跨文件引用和重命名
4. 语义高亮和诊断
