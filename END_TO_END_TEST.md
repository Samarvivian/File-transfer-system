# 端到端测试指南 - 文件上传与下载演示

## 环境准备

### 1. 启动后端服务器
```powershell
cd e:\grade-3\class\ruangong\code\vue-material-kit-master\server
node index.js
```

预期输出：
```
=================================
后端服务器已启动
端口: 3000
API 地址: http://localhost:3000/api
健康检查: http://localhost:3000/api/health
=================================
```

### 2. 启动前端开发服务器（另开一个终端）
```powershell
cd e:\grade-3\class\ruangong\code\vue-material-kit-master
npm run dev
```

## API 端点说明

已实现的 API 端点：

| 方法 | 端点 | 说明 |
|------|------|------|
| POST | /api/files/upload | 上传加密文件 |
| GET | /api/files | 获取文件列表 |
| GET | /api/files/:id | 获取单个文件元数据 |
| GET | /api/files/:id/download | 下载文件二进制 |

## 测试流程

### 方式 A：通过前端 UI 测试（推荐）

#### 前置条件
1. 访问 http://localhost:5173 (前端地址)
2. 创建账户并登录
3. 进入"设置"页面生成密钥对
4. 导出并保存私钥（可选）

#### 步骤 1：上传文件
1. 进入"文件上传"页面
2. 选择或拖拽任意文件到上传区域
3. 点击"上传加密文件"
4. 等待文件加密和上传完成
5. 查看上传结果（会显示文件 ID 和上传时间）

#### 步骤 2：查看文件列表
1. 进入"文件下载"页面
2. 点击"刷新列表"按钮
3. 应能看到刚上传的文件在列表中
4. 列表显示以下信息：
   - 文件名
   - 大小
   - 上传时间
   - 下载状态

#### 步骤 3：下载并解密文件
1. 在文件列表中找到上传的文件
2. 点击对应行的"下载并解密"按钮
3. 查看下载进度条
4. 下载完成后，会自动解密并触发浏览器下载
5. 检查下载的文件是否与原文件相同

### 方式 B：通过 curl 命令测试（高级）

#### 前置条件
- curl 已安装（Windows 可用 git bash 或 WSL）
- 后端服务器运行在 3000 端口

#### 测试文件准备
创建一个测试文件（例如 test.txt）：
```powershell
"Hello, this is a test file for encryption!" > test.txt
```

#### 上传测试
```bash
# 创建模拟的加密数据（用于演示）
curl -v \
  -F "file=@test.txt" \
  -F "encryptedSessionKey=BASE64_KEY_HERE" \
  -F "iv=BASE64_IV_HERE" \
  -F "uploaderId=user_123" \
  http://localhost:3000/api/files/upload
```

响应示例（201 Created）：
```json
{
  "success": true,
  "message": "上传并保存元数据成功",
  "data": {
    "id": "file_1701388800123_abc123def456",
    "originalName": "test.txt",
    "storedName": "1701388800123_test.txt",
    "size": 42,
    "mimeType": "text/plain",
    "encryptedSessionKey": "BASE64_KEY_HERE",
    "iv": "BASE64_IV_HERE",
    "uploaderId": "user_123",
    "createdAt": "2025-12-01T10:00:00.000Z"
  }
}
```

#### 获取文件列表
```bash
curl http://localhost:3000/api/files
```

响应示例：
```json
{
  "success": true,
  "count": 1,
  "files": [
    {
      "id": "file_1701388800123_abc123def456",
      "originalName": "test.txt",
      "size": 42,
      "uploaderId": "user_123",
      "createdAt": "2025-12-01T10:00:00.000Z"
    }
  ]
}
```

#### 获取单个文件元数据
```bash
curl http://localhost:3000/api/files/file_1701388800123_abc123def456
```

#### 下载文件
```bash
# 下载并保存为本地文件，同时查看响应头
curl -v http://localhost:3000/api/files/file_1701388800123_abc123def456/download \
  -o downloaded_test.txt
```

响应头包含：
- `X-Encrypted-Session-Key`: 加密的会话密钥
- `X-IV`: 初始化向量
- `X-File-Name`: 原始文件名
- `X-File-Id`: 文件 ID
- `Content-Length`: 文件大小

## 文件存储位置

- **元数据**: `server/data/uploads.json`
- **文件内容**: `server/uploads/` 目录

## 前端配置

### 关键配置项

在 `src/views/FileUpload/FileUploadView.vue`：
```javascript
// 改为 false 使用真实 API（已修改）
const useMockUpload = ref(false);
```

在 `src/views/FileDownload/FileDownloadView.vue`：
```javascript
// 改为 false 使用真实 API（已修改）
const useMockDownload = ref(false);
```

### API 基础 URL

默认为 `http://localhost:3000/api`，可通过 `.env` 配置：
```env
VITE_API_BASE_URL=http://localhost:3000/api
```

## 故障排查

### 问题 1：上传失败 - "未提供文件"
**原因**: FormData 中字段名不是 'file'
**解决**: 确保前端发送的字段名为 'file'（已在 `src/api/upload.js` 中修正）

### 问题 2：下载返回 404
**原因**: 文件 ID 不存在或拼写错误
**解决**: 先调用 GET /api/files 获取正确的文件 ID

### 问题 3：后端启动失败 - EADDRINUSE
**原因**: 端口 3000 已被占用
**解决**: 
```powershell
# 查找占用进程
netstat -aon | Select-String ":3000"

# 杀掉进程（替换 PID）
taskkill /PID <PID> /F
```

### 问题 4：前端无法连接后端
**原因**: API 基础 URL 配置错误或后端未运行
**解决**: 
- 检查后端是否运行：`curl http://localhost:3000/api/health`
- 检查 `VITE_API_BASE_URL` 环境变量

## 数据流向示意

```
用户 A 上传流程：
1. 选择文件 → 前端本地加密 (AES-GCM)
2. 会话密钥用 Kyber-768 加密
3. POST /api/files/upload (multipart/form-data)
   - field: file (加密文件)
   - field: encryptedSessionKey
   - field: iv
   - field: uploaderId
4. 后端保存：
   - 文件→ server/uploads/
   - 元数据→ server/data/uploads.json

用户 B 下载流程：
1. GET /api/files (获取文件列表)
2. 选择文件 → GET /api/files/:id/download
3. 响应头包含：X-Encrypted-Session-Key, X-IV
4. 前端用私钥解密 Kyber 密文得到会话密钥
5. 用会话密钥解密文件 (AES-GCM)
6. 触发浏览器下载
```

## 测试检查清单

- [ ] 后端服务器在 3000 端口运行
- [ ] 前端服务器在 5173 端口运行
- [ ] 已创建用户账户并登录
- [ ] 已生成密钥对
- [ ] 能成功上传文件
- [ ] 上传后文件列表中可见该文件
- [ ] 能成功下载文件
- [ ] 下载文件与原文件内容相同
- [ ] 文件元数据正确保存
- [ ] 响应头包含加密元数据

## 下一步改进

- [ ] 实现 Range 请求（断点续传）
- [ ] 添加文件删除功能
- [ ] 实现基于 token 的身份验证
- [ ] 添加文件分享功能
- [ ] 实现用户配额限制
- [ ] 添加文件预览功能
- [ ] 实现文件历史版本管理
