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

server.resource(
	"user-details",
	new ResourceTemplate("users://{userId}/profile", { list: undefined }),
	{
		description: "Get a user's details from teh database",
		title: "User Details",
		mimeType: "application/json",
	},
	async (uri, { userId }) => {
		const users = await import("./data/users.json", {
			with: { type: "json" },
		}).then((m) => m.default);
		const user = users.find((u) => u.id === parseInt(userId as string));

		if (user == null) {
			return {
				contents: [
					{
						uri: uri.href,
						text: JSON.stringify({ error: "User not found" }),
						mimeType: "application/json",
					},
				],
			};
		}

		return {
			contents: [
				{
					uri: uri.href,
					text: JSON.stringify(user),
					mimeType: "application/json",
				},
			],
		};
	}
);

server.tool(
	"create-user",
	"Create a new user in the database",
	{
		name: z.string(),
		email: z.string(),
		address: z.string(),
		phone: z.string(),
	},
	{
		title: "Create User",
		readOnlyHint: false,
		destructiveHint: false,
		idempotentHint: false,
		openWorldHint: true,
	},
	async (params) => {
		try {
			const id = await createUser(params);

			return {
				content: [{ type: "text", text: `User ${id} created successfully` }],
			};
		} catch {
			return {
				content: [{ type: "text", text: "Failed to save user" }],
			};
		}
	}
);

server.tool(
	"create-random-user",
	"Create a random user with fake data",
	{
		title: "Create Random User",
		readOnlyHint: false,
		destructiveHint: false,
		idempotentHint: false,
		openWorldHint: true,
	},
	async () => {
		const res = await server.server.request(
			{
				method: "sampling/createMessage",
				params: {
					messages: [
						{
							role: "user",
							content: {
								type: "text",
								text: "Generate fake user data. The user should have a realistic name, email, address, and phone number. Return this data as a JSON object with no other text or formatter so it can be used with JSON.parse.",
							},
						},
					],
					maxTokens: 1024,
				},
			},
			CreateMessageResultSchema
		);

		if (res.content.type !== "text") {
			return {
				content: [{ type: "text", text: "Failed to generate user data" }],
			};
		}

		try {
			const fakeUser = JSON.parse(
				res.content.text
					.trim()
					.replace(/^```json/, "")
					.replace(/```$/, "")
					.trim()
			);

			const id = await createUser(fakeUser);
			return {
				content: [{ type: "text", text: `User ${id} created successfully` }],
			};
		} catch {
			return {
				content: [{ type: "text", text: "Failed to generate user data" }],
			};
		}
	}
);

server.prompt(
	"generate-fake-user",
	"Generate a fake user based on a given name",
	{
		name: z.string(),
	},
	({ name }) => {
		return {
			messages: [
				{
					role: "user",
					content: {
						type: "text",
						text: `Generate a fake user with the name ${name}. The user should have a realistic email, address, and phone number.`,
					},
				},
			],
		};
	}
);

async function createUser(user: {
	name: string;
	email: string;
	address: string;
	phone: string;
}) {
	const users = await import("./data/users.json", {
		with: { type: "json" },
	}).then((m) => m.default);

	const id = users.length + 1;

	users.push({ id, ...user });

	await fs.writeFile("./src/data/users.json", JSON.stringify(users, null, 2));

	return id;
}

async function main() {
	const transport = new StdioServerTransport();
	await server.connect(transport);
}

main();
