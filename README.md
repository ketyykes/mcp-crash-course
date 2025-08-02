# MCP Crash Course

> 基於 Model Context Protocol (MCP) 的伺服器實作教學專案

## 專案概述

這是一個學習 MCP (Model Context Protocol) 的實作專案

## 功能特色

- 🚀 簡易的 MCP 伺服器設置
- 🔧 完整的建置與部署流程
- 📚 詳細的實作範例

## 系統需求

- Node.js recommend v20 
- pnpm (推薦的套件管理器)
- Claude Code CLI (Optional)
- GEMINI_API_KEY（用於 MCP 溝通）

## 快速開始

### 1. 安裝依賴

```bash
pnpm install
```

### 2. 建置專案

```bash
pnpm run build
```

## 使用方式

此專案提供兩種與 MCP 伺服器溝通的方式：

### 方法一：使用內建 Client

此專案已內建製作好的 client，你只需要設定 GEMINI_API_KEY 即可開始使用：

1. **設定環境變數**
   ```bash
   export GEMINI_API_KEY=你的_API_金鑰
   ```

2. **執行內建 client**
   ```bash
   pnpm run client:dev
   ```

內建 client 會自動與 MCP 伺服器建立連線，讓你可以直接體驗 MCP 的功能。

### 方法二：使用 Claude Code 與 MCP 伺服器溝通

如果你想要在 Claude Code 中使用此 MCP 伺服器，請按照以下步驟：

1. **添加 MCP 伺服器到 Claude Code**
   ```bash
   claude mcp add <你的_MCP_伺服器名稱> node build/server.js
   ```
   
   > 💡 **提示**：將 `<你的_MCP_伺服器名稱>` 替換為你想要的名稱，例如 `mcp-crash-course`

2. **驗證安裝是否成功**
   ```bash
   claude mcp list
   ```
   
   執行後你應該能在清單中看到剛才添加的 MCP 伺服器。

3. **開始使用**
   
   現在你可以在 Claude Code 中使用此 MCP 伺服器的功能了！Claude Code 會自動與你的 MCP 伺服器建立連線。

## 專案結構

```
mcp-crash-course/
├── src/           # 原始碼目錄
├── build/         # 編譯後的檔案
├── package.json   # 專案配置
└── README.md      # 說明文件
```

## 參考資源

- 📺 **教學影片**: [MCP Server and Client Tutorial](https://www.youtube.com/watch?v=ZoZxQwp1PiM)
- 📁 **原始專案**: [WebDevSimplified/mcp-server-and-client](https://github.com/WebDevSimplified/mcp-server-and-client)
- 📖 **MCP 官方文件**: [Model Context Protocol](https://modelcontextprotocol.io/)

