/**
 * Model Context Protocol (MCP) 伺服器實作
 * 
 * 這個檔案建立了一個 MCP 伺服器，提供使用者資料管理功能，包含：
 * - 資源 (Resources)：存取使用者資料
 * - 工具 (Tools)：建立和管理使用者
 * - 提示 (Prompts)：產生假使用者資料的模板
 * 
 * MCP 是一個開放協定，用於標準化應用程式如何為大型語言模型 (LLM) 提供上下文、資料來源和工具
 */

// MCP SDK 核心元件匯入
import {
	McpServer,        // MCP 伺服器主要類別
	ResourceTemplate, // 用於定義動態資源 URI 模板的類別
} from "@modelcontextprotocol/sdk/server/mcp.js";

// 標準輸入輸出傳輸層，用於與用戶端通訊
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

// Zod 資料驗證函式庫，用於定義和驗證工具參數結構描述
import { z } from "zod";

// Node.js 檔案系統 Promise API，用於非同步檔案操作
import fs from "node:fs/promises";

// MCP 訊息結果結構描述，用於採樣功能
import { CreateMessageResultSchema } from "@modelcontextprotocol/sdk/types.js";

/**
 * 建立 MCP 伺服器實例
 * 
 * 配置伺服器的基本資訊和能力：
 * - name: 伺服器識別名稱
 * - version: 伺服器版本號
 * - capabilities: 宣告伺服器支援的功能類型
 */
const server = new McpServer({
	name: "test-video",           // 伺服器名稱，用於識別此 MCP 伺服器
	version: "1.0.0",             // 版本號，遵循語意化版本規範
	capabilities: {
		resources: {},            // 啟用資源功能：允許提供可存取的資料資源
		tools: {},                // 啟用工具功能：允許執行特定操作
		prompts: {},              // 啟用提示功能：允許提供 LLM 提示模板
	},
});

/**
 * 註冊靜態資源：全部使用者資料
 * 
 * 提供一個靜態 URI 來存取所有使用者的資料
 * 這是 MCP 資源系統的基本用法，允許用戶端存取預定義的資料集
 */
server.resource(
	"users",                      // 資源識別名稱
	"users://all",                // 固定的資源 URI，用戶端可以使用此 URI 存取資源
	{
		description: "Get all users data from the database", // 資源功能描述
		title: "Users",                                      // 資源顯示標題
		mimeType: "application/json",                        // 資源內容的 MIME 類型
	},
	async (uri) => {
		// 動態匯入 JSON 檔案，使用 Node.js 的新語法 import assertion
		const users = await import("./data/users.json", {
			with: { type: "json" }, // 明確指定匯入的是 JSON 格式
		}).then((m) => m.default);

		// 返回符合 MCP 規範的資源內容格式
		return {
			contents: [
				{
					uri: uri.href,                          // 回傳原始請求的 URI
					text: JSON.stringify(users),            // 將使用者陣列序列化為 JSON 字串
					mimeType: "application/json",           // 指定內容格式
				},
			],
		};
	}
);

/**
 * 註冊動態資源：個別使用者詳細資料
 * 
 * 使用 ResourceTemplate 建立動態 URI 模式，允許用戶端透過參數存取特定使用者的資料
 * URI 模式：users://{userId}/profile，其中 {userId} 是動態參數
 * 這展示了 MCP 的參數化資源功能，遵循 RFC 6570 URI 模板標準
 */
server.resource(
	"user-details",                                                   // 資源識別名稱
	new ResourceTemplate("users://{userId}/profile", { list: undefined }), // 動態 URI 模板，{userId} 為可替換參數
	{
		description: "Get a user's details from teh database",       // 資源功能描述
		title: "User Details",                                       // 資源顯示標題
		mimeType: "application/json",                                // 資源內容的 MIME 類型
	},
	async (uri, { userId }) => {
		// 重新載入使用者資料（確保取得最新資料）
		const users = await import("./data/users.json", {
			with: { type: "json" },
		}).then((m) => m.default);
		
		// 根據 userId 參數尋找對應的使用者
		const user = users.find((u) => u.id === parseInt(userId as string));

		// 處理找不到使用者的情況
		if (user == null) {
			return {
				contents: [
					{
						uri: uri.href,
						text: JSON.stringify({ error: "User not found" }), // 回傳錯誤訊息
						mimeType: "application/json",
					},
				],
			};
		}

		// 成功找到使用者，回傳使用者詳細資料
		return {
			contents: [
				{
					uri: uri.href,                          // 回傳原始請求的 URI
					text: JSON.stringify(user),             // 將使用者物件序列化為 JSON 字串
					mimeType: "application/json",           // 指定內容格式
				},
			],
		};
	}
);

/**
 * 註冊工具：建立新使用者
 * 
 * 這個工具允許用戶端建立新的使用者記錄到資料庫中
 * 使用 Zod 進行參數驗證，確保輸入資料的正確性
 * 工具提示用於告知 LLM 關於工具的行為特性
 */
server.tool(
	"create-user",                           // 工具識別名稱
	"Create a new user in the database",     // 工具功能描述
	{
		// 使用 Zod 定義參數結構描述，進行型別驗證
		name: z.string(),                    // 使用者姓名，必須為字串
		email: z.string(),                   // 電子郵件，必須為字串
		address: z.string(),                 // 地址，必須為字串
		phone: z.string(),                   // 電話號碼，必須為字串
	},
	{
		// 工具行為提示，幫助 LLM 了解工具的特性
		title: "Create User",                // 工具顯示標題
		readOnlyHint: false,                 // 非唯讀操作，會修改資料
		destructiveHint: false,              // 非破壞性操作，不會刪除現有資料
		idempotentHint: false,               // 非冪等操作，重複執行會產生不同結果（新的 ID）
		openWorldHint: true,                 // 開放世界假設，允許額外的參數
	},
	async (params) => {
		try {
			// 呼叫 createUser 函式建立新使用者
			const id = await createUser(params);

			// 回傳成功訊息
			return {
				content: [{ type: "text", text: `User ${id} created successfully` }],
			};
		} catch {
			// 錯誤處理：回傳失敗訊息
			return {
				content: [{ type: "text", text: "Failed to save user" }],
			};
		}
	}
);

/**
 * 註冊工具：建立隨機假使用者
 * 
 * 這個工具展示了 MCP 的採樣 (Sampling) 功能：
 * 1. 向 LLM 請求產生假使用者資料
 * 2. 解析回應並建立新使用者
 * 
 * 這是 MCP 進階功能的範例，伺服器可以向用戶端的 LLM 請求協助生成內容
 */
server.tool(
	"create-random-user",                    // 工具識別名稱
	"Create a random user with fake data",   // 工具功能描述
	{
		// 工具行為提示
		title: "Create Random User",            // 工具顯示標題
		readOnlyHint: false,                    // 非唯讀操作，會修改資料
		destructiveHint: false,                 // 非破壞性操作，不會刪除現有資料
		idempotentHint: false,                  // 非冪等操作，每次執行都會產生不同的假資料
		openWorldHint: true,                    // 開放世界假設
	},
	async () => {
		// 使用 MCP 採樣功能向用戶端的 LLM 請求產生假資料
		const res = await server.server.request(
			{
				method: "sampling/createMessage",    // MCP 採樣方法
				params: {
					messages: [
						{
							role: "user",               // 使用者角色
							content: {
								type: "text",
								// 向 LLM 明確指示產生 JSON 格式的假使用者資料
								text: "Generate fake user data. The user should have a realistic name, email, address, and phone number. Return this data as a JSON object with no other text or formatter so it can be used with JSON.parse.",
							},
						},
					],
					maxTokens: 1024,                 // 限制回應的最大 token 數量
				},
			},
			CreateMessageResultSchema                // 使用預定義的結構描述驗證回應
		);

		// 檢查 LLM 是否回傳文字內容
		if (res.content.type !== "text") {
			return {
				content: [{ type: "text", text: "Failed to generate user data" }],
			};
		}

		try {
			// 清理 LLM 回應內容，移除可能的 Markdown 程式碼區塊格式
			const fakeUser = JSON.parse(
				res.content.text
					.trim()                          // 移除前後空白
					.replace(/^```json/, "")         // 移除開頭的 ```json
					.replace(/```$/, "")             // 移除結尾的 ```
					.trim()                          // 再次移除空白
			);

			// 使用產生的假資料建立新使用者
			const id = await createUser(fakeUser);
			return {
				content: [{ type: "text", text: `User ${id} created successfully` }],
			};
		} catch {
			// 解析 JSON 或建立使用者失敗的錯誤處理
			return {
				content: [{ type: "text", text: "Failed to generate user data" }],
			};
		}
	}
);

/**
 * 註冊提示模板：產生指定姓名的假使用者
 * 
 * 提示 (Prompt) 是 MCP 的第三種主要功能，提供可重複使用的 LLM 提示模板
 * 這個提示接受使用者姓名參數，並產生相應的提示訊息供 LLM 處理
 * 與工具不同，提示不直接執行動作，而是為 LLM 提供結構化的指令
 */
server.prompt(
	"generate-fake-user",                        // 提示識別名稱
	"Generate a fake user based on a given name", // 提示功能描述
	{
		// 使用 Zod 定義提示參數結構描述
		name: z.string(),                        // 使用者姓名參數，必須為字串
	},
	({ name }) => {
		// 回傳提示訊息陣列，遵循 LLM 對話格式
		return {
			messages: [
				{
					role: "user",                    // 訊息角色：使用者
					content: {
						type: "text",
						// 組合參數產生具體的提示指令
						text: `Generate a fake user with the name ${name}. The user should have a realistic email, address, and phone number.`,
					},
				},
			],
		};
	}
);

/**
 * 建立新使用者的輔助函式
 * 
 * 這個函式處理實際的使用者建立邏輯：
 * 1. 載入現有的使用者資料
 * 2. 產生新的使用者 ID
 * 3. 將新使用者加入陣列
 * 4. 將更新後的資料寫回 JSON 檔案
 * 
 * @param user - 包含使用者資料的物件
 * @returns Promise<number> - 新建立使用者的 ID
 */
async function createUser(user: {
	name: string;    // 使用者姓名
	email: string;   // 電子郵件地址
	address: string; // 居住地址
	phone: string;   // 電話號碼
}) {
	// 載入現有的使用者資料
	const users = await import("./data/users.json", {
		with: { type: "json" }, // 明確指定為 JSON 類型匯入
	}).then((m) => m.default);

	// 產生新的使用者 ID（簡單遞增，實際應用中可能需要更複雜的 ID 生成策略）
	const id = users.length + 1;

	// 將新使用者加入現有陣列（使用展開語法合併 ID 和使用者資料）
	users.push({ id, ...user });

	// 將更新後的使用者資料寫回 JSON 檔案
	// 使用 JSON.stringify 的第三個參數進行美化格式（縮排 2 個空格）
	await fs.writeFile("./src/data/users.json", JSON.stringify(users, null, 2));

	// 回傳新建立使用者的 ID
	return id;
}

/**
 * 主要執行函式
 * 
 * 設定並啟動 MCP 伺服器：
 * 1. 建立 StdioServerTransport 傳輸層
 * 2. 將伺服器連接到傳輸層
 * 3. 開始監聽用戶端的連線和請求
 * 
 * StdioServerTransport 使用標準輸入輸出進行通訊，
 * 這是 MCP 伺服器最常見的通訊方式，適合命令列整合
 */
async function main() {
	// 建立標準輸入輸出傳輸層實例
	// 這允許伺服器透過 stdin/stdout 與用戶端通訊
	const transport = new StdioServerTransport();
	
	// 將 MCP 伺服器連接到傳輸層
	// 連接後伺服器將開始處理來自用戶端的請求
	await server.connect(transport);
}

// 啟動伺服器
// 執行主函式，如果發生未處理的錯誤將會導致程序終止
main();
